/* ------------------------------------------------------------------
   Gaussian splat viewer (head page, bottom section).
   Rendered with GaussianSplats3D; dragging works like the head
   models above: orbit only, no zoom (so the page still scrolls).
   The 26 MB file only starts loading when the section is near the
   screen, and the viewer stops drawing while it is off screen.
------------------------------------------------------------------ */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as GS from '@mkkellogg/gaussian-splats-3d';

const DOWNLOADING = 0;   // the library's LoaderStatus.Downloading (not exported)
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function mountSplat(cfg) {
  const section = document.getElementById('splatSection');
  const root = document.getElementById('splatViewer');
  const status = document.getElementById('splatStatus');
  section.hidden = false;
  if (cfg.title) document.getElementById('splatTitle').textContent = cfg.title;
  if (cfg.credit) document.getElementById('splatCredit').textContent = cfg.credit;

  let viewer = null;
  let controls = null;
  let running = false;
  let raf = 0;

  function start() {
    // SuperSplat/3DGS files are usually y-down: cfg.up flips the camera to match
    viewer = new GS.Viewer({
      rootElement: root,
      cameraUp: cfg.up,
      initialCameraPosition: cfg.cameraPosition,
      initialCameraLookAt: cfg.target,
      useBuiltInControls: false,       // our own controls below (no zoom, no page-wide key shortcuts)
      sharedMemoryForWorkers: false,   // the local server isn't cross-origin isolated
      antialiased: true,               // file was exported in "mip" render mode
      sceneRevealMode: reduceMotion ? GS.SceneRevealMode.Instant : GS.SceneRevealMode.Gradual,
      logLevel: GS.LogLevel.None,
    });

    controls = new OrbitControls(viewer.camera, viewer.renderer.domElement);
    controls.target.fromArray(cfg.target);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = true;
    controls.update();

    viewer.addSplatScene(cfg.src, {
      showLoadingUI: false,
      progressiveLoad: true,
      splatAlphaRemovalThreshold: 5,
      onProgress: (pct, label, stage) => {
        if (stage === DOWNLOADING) status.textContent = `Cargando escaneo… ${Math.round(pct)}%`;
        else status.textContent = 'Preparando escaneo…';
      },
    }).then(() => {
      status.hidden = true;
    }).catch((err) => {
      console.error('Could not load splat', err);
      status.textContent = 'No se pudo cargar el escaneo.';
    });

    resume();
  }

  const loop = () => { controls.update(); raf = requestAnimationFrame(loop); };
  function resume() {
    if (!viewer || running) return;
    running = true;
    viewer.start();
    loop();
  }
  function pause() {
    if (!viewer || !running) return;
    running = false;
    viewer.stop();
    cancelAnimationFrame(raf);
  }

  // load when the section comes near; pause drawing when it's off screen
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { if (!viewer) start(); else resume(); }
    else pause();
  }, { rootMargin: '300px 0px' }).observe(section);

  // rotate buttons: a non-drag alternative (WCAG 2.5.7), same as the model above
  const turn = (dir) => {
    if (!controls) return;
    const cam = viewer.camera;
    cam.position.sub(controls.target).applyAxisAngle(cam.up, dir * 0.5).add(controls.target);
    controls.update();
  };
  document.getElementById('splatLeft').addEventListener('click', () => turn(-1));
  document.getElementById('splatRight').addEventListener('click', () => turn(1));
}
