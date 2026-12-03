import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { mountSurvey } from './survey.js?v=7';

/* ------------------------------------------------------------------
   Page content per body part
------------------------------------------------------------------ */
const PARTS = {
  head: {
    name: 'Cabeza',
    desc: 'El maquillaje juega un papel importante en las comunidades alternativas debido a su accesibilidad y el papel histórico que ha jugado en marcarse como “diferente”. Esta sección del proyecto se centra en explorar la autoexpresión a través del maquillaje.',
    // one entry per model; the arrows step through them
    models: [
      // photogrammetry scan: converted from scanyetz_Model_2.obj by
      // tools/convert-scan.mjs (UVs + scanyetz_diffuse.jpg, open shell → seen from both sides)
      { src: '3D_models/scanyetz/scanyetz.glb', label: 'escaneo del rostro', link: 'https://skfb.ly/pQUsH', credit: 'Escaneo original hecho en RealityScan', scan: true,
        rotate: [0, Math.PI, 0] },   // spun 180° so the outside of the face shell faces the viewer
      // photogrammetry scan: firstscan.fbx → tools/fbx-to-obj.mjs → tools/convert-scan.mjs
      // (vertex colours, already turned to face the viewer)
      { src: '3D_models/firstscan/firstscan.glb', label: 'escaneo de la cabeza', link: 'https://skfb.ly/pQUsX', credit: 'Escaneo original hecho en RealityScan', scan: true },
    ],
    survey: true,   // real makeup survey (survey.js) instead of a placeholder chart
    // Gaussian splat shown in its own section at the bottom of the page (splat.js)
    splat: {
      src: '3D_models/gs_chikas_cleaned.compressed.ply',
      credit: 'Gaussian splat editado en SuperSplat',
      up: [0, -1, 0],                 // 3DGS files are y-down; use [0, 1, 0] if it shows upside down
      target: [-0.2, 0, 0],           // middle of the scan (read from the file's bounds)
      cameraPosition: [-0.2, 0, -6],  // in front of it; use z = 6 if you see it from behind
    },
  },
  arm: {
    name: 'Brazo derecho',
    desc: 'La necesidad de remoción puede venir desde diferentes ángulos.',
    models: [{
      src: '3D_models/arm/brazo.glb',
      label: 'brazo',
    }],
    flourish: {
      id: '31091669',
      title: 'Tiempo y costo para eliminar un tatuaje',
      sub: 'Por tipo de tatuaje · años y pesos mexicanos',
      note: 'Los trazos finos, la tinta blanca y los nombres se borran en menos tiempo y con un costo más bajo.\nEl realismo, el black and grey y el tradicional americano concentran más tinta, así que el láser tarda de cinco a doce años.\nEl rango va de unos 3,000 a 16,000 pesos: el estilo y la densidad de la tinta marcan tanto la duración como el precio.',
    },
  },
  thigh: {
    name: 'Muslo izquierdo',
    desc: 'Se realizó una encuesta para poder saber sobre los tatuajes a nuestro alrededor.',
    models: [{
      // FBX from Blender; its texture (kenn_tattoo_1_u0_v0_diffuse.png) isn't
      // embedded — drop it in 3D_models/ next to the .fbx and it will load
      src: '3D_models/musloo.fbx',
      label: 'muslo',
    }],
    flourish: {
      id: '31134912',
      kind: 'sankey',
      title: 'Encuesta: tatuajes, edad y estilo',
      sub: 'Respuestas enlazadas · quién tiene tatuajes, a qué edad y de qué estilo',
      note: 'Casi todas las respuestas son de personas de 18 a 24 años, y la mayoría ya tiene varios tatuajes.\nEn ese grupo el estilo que más se repite es la línea fina o minimalista.\nEntre los 25 y los 49 años hay pocas respuestas, repartidas entre línea fina, neotradicional y realismo.',
    },
  },
  abdomen: {
    name: 'Abdomen',
    desc: '',
    story: {
      reflection: 'El tatuaje y el maquillaje parten del mismo impulso: usar el cuerpo para decir quién se es. El maquillaje cambia con el día; el tatuaje se queda. Juntos arman una identidad que se elige, se muestra y se reconoce.',
      qrCaption: 'Escanea este código con tu celular.',
      imageCaption: 'Ahora dirige tu celular hacia esta imagen',
      image: 'images/tatuajes-identidad.png',
      imageAlt: 'Cartel: los tatuajes como identidad visual, con el dato de Ötzi',
    },
    models: [{
      src: '3D_models/abs.glb',
      label: 'abdomen',
      // the diffuse map is RGBA with alpha 0 and alphaMode BLEND, so three.js
      // draws the mesh fully transparent
      forceOpaque: true,
    }],
  },
};

const id = new URLSearchParams(location.search).get('part');
const part = PARTS[id] || PARTS.head;

document.title = `${part.name} — Modificaciones Corporales`;
document.getElementById('partTitle').textContent = part.name;
document.getElementById('partDesc').textContent = part.desc;
const count = part.models.length;

/* ------------------------------------------------------------------
   Viewer
------------------------------------------------------------------ */
const viewer = document.getElementById('viewer');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
viewer.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);

scene.add(new THREE.HemisphereLight(0xffffff, 0xd7ecfa, 1.8));
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(2, 3, 4);
scene.add(key);
const rim = new THREE.DirectionalLight(0x8ec8f0, 1.4);
rim.position.set(-3, 1, -3);
scene.add(rim);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.enableZoom = false;       // keeps the page scroll working
controls.enableDamping = true;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// gentle spin until someone drags; can be paused (WCAG 2.2.2), off for reduced motion
controls.autoRotate = !reduceMotion;
controls.autoRotateSpeed = 1.2;
const spinBtn = document.getElementById('spinToggle');
const syncSpinBtn = () => { spinBtn.textContent = controls.autoRotate ? 'Pausar rotación' : 'Reproducir rotación'; };
spinBtn.addEventListener('click', () => { controls.autoRotate = !controls.autoRotate; syncSpinBtn(); });
controls.addEventListener('start', () => { controls.autoRotate = false; syncSpinBtn(); });
syncSpinBtn();

// rotate buttons: a non-drag alternative (WCAG 2.5.7)
let pendingTurn = 0;
const turn = (dir) => {
  const step = dir * Math.PI / 6;
  if (reduceMotion) rotateCamera(step);
  else pendingTurn += step;
};
function rotateCamera(a) {
  camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(controls.target);
}
document.getElementById('rotLeft').addEventListener('click', () => turn(-1));
document.getElementById('rotRight').addEventListener('click', () => turn(1));

const holder = new THREE.Group();
scene.add(holder);
let instances = [];
let current = 0;

function resize() {
  const w = viewer.clientWidth;
  const h = viewer.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  frameCamera();
}

/* -------- docking --------
   On larger screens the model sits in a region of the canvas: the whole
   width below the title at first, the left half once the page is scrolled.
   The camera is shifted (setViewOffset) and pulled back so the model is
   centred in, and fits, that region. */
const wrap = document.querySelector('.viewer-wrap');
const header = document.querySelector('.part-header');
const dockMQ = window.matchMedia('(min-width: 861px)');
let dock = 0;            // 0 = centred, 1 = docked left + x-ray
function region() {
  const W = viewer.clientWidth, H = viewer.clientHeight;
  if (!dockMQ.matches) return { W, H, x0: 0, x1: W, y0: 0, y1: H };
  const top = Math.max(24, header.offsetHeight + 12 - scrollY);
  const bottom = 84;                   // label, switcher and controls sit along the bottom
  return { W, H, x0: 0, x1: W * (1 - dock / 2), y0: top, y1: H - bottom };
}
function fitDistance(r) {
  // models are normalised to a bounding sphere of radius 1
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const tanV = Math.tan(fov / 2);
  const tanH = tanV * camera.aspect;
  const fitH = (1 / Math.sin(Math.atan(tanV * (r.y1 - r.y0) / r.H)));
  const fitW = (1 / Math.sin(Math.atan(tanH * (r.x1 - r.x0) / r.W)));
  return Math.max(fitH, fitW) * 1.08;
}
function applyFrame() {
  const r = region();
  const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
  camera.setViewOffset(r.W, r.H, r.W / 2 - cx, r.H / 2 - cy, r.W, r.H);
  const off = camera.position.clone().sub(controls.target);
  const dir = off.lengthSq() ? off.normalize() : new THREE.Vector3(0.35, 0.15, 1).normalize();
  camera.position.copy(dir.multiplyScalar(fitDistance(r)));
}
function frameCamera() {
  controls.target.set(0, 0, 0);
  applyFrame();
  controls.update();
}

function normalise(obj) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const wrap = new THREE.Group();
  obj.position.sub(sphere.center);
  wrap.add(obj);
  wrap.scale.setScalar(1 / sphere.radius);
  return wrap;
}

const loader = new GLTFLoader();
// FBX files often point at texture files that aren't there; a texture that
// never loads would render black, so once every load has settled, drop the
// maps that have no image and keep the material colour
const fbxManager = new THREE.LoadingManager();
const fbxLoader = new FBXLoader(fbxManager);
const fbxRoots = [];
const fbxMaps = ['map', 'normalMap', 'specularMap', 'bumpMap', 'emissiveMap', 'alphaMap', 'aoMap'];
fbxManager.onLoad = () => fbxRoots.forEach((root) => root.traverse((o) => {
  if (!o.isMesh) return;
  [].concat(o.material).forEach((m) => {
    fbxMaps.forEach((k) => {
      if (m[k] && !m[k].image) { m[k] = null; m.needsUpdate = true; }
    });
  });
}));

function prepare(root, cfg) {
  if (cfg.textures) {
    const base = cfg.src.slice(0, cfg.src.lastIndexOf('/') + 1);
    const tl = new THREE.TextureLoader();
    const load = (p, srgb) => {
      const t = tl.load(base + p);
      t.flipY = false;                 // glTF UV convention
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const map = load(cfg.textures.map, true);
    const normalMap = load(cfg.textures.normalMap, false);
    root.traverse((o) => {
      if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.75, metalness: 0 });
    });
  }
  if (cfg.scan) {
    // the scan ships positions + UVs; its diffuse texture comes with the
    // material. Normals are rebuilt here; it's an open shell, so both sides draw
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.computeVertexNormals();
      o.material.side = THREE.DoubleSide;
    });
  }
  if (cfg.forceOpaque) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      [].concat(o.material).forEach((m) => {
        m.transparent = false;
        m.opacity = 1;
        m.alphaTest = 0;
        m.depthWrite = true;
        m.needsUpdate = true;
      });
    });
  }
  if (cfg.rotate) root.rotation.set(...cfg.rotate);
  const model = normalise(root);
  addXray(model);
  return model;
}

/* -------- x-ray look (same as the body on the home page) --------
   Each mesh gets a light-blue, 50% transparent twin plus a scatter of blue
   points; setDock() cross-fades from the original materials to these. */
const XRAY_MAT = new THREE.MeshPhongMaterial({
  color: 0x9fd2f4, transparent: true, opacity: 0, depthWrite: false,
  shininess: 40, specular: 0xffffff, side: THREE.DoubleSide,
});
const dotTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const XRAY_PTS = new THREE.PointsMaterial({
  size: 0.014, map: dotTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false,
});
const originals = [];      // every original material, to fade out
function addXray(model) {
  model.updateMatrixWorld(true);
  const meshes = [];
  model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const per = Math.round(9000 / Math.max(1, meshes.length));
  const a = new THREE.Color('#3f8fcf'), b = new THREE.Color('#8ec8f0'), c = new THREE.Color();
  meshes.forEach((o) => {
    [].concat(o.material).forEach((m) => { if (!originals.includes(m)) originals.push(m); });
    const shell = new THREE.Mesh(o.geometry, XRAY_MAT);
    shell.renderOrder = 1;
    o.add(shell);
    // points: sampled in the mesh's own space, so they ride along with it
    const sampler = new MeshSurfaceSampler(new THREE.Mesh(o.geometry)).build();
    const pos = new Float32Array(per * 3), col = new Float32Array(per * 3);
    const p = new THREE.Vector3();
    for (let i = 0; i < per; i++) {
      sampler.sample(p);
      p.toArray(pos, i * 3);
      c.lerpColors(a, b, Math.random()).toArray(col, i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(g, XRAY_PTS);
    pts.renderOrder = 2;
    o.add(pts);
  });
}
let shownDock = -1;
function setDock(k) {
  if (Math.abs(k - shownDock) < 1e-3) return;
  shownDock = k;
  wrap.style.setProperty('--dock', k.toFixed(4));
  XRAY_MAT.opacity = 0.5 * k;
  XRAY_PTS.opacity = 0.6 * k;
  XRAY_MAT.visible = XRAY_PTS.visible = k > 0.001;
  originals.forEach((m) => {
    if (m.userData.baseTransparent === undefined) m.userData.baseTransparent = m.transparent;
    const fading = k > 0.001;
    if (m.transparent !== (fading || m.userData.baseTransparent)) {
      m.transparent = fading || m.userData.baseTransparent;
      m.needsUpdate = true;
    }
    m.opacity = 1 - k;
    m.depthWrite = !fading;
    m.visible = k < 0.999;
  });
}

// load each distinct file once; repeated entries get a clone
const cache = new Map();
const fetchModel = (src) => {
  if (!cache.has(src)) {
    const isFbx = /\.fbx$/i.test(src);
    cache.set(src, isFbx
      ? fbxLoader.loadAsync(src).then((obj) => { fbxRoots.push(obj); return { scene: obj }; })
      : loader.loadAsync(src));
  }
  return cache.get(src);
};
const used = new Set();
Promise.all(part.models.map(async (cfg, i) => {
  const gltf = await fetchModel(cfg.src);
  const root = used.has(cfg.src) ? gltf.scene.clone() : gltf.scene;
  used.add(cfg.src);
  const m = prepare(root, cfg);
  m.visible = i === current;
  holder.add(m);
  return m;
})).then((list) => {
  instances = list;
  document.getElementById('loading').remove();
  updateLabel();
}).catch((err) => {
  console.error('Could not load model', err);
  document.getElementById('loading').textContent = 'no se pudo cargar el modelo — ábrelo desde un servidor local';
});

/* -------- head: switch between models -------- */
const pad = (n) => String(n).padStart(2, '0');
function updateLabel() {
  const cfg = part.models[current];
  viewer.setAttribute('aria-label', count > 1
    ? `Modelo 3D de ${cfg.label}, modelo ${current + 1} de ${count}`
    : `Modelo 3D de ${cfg.label}`);
  // a model with a link shows the link in place of its name (the name stays in the viewer's aria-label)
  const labelEl = document.getElementById('modelLabel');
  labelEl.textContent = '';
  if (cfg.link) {
    const a = document.createElement('a');
    a.href = cfg.link;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = cfg.link;
    a.setAttribute('aria-label', `${cfg.link} (${cfg.label}, se abre en una pestaña nueva)`);
    labelEl.append(a);
  } else {
    labelEl.append(cfg.label);
  }
  if (count > 1) labelEl.append(` — ${pad(current + 1)}`);
  document.getElementById('count').textContent = `${pad(current + 1)} / ${pad(count)}`;
  document.getElementById('credits').innerHTML = cfg.credit ? `<span>modelo: ${cfg.credit}</span>` : '';
}

let popStart = -1;
function show(i) {
  if (!instances.length) return;
  instances[current].visible = false;
  current = (i + instances.length) % instances.length;
  // the camera may have orbited round; turn the incoming model so its front
  // faces the viewer (the face scan is an open shell, so this matters)
  const off = camera.position.clone().sub(controls.target);
  instances[current].rotation.y = Math.atan2(off.x, off.z) - Math.atan2(0.35, 1);
  instances[current].visible = true;
  popStart = performance.now();
  updateLabel();
}

if (count > 1) {
  document.getElementById('switcher').hidden = false;
  document.getElementById('prev').addEventListener('click', () => show(current - 1));
  document.getElementById('next').addEventListener('click', () => show(current + 1));
}
updateLabel();

/* -------- loop -------- */
function frame() {
  if (Math.abs(pendingTurn) > 1e-4) {
    const a = pendingTurn * 0.12;
    pendingTurn -= a;
    rotateCamera(a);
  }
  if (popStart >= 0 && instances[current]) {
    const k = reduceMotion ? 1 : Math.min(1, (performance.now() - popStart) / 450);
    const s = 0.86 + 0.14 * (1 - Math.pow(1 - k, 3));
    holder.scale.setScalar(s);
    if (k === 1) popStart = -1;
  }
  // dock target: 0 at the top of the page, 1 after scrolling ~a third of a screen (before the text arrives)
  const want = dockMQ.matches ? THREE.MathUtils.clamp(scrollY / (innerHeight * 0.35), 0, 1) : 0;
  dock = reduceMotion ? want : dock + (want - dock) * 0.15;
  if (Math.abs(want - dock) < 1e-3) dock = want;
  setDock(dock);
  applyFrame();
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
resize();
addEventListener('resize', resize);
requestAnimationFrame(frame);

/* ------------------------------------------------------------------
   Bar chart (made-up data). Single series → no legend; the title names it.
------------------------------------------------------------------ */
if (part.splat) import('./splat.js?v=1').then((m) => m.mountSplat(part.splat));

if (part.story) {
  const { reflection, qrCaption, imageCaption, image, imageAlt } = part.story;
  document.getElementById('partDesc').textContent = reflection;
  const dataSection = document.getElementById('dataHeading').closest('section');
  dataSection.innerHTML = `
    <h2 class="label">02 — Continúa en tu celular</h2>
    <div class="story-block">
      <p class="lede">${qrCaption}</p>
      <img class="qr-code" src="images/qr-bitly.png" alt="Código QR para abrir la página en el celular">
      <p class="lede">${imageCaption}</p>
      <img class="story-poster" src="${image}" alt="${imageAlt}">
    </div>`;
} else if (part.flourish) {
  const { id, kind = 'heatmap', title, sub, note } = part.flourish;
  document.getElementById('chartTitle').firstChild.textContent = title;
  document.getElementById('chartSub').textContent = sub;
  document.getElementById('tableToggle').hidden = true;
  const chartEl = document.getElementById('chart');
  chartEl.classList.add('flourish-chart');
  chartEl.innerHTML = `<div class="flourish-embed flourish-${kind}" data-src="visualisation/${id}"><noscript><img src="https://public.flourish.studio/visualisation/${id}/thumbnail" width="100%" alt="${title}"></noscript></div>`;
  const noteEl = document.createElement('p');
  noteEl.className = 'chart-note';
  note.split('\n').forEach((line, i) => {
    if (i) noteEl.append(document.createElement('br'));
    noteEl.append(line);
  });
  chartEl.after(noteEl);
  const script = document.createElement('script');
  script.src = 'https://public.flourish.studio/resources/embed.js';
  document.body.append(script);
} else if (part.survey) {
  mountSurvey({
    chartEl: document.getElementById('chart'),
    titleEl: document.getElementById('chartTitle'),
    subEl: document.getElementById('chartSub'),
    tableWrap: document.getElementById('tableWrap'),
    toggle: document.getElementById('tableToggle'),
  });
} else {
  const chartEl = document.getElementById('chart');
  const { title, sub, data } = part.chart;
  document.getElementById('chartTitle').firstChild.textContent = title;
  document.getElementById('chartSub').textContent = sub;

  const tooltip = document.createElement('div');
  tooltip.className = 'tooltip';
  tooltip.setAttribute('role', 'status');

  function niceMax(v) {
    const step = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / step;
    const nice = n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return nice * step;
  }

  function barPath(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }

  function drawChart() {
    const W = Math.max(280, chartEl.clientWidth);
    const H = 260;
    const m = { top: 22, right: 4, bottom: 26, left: 34 };
    const iw = W - m.left - m.right;
    const ih = H - m.top - m.bottom;
    const max = niceMax(Math.max(...data.map((d) => d[1])));
    const ticks = 4;
    const band = iw / data.length;
    const bw = Math.min(46, band * 0.62);
    const y = (v) => m.top + ih - (v / max) * ih;
    const maxIdx = data.reduce((best, d, i) => (d[1] > data[best][1] ? i : best), 0);

    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}. Gráfica de barras con datos inventados; el valor más alto es ${data[maxIdx][0]} con ${data[maxIdx][1]}. Usa el botón de tabla para ver todos los valores.">`;
    for (let i = 0; i <= ticks; i++) {
      const v = (max / ticks) * i;
      const yy = y(v);
      s += `<line class="${i ? 'gridline' : 'baseline'}" x1="${m.left}" x2="${W - m.right}" y1="${yy}" y2="${yy}"/>`;
      s += `<text class="tick" x="${m.left - 8}" y="${yy + 3}" text-anchor="end">${v}</text>`;
    }
    data.forEach(([label, v], i) => {
      const cx = m.left + band * i + band / 2;
      const top = y(v);
      s += `<path class="bar" data-i="${i}" d="${barPath(cx - bw / 2, top, bw, m.top + ih - top, 4)}"/>`;
      s += `<text class="cat" x="${cx}" y="${H - 8}" text-anchor="middle">${label}</text>`;
      if (i === maxIdx) s += `<text class="val" x="${cx}" y="${top - 7}" text-anchor="middle">${v}</text>`;
      s += `<rect class="hit" data-i="${i}" x="${m.left + band * i}" y="${m.top}" width="${band}" height="${ih}"/>`;
    });
    s += '</svg>';
    chartEl.innerHTML = s;
    chartEl.appendChild(tooltip);

    const bars = chartEl.querySelectorAll('.bar');
    chartEl.querySelectorAll('.hit').forEach((hit) => {
      const i = +hit.dataset.i;
      hit.addEventListener('pointerenter', () => {
        chartEl.classList.add('hovering');
        bars.forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
        const [label, v] = data[i];
        tooltip.innerHTML = `<span class="k">${label}</span><b>${v}</b>`;
        const scale = chartEl.clientWidth / W;
        tooltip.style.left = `${(m.left + band * i + band / 2) * scale}px`;
        tooltip.style.top = `${y(v) * scale}px`;
        tooltip.classList.add('show');
      });
      hit.addEventListener('pointerleave', hideTip);
    });
  }
  function hideTip() {
    chartEl.classList.remove('hovering');
    tooltip.classList.remove('show');
  }
  // hover content can be dismissed with Esc (WCAG 1.4.13)
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });

  // table view
  const tableWrap = document.getElementById('tableWrap');
  tableWrap.innerHTML = `<table class="data-table"><caption class="sr-only">${title}</caption><thead><tr><th scope="col">etiqueta</th><th scope="col">valor</th></tr></thead><tbody>${
    data.map(([l, v]) => `<tr><td>${l}</td><td>${v}</td></tr>`).join('')
  }</tbody></table>`;
  const toggle = document.getElementById('tableToggle');
  toggle.addEventListener('click', () => {
    const showTable = tableWrap.hidden;
    tableWrap.hidden = !showTable;
    chartEl.hidden = showTable;
    toggle.textContent = showTable ? 'Ver como gráfica' : 'Ver como tabla';
    toggle.setAttribute('aria-expanded', String(showTable));
  });

  drawChart();
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawChart, 120); });
}
