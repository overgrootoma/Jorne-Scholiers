// 3D version of the corner logo (images/3d-logo.glb). It turns slightly toward the mouse.
// No gyroscope on phones: iOS asks the visitor for permission on every visit.
// The flat logo stays visible until the model has loaded, and remains if WebGL or loading fails.
const MODEL_URL = 'images/3d-logo.glb';
const DRACO_URL = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/libs/draco/gltf/';
const MAX_TURN = 0.35; // radians left/right
const MAX_TILT = 0.22; // radians up/down

const slot = document.querySelector('.site-logo-slot');
const canvas = slot?.querySelector('.site-logo-canvas');

// Hand the last frame of the logo flight to the next page: it shows this picture at the same
// spot (head script in generate-site.js) until its own 3D logo has rendered, so nothing flashes.
const saveLogoSnapshot = (source, crop, rect, filter) => {
  try {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(rect.width * scale));
    out.height = Math.max(1, Math.round(rect.height * scale));
    out.getContext('2d').drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);
    let src = out.toDataURL('image/webp', 0.92);
    if (!src.startsWith('data:image/webp')) src = out.toDataURL('image/png');
    sessionStorage.setItem('swooshLogo', JSON.stringify({
      src, left: rect.left, top: rect.top, width: rect.width, height: rect.height, filter, t: Date.now(),
    }));
  } catch (err) {
    // No snapshot: the next page keeps the blue a moment longer instead.
  }
};

const webglAvailable = () => {
  try {
    const test = document.createElement('canvas');
    return Boolean(test.getContext('webgl2') || test.getContext('webgl'));
  } catch (err) {
    return false;
  }
};

const start = async () => {
  if (!slot || !canvas || !webglAvailable()) return;
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  // Render at a higher resolution than the screen (it is a small canvas) for crisp edges.
  renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * 1.5, 3));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  // A dark studio with a few light strips, so the chrome reads with strong contrast on the light page.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x0d0d0d);
  const strip = (w, h, x, y, z, ry = 0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    mesh.rotateZ(ry);
    studio.add(mesh);
  };
  strip(10, 1.2, 0, 6, 4);
  strip(1.4, 8, -7, 1, 3);
  strip(1, 6, 7, -1, 5, 0.3);
  strip(12, 0.6, 0, -5, 6);
  scene.environment = pmrem.fromScene(studio, 0.02).texture;

  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 100);

  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_URL);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const gltf = await loader.loadAsync(MODEL_URL);

  // Turn the model so its thinnest side points at the camera (its face looks at us), centred.
  const model = gltf.scene;
  const raw = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (raw.y < raw.x && raw.y < raw.z) model.rotation.x = Math.PI / 2;
  else if (raw.x < raw.y && raw.x < raw.z) model.rotation.y = Math.PI / 2;
  model.updateMatrixWorld(true);
  const pivot = new THREE.Group();
  pivot.add(model);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(center);
  scene.add(pivot);

  const resize = () => {
    const rect = slot.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Fit the logo's width (with a little margin for the tilt) into the view.
    const fitWidth = (size.x * 1.08) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.aspect;
    const fitHeight = (size.y * 1.1) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, 0, Math.max(fitWidth, fitHeight) + size.z);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };

  const target = { x: 0, y: 0 };
  let frame = null;
  const render = () => {
    frame = null;
    pivot.rotation.y += (target.y - pivot.rotation.y) * 0.08;
    pivot.rotation.x += (target.x - pivot.rotation.x) * 0.08;
    renderer.render(scene, camera);
    const settling = Math.abs(target.y - pivot.rotation.y) > 0.0005 || Math.abs(target.x - pivot.rotation.x) > 0.0005;
    if (settling) frame = requestAnimationFrame(render);
  };
  const requestRender = () => {
    if (frame === null) frame = requestAnimationFrame(render);
  };

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    window.addEventListener('pointermove', (event) => {
      if (leaving) return;
      const rect = slot.getBoundingClientRect();
      const dx = (event.clientX - (rect.left + rect.width / 2)) / window.innerWidth;
      const dy = (event.clientY - (rect.top + rect.height / 2)) / window.innerHeight;
      target.y = THREE.MathUtils.clamp(dx * 1.4, -1, 1) * MAX_TURN;
      target.x = THREE.MathUtils.clamp(dy * 1.4, -1, 1) * MAX_TILT;
      requestRender();
    }, { passive: true });
  }

  window.addEventListener('resize', () => {
    resize();
    requestRender();
  });

  // Going back to the homepage: the page turns blue and the logo glides, above the blue,
  // from its corner to the middle, where the homepage shows it big in the background.
  let leaving = false;
  const ratio = size.y / size.x;
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - ((-2 * k + 2) ** 3) / 2);
  const homeTarget = () => {
    // Same size as the homepage background logo (Scripts/bg3d.js), with the margins this slot uses.
    const share = window.innerWidth < 700 ? 0.9 : 0.6;
    const logoPx = Math.min(window.innerWidth * share, (window.innerHeight * 0.5) / ratio);
    // Slot size at which this slot's camera (see resize) draws the logo exactly logoPx wide,
    // so the swap to the homepage logo is seamless.
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const aspect = 1.08 / (1.1 * ratio);
    const width = logoPx * (1.08 + (2 * t * aspect * size.z) / size.x);
    const height = width / aspect;
    return { left: (window.innerWidth - width) / 2, top: (window.innerHeight - height) / 2, width, height };
  };
  const flyHome = (href, clientX, clientY) => {
    leaving = true;
    const root = document.documentElement;
    const x = Math.round(Math.min(1, Math.max(0, clientX / window.innerWidth)) * 100);
    const y = Math.round(Math.min(1, Math.max(0, clientY / window.innerHeight)) * 100);
    const overlay = document.querySelector('.page-swoosh');
    root.classList.add('swoosh-leaving');
    if (overlay) {
      overlay.style.setProperty('--swoosh-x', `${x}%`);
      overlay.style.setProperty('--swoosh-y', `${y}%`);
      overlay.classList.add('is-active');
    }
    const from = slot.getBoundingClientRect();
    const to = homeTarget();
    const fromRot = { x: pivot.rotation.x, y: pivot.rotation.y };
    const begin = performance.now();
    const duration = 850;
    if (frame !== null) cancelAnimationFrame(frame);
    const tick = (now) => {
      const k = Math.min(1, (now - begin) / duration);
      const e = ease(k);
      slot.style.margin = '0';
      slot.style.transform = 'none'; // left/top below are the on-screen position already
      slot.style.translate = 'none';
      slot.style.left = `${from.left + (to.left - from.left) * e}px`;
      slot.style.top = `${from.top + (to.top - from.top) * e}px`;
      slot.style.width = `${from.width + (to.width - from.width) * e}px`;
      slot.style.height = `${from.height + (to.height - from.height) * e}px`;
      pivot.rotation.set(fromRot.x * (1 - e), fromRot.y * (1 - e), 0);
      resize();
      renderer.render(scene, camera);
      if (k < 1) {
        requestAnimationFrame(tick);
        return;
      }
      saveLogoSnapshot(canvas, { x: 0, y: 0, w: canvas.width, h: canvas.height }, to, 'none');
      try {
        sessionStorage.setItem('swoosh', JSON.stringify({ x, y, t: Date.now(), logo: true }));
      } catch (err) {
        // Private mode: the homepage simply appears without the transition.
      }
      window.location.href = href;
    };
    requestAnimationFrame(tick);
  };

  if (!reduceMotion) {
    document.addEventListener('click', (event) => {
      if (leaving || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest('a[href]');
      if (!link || link.hasAttribute('download')) return;
      if (link.target && link.target !== '_self') return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (!/(^|\/)(index\.html)?$/.test(url.pathname)) return; // only links to the homepage
      if (url.pathname === window.location.pathname) return;
      event.preventDefault();
      const rect = link.getBoundingClientRect();
      flyHome(url.href, event.clientX || rect.left + rect.width / 2, event.clientY || rect.top + rect.height / 2);
    }, true);
  }

  // Back button after leaving: put the logo back in its corner.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted || !leaving) return;
    leaving = false;
    ['margin', 'left', 'top', 'width', 'height', 'transform', 'translate'].forEach((prop) => slot.style.removeProperty(prop));
    document.documentElement.classList.remove('swoosh-leaving');
    document.querySelector('.page-swoosh')?.classList.remove('is-active');
    resize();
    requestRender();
  });

  resize();
  renderer.render(scene, camera);
  slot.classList.add('has-3d-logo');
  // Tell the page transition (site.js) that the 3D logo is on screen, so the blue can open.
  requestAnimationFrame(() => document.dispatchEvent(new Event('logo3d:ready')));
};

const begin = () => start().then(() => {
  if (!slot?.classList.contains('has-3d-logo')) document.dispatchEvent(new Event('logo3d:failed'));
}).catch((err) => {
  // Keep the flat logo when something goes wrong.
  console.warn('3D logo not available:', err);
  document.dispatchEvent(new Event('logo3d:failed'));
});

// Arriving through the blue page transition: load the 3D logo straight away, behind the blue,
// so the page opens with the 3D logo already in place (no flat logo in between).
// Otherwise load it after the page itself, so it never slows down the content.
if (document.documentElement.classList.contains('swoosh-in')) {
  begin();
} else if (document.readyState === 'complete') {
  ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(begin);
} else {
  window.addEventListener('load', () => ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(begin));
}
