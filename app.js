import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';

/* ------------------------------------------------------------------
   Config
------------------------------------------------------------------ */
const BODY_URL = '3D_models/Ezren_SimpleHumanBody.fbx';
// skeleton pre-posed and aligned to the body (same units and origin) by tools/align-skeleton.mjs
const SKELETON_URL = '3D_models/skeleton_aligned/skeleton_aligned.gltf';
const BODY_HEIGHT = 185;       // model units (cm); measured from the FBX
const BODY_CENTER_Y = 92;      // half height, used to centre the body on the origin

const COLORS = {
  surface: 0x9fd2f4,           // light blue, 50% transparent
  bodyPts: ['#3f8fcf', '#8ec8f0'],     // point colours are picked between these two
  bonePts: ['#1f6fb4', '#6db6ea'],
  glowCore: [255, 255, 255],   // white centre of the hotspot glow
  glowHalo: [255, 255, 255],   // white glow
  glowEdge: [74, 154, 212],    // faint blue rim so the white still reads on the light page
};

// Hotspots, in model coordinates. Left/right are from the viewer's point of
// view when the model faces the camera (the model faces +z, so viewer's right = +x).
const HOTSPOTS = [
  { id: 'head',  name: 'Cabeza',          desc: 'El maquillaje juega un papel importante en las comunidades alternativas debido a su accesibilidad y el papel histórico que ha jugado en marcarse como “diferente”. Esta sección del proyecto se centra en explorar la autoexpresión a través del maquillaje.',
    index: '01', pos: [0, 170, -1.8],   size: 26, zoom: 95 },
  { id: 'arm',   name: 'Brazo derecho',   desc: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer nec odio praesent libero, sed cursus ante dapibus diam.',
    index: '02', pos: [38.3, 103.8, 4.3], size: 22, zoom: 105 },
  { id: 'thigh', name: 'Muslo izquierdo', desc: 'Sed nisi nulla, quis sem at nibh elementum imperdiet. Duis sagittis ipsum, praesent mauris fusce nec tellus sed augue semper porta.',
    index: '03', pos: [-9.6, 72.4, 4],   size: 22, zoom: 110 },
  { id: 'abdomen', name: 'Abdomen',      desc: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Mauris massa vestibulum lacinia arcu eget nulla.',
    index: '04', pos: [0, 107, 5],       size: 22, zoom: 110 },
];

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------
   Intro pop-up: closes itself after 5 s, or with "skip" / Esc.
   The countdown pauses while the pointer or keyboard focus is on it
   (WCAG 2.2.1 Timing Adjustable). Shown once per browser session so
   "back" from a part page goes straight to the model.
------------------------------------------------------------------ */
const INTRO_MS = 5000;
(function intro() {
  const el = document.getElementById('intro');
  const box = el.querySelector('.intro-box');
  const bar = el.querySelector('.intro-progress i');
  const hint = document.getElementById('introHint');
  const main = document.getElementById('home');
  let seen = false;
  try { seen = sessionStorage.getItem('introSeen') === '1'; } catch (e) { /* storage blocked */ }
  if (seen) return;

  el.classList.remove('hidden');
  main.inert = true;                     // keep keyboard + screen reader inside the dialog

  let elapsed = 0;
  let last = performance.now();
  let paused = false;
  let done = false;

  const tick = (now) => {
    if (done) return;
    if (!paused) elapsed += now - last;
    last = now;
    bar.style.transform = `scaleX(${Math.min(1, elapsed / INTRO_MS)})`;
    if (elapsed >= INTRO_MS) close();
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  const setPaused = (p) => {
    paused = p;
    hint.textContent = p ? 'En pausa' : 'Se cierra sola · Pasa el cursor para pausar';
  };
  const maybeResume = () => {
    if (!box.matches(':hover') && !box.contains(document.activeElement)) setPaused(false);
  };
  box.addEventListener('pointerenter', () => setPaused(true));
  box.addEventListener('pointerleave', maybeResume);
  box.addEventListener('focusin', () => setPaused(true));
  box.addEventListener('focusout', () => setTimeout(maybeResume));

  function close() {
    if (done) return;
    done = true;
    // only hand focus on to the page for keyboard users (a tap on "skip" shouldn't pop up the nav)
    const hadFocus = el.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    el.classList.add('hidden');
    main.inert = false;
    try { sessionStorage.setItem('introSeen', '1'); } catch (e) { /* ignore */ }
    if (hadFocus) {
      // first sidebar control, or the menu button when the sidebar is tucked away
      const menu = document.getElementById('menuBtn');
      (menu.offsetParent ? menu : document.querySelector('.seg button')).focus();
    }
  }
  document.getElementById('introSkip').addEventListener('click', close);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
})();

/* ------------------------------------------------------------------
   Motion: hotspots pulse unless the visitor pauses it or prefers
   reduced motion (WCAG 2.2.2 Pause, Stop, Hide)
------------------------------------------------------------------ */
let motionPaused = reduceMotion;
const motionBtn = document.getElementById('motionToggle');
function syncMotionBtn() {
  motionBtn.textContent = motionPaused ? 'Reproducir animación' : 'Pausar animación';
}
motionBtn.addEventListener('click', () => { motionPaused = !motionPaused; syncMotionBtn(); });
syncMotionBtn();

/* ------------------------------------------------------------------
   Three.js scene
------------------------------------------------------------------ */
const stage = document.getElementById('stage');
const stageW = () => stage.clientWidth || innerWidth;
const stageH = () => stage.clientHeight || innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(stageW(), stageH());
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, stageW() / stageH(), 1, 5000);

scene.add(new THREE.HemisphereLight(0xffffff, 0xcfe6f7, 1.6));
const key = new THREE.DirectionalLight(0xffffff, 1.4);
key.position.set(120, 200, 260);
scene.add(key);

// pivot spins with the drag; the model and hotspots ride on it
const pivot = new THREE.Group();
scene.add(pivot);

/* -------- camera framing -------- */
const cam = {
  pos: new THREE.Vector3(),
  target: new THREE.Vector3(),
};

const headerEl = document.querySelector('.home-header');
function overviewView() {
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const tan = Math.tan(vFov / 2);
  // fit the body into the free space under the title + subtitle
  const H = stageH();
  const top = headerEl.offsetTop + headerEl.offsetHeight + 18;
  const bottom = stageW() <= 860 ? 110 : 28;   // phones: clear the corner text
  const avail = Math.max(H * 0.45, H - top - bottom);
  const distH = (BODY_HEIGHT * H / avail) / 2 / tan;
  const distW = (100 / 0.9) / 2 / (tan * camera.aspect);
  const dist = Math.max(distH, distW);
  const visibleH = 2 * dist * tan;
  // shift so the body's centre sits in the middle of that free space
  const centrePx = Math.min(top + avail / 2, H / 2 + avail / 2);
  const lookY = (centrePx - H / 2) * (visibleH / H);
  return {
    pos: new THREE.Vector3(0, lookY, dist),
    target: new THREE.Vector3(0, lookY, 0),
  };
}

/* -------- zoom slider + panning --------
   zoom 1 = the overview. Zoomed in, the view can be moved around, but its
   centre is kept inside the body's outline so the model never leaves the
   screen (the allowed range grows with the zoom, so it is 0 at zoom 1). */
let zoom = 1;
const pan = new THREE.Vector2();
const BODY_HALF = new THREE.Vector2(48, BODY_HEIGHT / 2);
function clampPan() {
  const k = 1 - 1 / zoom;
  const base = overviewView().target.y;
  pan.x = THREE.MathUtils.clamp(pan.x, -BODY_HALF.x * k, BODY_HALF.x * k);
  // keep the centre between the feet and the top of the head
  pan.y = THREE.MathUtils.clamp(pan.y, (-BODY_HALF.y - base) * k, (BODY_HALF.y - base) * k);
}
function freeView() {
  const o = overviewView();
  const d = o.pos.z / zoom;
  const target = new THREE.Vector3(pan.x, o.target.y + pan.y, 0);
  return { pos: target.clone().setZ(d), target };
}
// world units per screen pixel at the current zoom
const unitsPerPx = () => (2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / stageH();

function zoomView(h) {
  const p = hotspotLocal(h);
  // pull back on narrow (portrait) screens so the part still fits the width
  const d = h.zoom * Math.max(1, 0.85 / camera.aspect);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const visibleH = 2 * d * tan;
  const visibleW = visibleH * camera.aspect;
  const offset = new THREE.Vector3();
  if (stageW() > 700) offset.x = visibleW * 0.16;  // part sits left of the card
  else offset.y = -visibleH * 0.2;                    // part sits above the bottom card
  const target = p.clone().add(offset);
  return { pos: target.clone().add(new THREE.Vector3(0, 0, d)), target };
}

function hotspotLocal(h) {
  return new THREE.Vector3(h.pos[0], h.pos[1] - BODY_CENTER_Y, h.pos[2]);
}

Object.assign(cam, overviewView());
camera.position.copy(cam.pos);
camera.lookAt(cam.target);

/* -------- point clouds -------- */
// soft round dot used for every point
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

// evenly scatter `count` points over a mesh surface, like a scan
function pointCloud(mesh, count, [colA, colB], size, opacity) {
  const sampler = new MeshSurfaceSampler(mesh).build();
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const p = new THREE.Vector3();
  const a = new THREE.Color(colA);
  const b = new THREE.Color(colB);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    sampler.sample(p);
    p.toArray(pos, i * 3);
    c.lerpColors(a, b, Math.random()).toArray(col, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({
    size,
    map: dotTex,
    vertexColors: true,
    sizeAttenuation: true,
    transparent: true,
    opacity,
    depthWrite: false,
  }));
}

/* -------- load the body + skeleton -------- */
// the three views: body (flat, opaque), xray (as configured), skeleton (points only)
const parts3d = { surfaces: [], bodyPts: [], bonePts: [] };
const MATS = {
  xray: new THREE.MeshPhongMaterial({
    color: COLORS.surface, transparent: true, opacity: 0.5, depthWrite: false, shininess: 40, specular: 0xffffff,
  }),
  body: new THREE.MeshBasicMaterial({ color: COLORS.surface }),      // unlit: one flat colour
  hidden: new THREE.MeshBasicMaterial({ visible: false }),
};

// cartoon outline for the "body" view: a black copy of the body, pushed out
// a little along its normals and drawn inside-out, so only a rim shows
// around the silhouette and where limbs overlap the torso
// The push is done on screen, so the line is the same thickness in pixels
// whatever the model's units or the zoom level.
const OUTLINE_PX = 2.5;        // line thickness in CSS pixels
const outlineRes = { value: new THREE.Vector2(1, 1) };   // drawing-buffer size, kept in sync on resize
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });
outlineMat.onBeforeCompile = (shader) => {
  shader.uniforms.outlinePx = { value: OUTLINE_PX * renderer.getPixelRatio() };
  shader.uniforms.outlineRes = outlineRes;
  shader.vertexShader = 'uniform float outlinePx;\nuniform vec2 outlineRes;\n' + shader.vertexShader.replace(
    '#include <project_vertex>',
    `#include <project_vertex>
    vec2 outlineDir = (projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy;
    outlineDir /= max(length(outlineDir), 1e-5);
    gl_Position.xy += outlineDir * outlinePx * 2.0 / outlineRes * gl_Position.w;`,
  );
};
const syncOutlineRes = () => renderer.getDrawingBufferSize(outlineRes.value);
syncOutlineRes();
const outlines = [];

let viewMode = 'xray';
function applyView() {
  outlines.forEach((o) => { o.visible = viewMode === 'body'; });
  parts3d.surfaces.forEach((m) => { m.material = viewMode === 'skeleton' ? MATS.hidden : MATS[viewMode]; });
  parts3d.bodyPts.forEach((p) => { p.visible = viewMode === 'xray'; });
  parts3d.bonePts.forEach((p) => { p.visible = viewMode !== 'body'; });
  stage.setAttribute('aria-label', {
    xray: 'Escaneo 3D translúcido azul claro de un cuerpo humano, con el esqueleto visible en su interior, mostrado como una nube de puntos.',
    body: 'Modelo 3D sólido y plano, azul claro, de un cuerpo humano.',
    skeleton: 'Esqueleto humano en 3D mostrado como una nube de puntos azules.',
  }[viewMode]);
}

Promise.all([
  new FBXLoader().loadAsync(BODY_URL),
  new GLTFLoader().loadAsync(SKELETON_URL),
]).then(([fbx, gltf]) => {
  let total = 0;

  const meshes = [];
  fbx.traverse((o) => { if (o.isMesh) meshes.push(o); });
  meshes.forEach((o) => {
    // light-blue, 50% transparent surface (xray); swapped by applyView()
    o.material = MATS.xray;
    o.renderOrder = 1;
    parts3d.surfaces.push(o);

    const outline = o.clone(false);   // shares geometry (and skeleton, if skinned)
    outline.material = outlineMat;
    outline.renderOrder = 0;
    outline.raycast = () => {};        // hover/click tests only use the body itself
    outline.visible = false;
    o.parent.add(outline);
    outlines.push(outline);

    const pts = pointCloud(o, 16000, COLORS.bodyPts, 1.0, 0.6);
    pts.renderOrder = 2;
    o.add(pts);
    parts3d.bodyPts.push(pts);
    total += 16000;
  });

  // skeleton: points only, drawn after the body so it reads through the skin
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const pts = pointCloud(o, 42000, COLORS.bonePts, 0.75, 0.95);
    pts.renderOrder = 3;
    pts.applyMatrix4(o.matrixWorld);
    fbx.add(pts);   // baked in the body's coordinates, so it shares the body's transform
    parts3d.bonePts.push(pts);
    total += 42000;
  });

  fbx.position.y = -BODY_CENTER_Y;
  pivot.add(fbx);
  applyView();
  document.getElementById('ptCount').innerHTML =
    `${total.toLocaleString('es-MX')} pts<br>Escaneo 01 / Cuerpo humano`;
}).catch((err) => {
  console.error('Could not load models', err);
  document.getElementById('ptCount').textContent = 'no se pudo cargar el modelo — ábrelo desde un servidor local';
});

/* -------- hotspots -------- */
function makeTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const rgba = ([r, g, b], a) => `rgba(${r}, ${g}, ${b}, ${a})`;
// soft glowing disc: solid-ish blue centre fading out, no hard edges
const glowTex = makeTexture((g) => {
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, rgba(COLORS.glowCore, 1));
  grad.addColorStop(0.22, rgba(COLORS.glowCore, 0.95));
  grad.addColorStop(0.42, rgba(COLORS.glowHalo, 0.6));
  grad.addColorStop(0.62, rgba(COLORS.glowEdge, 0.22));
  grad.addColorStop(1, rgba(COLORS.glowEdge, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
});
// wider, fainter halo that breathes outward
const haloTex = makeTexture((g) => {
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, rgba(COLORS.glowHalo, 0.7));
  grad.addColorStop(0.45, rgba(COLORS.glowHalo, 0.35));
  grad.addColorStop(0.75, rgba(COLORS.glowEdge, 0.12));
  grad.addColorStop(1, rgba(COLORS.glowEdge, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
});

const hotspotSprites = HOTSPOTS.map((h, i) => {
  const group = new THREE.Group();
  group.position.copy(hotspotLocal(h));

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, transparent: true, depthTest: false, depthWrite: false,
  }));
  glow.renderOrder = 10;
  glow.userData.hotspot = h;

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTex, transparent: true, depthTest: false, depthWrite: false,
  }));
  halo.renderOrder = 9;
  halo.raycast = () => {}; // not clickable, just decoration

  group.add(halo, glow);
  pivot.add(group);
  return { h, glow, halo, phase: i / HOTSPOTS.length, alpha: 1 };
});

/* ------------------------------------------------------------------
   Interaction: drag to spin, click a hotspot to zoom
------------------------------------------------------------------ */
let rotY = 0;
let velocity = 0;
let dragging = false;
let lastX = 0;
let downX = 0, downY = 0;
let active = null;           // currently zoomed hotspot
let tween = null;
let lastTrigger = null;      // element to return focus to when the pop-up closes

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function pickHotspot(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(hotspotSprites.map((s) => s.glow), false)[0];
  return hit ? hit.object.userData.hotspot : null;
}

/* Five lorem lines around the body. They only show while the pointer
   is near the geometry and the view is not zoomed. */
const HOVER_LINES = [
  [-46, 78, 8],
  [52, 40, 6],
  [-50, 8, 4],
  [48, -22, 6],
  [-40, -58, 4],
].map((p) => new THREE.Vector3(p[0], p[1], p[2]));
const BODY_PROBES = [
  [0, 78, 0], [0, 48, 0], [0, 18, 0], [0, -8, 0], [0, -36, 0], [0, -62, 0],
  [28, 40, 4], [-28, 40, 4], [36, 8, 4], [-36, 8, 4], [14, -62, 2], [-14, -62, 2],
].map((p) => new THREE.Vector3(p[0], p[1], p[2]));
const hoverNotes = document.getElementById('hoverNotes');
const hoverEls = [...hoverNotes.querySelectorAll('p')];
const hoverTmp = new THREE.Vector3();

function projectLocal(local, rect) {
  hoverTmp.copy(local).applyMatrix4(pivot.matrixWorld).project(camera);
  return {
    x: (hoverTmp.x * 0.5 + 0.5) * rect.width,
    y: (-hoverTmp.y * 0.5 + 0.5) * rect.height,
    behind: hoverTmp.z > 1,
  };
}

function nearBody(e) {
  const rect = stage.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  pivot.updateMatrixWorld(true);
  if (viewMode !== 'skeleton' && parts3d.surfaces.length) {
    ndc.set((px / rect.width) * 2 - 1, -(py / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.intersectObjects(parts3d.surfaces, false).length) return true;
  }
  return BODY_PROBES.some((p) => {
    const s = projectLocal(p, rect);
    return !s.behind && Math.hypot(px - s.x, py - s.y) < 88;
  });
}

function placeHoverNotes() {
  const rect = stage.getBoundingClientRect();
  pivot.updateMatrixWorld(true);
  let minX = Infinity;
  let maxX = -Infinity;
  for (const y of [78, 42, 8, -18, -55]) {
    for (const x of [24, 42, 62]) {
      const left = projectLocal(new THREE.Vector3(-x, y, 6), rect);
      const right = projectLocal(new THREE.Vector3(x, y, 6), rect);
      if (!left.behind) minX = Math.min(minX, left.x);
      if (!right.behind) maxX = Math.max(maxX, right.x);
    }
  }
  const gap = 96;
  const margin = 12;
  HOVER_LINES.forEach((p, i) => {
    const side = p.x < 0 ? -1 : 1;
    const y = projectLocal(new THREE.Vector3(0, p.y, 0), rect).y;
    const el = hoverEls[i];
    el.style.top = `${y}px`;
    if (side < 0) {
      const rightEdge = Math.max(150, minX - gap);
      el.style.left = `${Math.min(rightEdge, rect.width * 0.5 - margin)}px`;
      el.style.transform = 'translate(-100%, -50%)';
      el.style.textAlign = 'right';
    } else {
      const leftEdge = Math.min(rect.width - 150, maxX + gap);
      el.style.left = `${Math.max(leftEdge, rect.width * 0.5 + margin)}px`;
      el.style.transform = 'translate(0, -50%)';
      el.style.textAlign = 'left';
    }
  });
}

let lastY = 0;
const zoomed = () => zoom > 1.001;
stage.addEventListener('pointerdown', (e) => {
  if (active || tween) return;
  dragging = true;
  lastX = downX = e.clientX;
  lastY = downY = e.clientY;
  velocity = 0;
  stage.setPointerCapture(e.pointerId);
  stage.classList.add(zoomed() ? 'panning' : 'dragging');
});

stage.addEventListener('pointermove', (e) => {
  if (dragging) {
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (zoomed()) {
      // zoomed in: dragging moves the model (it follows the pointer)
      const u = unitsPerPx();
      pan.x -= dx * u;
      pan.y += dy * u;
      clampPan();
    } else {
      velocity = dx * 0.008;
      rotY += velocity;
    }
  } else if (!active && !zoomed()) {
    stage.classList.toggle('over-hotspot', !!pickHotspot(e));
    hoverNotes.classList.toggle('show', nearBody(e));
  } else {
    hoverNotes.classList.remove('show');
  }
});
stage.addEventListener('pointerleave', () => hoverNotes.classList.remove('show'));

function endDrag(e) {
  if (!dragging) return;
  dragging = false;
  stage.classList.remove('dragging', 'panning');
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (moved < 5) {
    velocity = 0;
    const h = pickHotspot(e);
    if (h) openPart(h);
  }
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);

/* -------- zoom + card -------- */
const homeEl = document.getElementById('home');
const card = document.getElementById('partCard');
const cardName = document.getElementById('partName');
const cardDesc = document.getElementById('partDesc');
const cardIndex = document.getElementById('partIndex');
const cardLink = document.getElementById('partLink');
const cardLinkName = document.getElementById('partLinkName');
cardName.tabIndex = -1;

function startTween(view, duration = 1300) {
  tween = {
    fromPos: camera.position.clone(),
    fromTarget: cam.target.clone(),
    toPos: view.pos,
    toTarget: view.target,
    fromRot: rotY,
    // turn the body back to face the camera, by the shortest way round
    toRot: Math.round(rotY / (Math.PI * 2)) * Math.PI * 2,
    start: performance.now(),
    duration: reduceMotion ? 1 : duration,
  };
  velocity = 0;
}

function openPart(h) {
  active = h;
  zoomInput.disabled = true;
  stage.classList.remove('over-hotspot');
  startTween(zoomView(h));
  cardName.textContent = h.name;
  cardDesc.textContent = h.desc;
  cardIndex.textContent = h.index;
  cardLink.href = `part.html?part=${h.id}`;
  cardLinkName.textContent = `: ${h.name}`;
  card.classList.add('open');
  homeEl.classList.add('zoomed');
  // move focus into the pop-up so screen readers announce it
  setTimeout(() => cardName.focus({ preventScroll: true }), 400);
}

function closePart() {
  if (!active) return;
  active = null;
  card.classList.remove('open');
  homeEl.classList.remove('zoomed');
  zoomInput.disabled = false;
  startTween(freeView(), 1100);
  if (lastTrigger) { lastTrigger.focus({ preventScroll: true }); lastTrigger = null; }
}

document.getElementById('partClose').addEventListener('click', closePart);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closePart(); });

/* -------- sidebar -------- */
const sidebar = document.getElementById('sidebar');
const menuBtn = document.getElementById('menuBtn');
const smallScreen = window.matchMedia('(max-width: 860px)');
function setMenu(open, returnFocus = true) {
  sidebar.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  if (open) sidebar.querySelector('button:not(.side-close)').focus();
  else if (returnFocus && sidebar.contains(document.activeElement)) menuBtn.focus();
}
menuBtn.addEventListener('click', () => setMenu(!sidebar.classList.contains('open')));
document.getElementById('sideClose').addEventListener('click', () => setMenu(false));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && smallScreen.matches && sidebar.classList.contains('open')) setMenu(false);
});

// the three part buttons do the same as clicking a glowing point
document.querySelectorAll('.part-list button').forEach((b) => {
  const h = HOTSPOTS.find((x) => x.id === b.dataset.part);
  b.addEventListener('click', () => {
    // already showing this part: nothing to do. Another part (or mid-zoom):
    // fly straight from wherever the camera is to the new part.
    if (active === h) return;
    if (smallScreen.matches) {
      setMenu(false, false);
      lastTrigger = menuBtn;            // the panel is closed, so come back to "menu"
    } else {
      lastTrigger = b;
    }
    if (active) card.classList.remove('open');   // let the card replay its entrance for the new part
    void card.offsetWidth;
    openPart(h);
  });
});

// body / xray / skeleton
const viewBtns = document.querySelectorAll('.seg button');
viewBtns.forEach((b) => b.addEventListener('click', () => {
  viewMode = b.dataset.view;
  viewBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  applyView();
}));

// zoom slider
const zoomInput = document.getElementById('zoom');
const zoomOut = document.getElementById('zoomOut');
const hints = document.getElementById('hints');
function setZoom(z) {
  zoom = z;
  clampPan();
  const txt = z.toFixed(1);
  zoomOut.textContent = `${txt}×`;
  homeEl.classList.toggle('zoomed-in', z > 1.15);   // title steps aside so it doesn't cover the model
  zoomInput.setAttribute('aria-valuetext', `${txt} veces`);
  hints.innerHTML = zoomed()
    ? 'Arrastra o usa las flechas para mover<br>Elige un punto para acercarte'
    : 'Arrastra para girar<br>Elige un punto para acercarte';
}
zoomInput.addEventListener('input', () => setZoom(Number(zoomInput.value)));

// arrow keys move the model while zoomed in (except where arrows already
// do something: the slider itself and text fields)
addEventListener('keydown', (e) => {
  if (!zoomed() || active || tween) return;
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  const step = 40 * unitsPerPx();
  const d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  pan.x += d[0] * step;
  pan.y += d[1] * step;
  clampPan();
});

// rotate buttons: a non-drag alternative (WCAG 2.5.7 Dragging Movements)
function nudge(dir) {
  if (active || tween) return;
  if (reduceMotion) rotY += dir * 0.6;
  else velocity = dir * 0.036;           // eases out to roughly a 35° turn
}
document.getElementById('rotLeft').addEventListener('click', () => nudge(-1));
document.getElementById('rotRight').addEventListener('click', () => nudge(1));

/* ------------------------------------------------------------------
   Loop
------------------------------------------------------------------ */
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clock = new THREE.Clock();

function frame() {
  const t = clock.getElapsedTime();

  if (tween) {
    const k = Math.min(1, (performance.now() - tween.start) / tween.duration);
    const e = ease(k);
    camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
    cam.target.lerpVectors(tween.fromTarget, tween.toTarget, e);
    rotY = THREE.MathUtils.lerp(tween.fromRot, tween.toRot, e);
    if (k === 1) tween = null;
  } else if (!active) {
    if (!dragging) {
      rotY += velocity;
      velocity *= 0.94;
      if (Math.abs(velocity) < 1e-5) velocity = 0;
    }
    // ease towards the zoom/pan the visitor has set
    const v = freeView();
    const k = reduceMotion ? 1 : 0.18;
    camera.position.lerp(v.pos, k);
    cam.target.lerp(v.target, k);
  }
  pivot.rotation.y = rotY;
  camera.lookAt(cam.target);
  if (hoverNotes.classList.contains('show') && !zoomed() && !active) placeHoverNotes();
  else hoverNotes.classList.remove('show');

  // soft pulse (static when motion is paused)
  const still = motionPaused;
  hotspotSprites.forEach((s) => {
    const wanted = active ? (active === s.h ? 0.3 : 0) : 1;
    s.alpha += (wanted - s.alpha) * 0.12;
    const base = s.h.size;
    // breathe: grows to ~1.35× and shrinks to ~0.65× about every 2.4 s
    const wave = still ? 0 : Math.sin(t * 2.6 + s.phase * 6);
    s.glow.scale.setScalar(base * (1 + 0.35 * wave));
    s.glow.material.opacity = s.alpha * (0.8 + 0.2 * wave);

    // halo swells out well past the circle and fades as it goes
    const p = still ? 0.3 : (t * 0.42 + s.phase) % 1;
    s.halo.scale.setScalar(base * (0.8 + 2.0 * p));
    s.halo.material.opacity = s.alpha * Math.pow(1 - p, 1.5);
    s.glow.visible = s.halo.visible = s.alpha > 0.01;
  });

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ------------------------------------------------------------------
   Resize
------------------------------------------------------------------ */
addEventListener('resize', () => {
  camera.aspect = stageW() / stageH();
  camera.updateProjectionMatrix();
  renderer.setSize(stageW(), stageH());
  syncOutlineRes();
  clampPan();
  const view = active ? zoomView(active) : freeView();
  if (!tween) {
    camera.position.copy(view.pos);
    cam.target.copy(view.target);
  }
});
