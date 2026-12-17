// PREVIEW: the 3D logo (images/3d-logo.glb) as a full-screen background on the homepage.
// It floats slowly on its own and turns toward the mouse (phones: tilts with the device).
const MODEL_URL = 'images/3d-logo.glb';
const DRACO_URL = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/libs/draco/gltf/';
const MAX_TURN = 0.55; // radians left/right toward the mouse
const MAX_TILT = 0.3;  // radians up/down toward the mouse
const FILL = 0.9;      // part of the screen width the logo fills

const canvas = document.querySelector('.home-bg-canvas');

const webglAvailable = () => {
  try {
    const test = document.createElement('canvas');
    return Boolean(test.getContext('webgl2') || test.getContext('webgl'));
  } catch (err) {
    return false;
  }
};

const start = async () => {
  if (!canvas || !webglAvailable()) return;
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  // Same dark studio with light strips as the corner logo, so the chrome reads the same.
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

  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);

  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_URL);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const gltf = await loader.loadAsync(MODEL_URL);

  const model = gltf.scene;
  const raw = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (raw.y < raw.x && raw.y < raw.z) model.rotation.x = Math.PI / 2;
  else if (raw.x < raw.y && raw.x < raw.z) model.rotation.y = Math.PI / 2;
  model.updateMatrixWorld(true);
  const pivot = new THREE.Group();
  pivot.add(model);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  model.position.sub(box.getCenter(new THREE.Vector3()));
  scene.add(pivot);

  const resize = () => {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // Fill most of the screen width.
    const fitWidth = (size.x / FILL) / 2 / halfFov / camera.aspect;
    camera.position.set(0, 0, fitWidth + size.z / 2);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const target = { x: 0, y: 0 };
  const startTime = performance.now();
  let running = true;
  const render = (now) => {
    const t = (now - startTime) / 1000;
    // Slow float on its own, on top of the mouse direction.
    const driftY = reduceMotion ? 0 : Math.sin(t * 0.25) * 0.18;
    const driftX = reduceMotion ? 0 : Math.sin(t * 0.18 + 1) * 0.08;
    pivot.rotation.y += (target.y + driftY - pivot.rotation.y) * 0.05;
    pivot.rotation.x += (target.x + driftX - pivot.rotation.x) * 0.05;
    pivot.position.y = reduceMotion ? 0 : Math.sin(t * 0.4) * size.y * 0.02;
    renderer.render(scene, camera);
    if (running && !reduceMotion) requestAnimationFrame(render);
  };

  if (!reduceMotion) {
    window.addEventListener('pointermove', (event) => {
      const dx = event.clientX / window.innerWidth - 0.5;
      const dy = event.clientY / window.innerHeight - 0.5;
      target.y = THREE.MathUtils.clamp(dx * 2, -1, 1) * MAX_TURN;
      target.x = THREE.MathUtils.clamp(dy * 2, -1, 1) * MAX_TILT;
    }, { passive: true });

    const touchScreen = window.matchMedia('(hover: none), (pointer: coarse)').matches;
    if (touchScreen && 'DeviceOrientationEvent' in window) {
      let nb = null;
      let ng = null;
      const onOrientation = (event) => {
        if (event.beta === null || event.gamma === null) return;
        if (nb === null) { nb = event.beta; ng = event.gamma; }
        nb += (event.beta - nb) * 0.01;
        ng += (event.gamma - ng) * 0.01;
        target.y = THREE.MathUtils.clamp((event.gamma - ng) / 25, -1, 1) * MAX_TURN;
        target.x = THREE.MathUtils.clamp((event.beta - nb) / 25, -1, 1) * MAX_TILT;
      };
      const listen = () => window.addEventListener('deviceorientation', onOrientation, { passive: true });
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        document.addEventListener('touchend', () => {
          DeviceOrientationEvent.requestPermission().then((s) => { if (s === 'granted') listen(); }).catch(() => {});
        }, { once: true, passive: true });
      } else {
        listen();
      }
    }

    // Stop drawing while the tab is hidden.
    document.addEventListener('visibilitychange', () => {
      const wasRunning = running;
      running = !document.hidden;
      if (running && !wasRunning) requestAnimationFrame(render);
    });
  }

  window.addEventListener('resize', () => {
    resize();
    if (reduceMotion) render(performance.now());
  });

  resize();
  requestAnimationFrame(render);
  document.body.classList.add('has-3d-background');
};

const begin = () => start().catch((err) => console.warn('3D background not available:', err));
if (document.readyState === 'complete') begin();
else window.addEventListener('load', begin);
