// PREVIEW: the 3D logo (images/3d-logo.glb) as a big, light grey background on the homepage.
// It flies around the screen, bounces off the edges (squashing a little, like a ball),
// and always moves away from the mouse (on phones: away from your finger).
const MODEL_URL = 'images/3d-logo.glb';
const DRACO_URL = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/libs/draco/gltf/';

const CRUISE = 0.14;      // normal speed, in screen widths per second
const FLEE_RADIUS = 0.28; // how close the mouse may come (screen widths, measured from the logo's edge)
const FLEE_FORCE = 2.6;   // how hard it pushes away from the mouse
const SQUASH = 0.9;       // how much it squashes on a bounce
const SPRING = 170;       // how fast it springs back into shape
const DAMP = 9;           // how quickly the wobble stops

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

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_URL);
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const gltf = await loader.loadAsync(MODEL_URL);

  // Face the camera, centre it, and normalise it to 1 unit wide.
  const model = gltf.scene;
  const raw = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (raw.y < raw.x && raw.y < raw.z) model.rotation.x = Math.PI / 2;
  else if (raw.x < raw.y && raw.x < raw.z) model.rotation.y = Math.PI / 2;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  model.position.sub(box.getCenter(new THREE.Vector3()));
  const unit = new THREE.Group();
  unit.add(model);
  unit.scale.setScalar(1 / size.x);
  const ratio = size.y / size.x; // height of the logo relative to its width

  // squash: the outer group is stretched/squashed; spin: small tilt and wobble.
  const squash = new THREE.Group();
  const spin = new THREE.Group();
  spin.add(unit);
  squash.add(spin);
  scene.add(squash);

  // Screen in world units (at depth 0) and the logo's size.
  const view = { w: 1, h: 1 };
  let logoW = 1;
  const resize = () => {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    view.h = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    view.w = view.h * camera.aspect;
    // Big: about 60% of the screen width (90% on phones), but never taller than half the screen.
    const share = width < 700 ? 0.9 : 0.6;
    logoW = Math.min(view.w * share, (view.h * 0.5) / ratio);
    squash.scale.setScalar(1);
    unit.scale.setScalar(logoW / size.x);
  };
  resize();

  // Motion state, in world units.
  const pos = new THREE.Vector2(0, 0);
  const angle = Math.random() * Math.PI * 2;
  const vel = new THREE.Vector2(Math.cos(angle), Math.sin(angle)).multiplyScalar(CRUISE * view.w);
  const def = { x: 0, y: 0, vx: 0, vy: 0 }; // squash amounts and their speed
  const mouse = { x: 0, y: 0, active: false };

  const toWorld = (clientX, clientY) => {
    mouse.x = (clientX / window.innerWidth - 0.5) * view.w;
    mouse.y = -(clientY / window.innerHeight - 0.5) * view.h;
    mouse.active = true;
  };
  window.addEventListener('pointermove', (e) => toWorld(e.clientX, e.clientY), { passive: true });
  window.addEventListener('pointerdown', (e) => toWorld(e.clientX, e.clientY), { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse.active = false; });
  window.addEventListener('touchend', () => { mouse.active = false; }, { passive: true });

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const step = (dt) => {
    const halfW = logoW / 2;
    const halfH = (logoW * ratio) / 2;

    // Run away from the mouse: the closer it is to the logo, the harder the push.
    if (mouse.active) {
      const dx = pos.x - mouse.x;
      const dy = pos.y - mouse.y;
      // Distance from the mouse to the logo's edge (roughly, as an ellipse).
      const nx = dx / halfW;
      const ny = dy / halfH;
      const inside = Math.hypot(nx, ny);
      const dist = Math.hypot(dx, dy);
      const edge = dist - dist / Math.max(inside, 0.0001);
      const reach = FLEE_RADIUS * view.w;
      if (edge < reach && dist > 0.0001) {
        const push = (1 - Math.max(edge, -reach) / reach) * FLEE_FORCE * view.w;
        vel.x += (dx / dist) * push * dt;
        vel.y += (dy / dist) * push * dt;
      }
    }

    // Drift back to cruising speed (never stops, never races off).
    const speed = vel.length() || 0.0001;
    const cruise = CRUISE * view.w;
    const maxSpeed = cruise * 6;
    const target = THREE.MathUtils.clamp(speed + (cruise - speed) * Math.min(1, dt * 1.2), cruise * 0.6, maxSpeed);
    vel.multiplyScalar(target / speed);

    pos.addScaledVector(vel, dt);

    // Bounce off the edges of the screen, and squash on impact.
    const maxX = Math.max(0, view.w / 2 - halfW);
    const maxY = Math.max(0, view.h / 2 - halfH);
    if (pos.x > maxX || pos.x < -maxX) {
      pos.x = THREE.MathUtils.clamp(pos.x, -maxX, maxX);
      const hit = Math.abs(vel.x) / cruise;
      vel.x = -vel.x;
      def.vx -= SQUASH * Math.min(hit, 3);
      def.vy += SQUASH * 0.6 * Math.min(hit, 3);
    }
    if (pos.y > maxY || pos.y < -maxY) {
      pos.y = THREE.MathUtils.clamp(pos.y, -maxY, maxY);
      const hit = Math.abs(vel.y) / cruise;
      vel.y = -vel.y;
      def.vy -= SQUASH * Math.min(hit, 3);
      def.vx += SQUASH * 0.6 * Math.min(hit, 3);
    }

    // Jelly spring back into shape.
    def.vx += (-SPRING * def.x - DAMP * def.vx) * dt;
    def.vy += (-SPRING * def.y - DAMP * def.vy) * dt;
    def.x = THREE.MathUtils.clamp(def.x + def.vx * dt, -0.35, 0.35);
    def.y = THREE.MathUtils.clamp(def.y + def.vy * dt, -0.35, 0.35);
  };

  // Clicking a link: the logo glides to the corner where it sits on the other pages,
  // the page fades away, and then the next page opens.
  let flight = null;
  const slot = document.querySelector('.site-logo-slot');
  const cornerTarget = () => {
    // The corner logo is hidden on this page; give it its usual size again to measure it.
    const rootStyle = getComputedStyle(document.documentElement);
    for (const name of ['--site-logo-height', '--site-logo-offset-y', '--site-logo-offset-x']) {
      slot.style.setProperty(name, rootStyle.getPropertyValue(name));
    }
    const rect = slot.getBoundingClientRect();
    const px = view.w / window.innerWidth;
    // Fitted like the corner logo itself (Scripts/logo3d.js): width with a little margin, centred.
    const widthPx = Math.min(rect.width / 1.08, rect.height / 1.1 / ratio);
    return {
      x: (rect.left + rect.width / 2 - window.innerWidth / 2) * px,
      y: -(rect.top + rect.height / 2 - window.innerHeight / 2) * px,
      w: widthPx * px,
    };
  };
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - ((-2 * k + 2) ** 3) / 2);
  const flyTo = (href) => {
    if (flight) return;
    flight = {
      start: performance.now(),
      duration: 850,
      from: { x: pos.x, y: pos.y, w: logoW, rx: spin.rotation.x, ry: spin.rotation.y, rz: spin.rotation.z, dx: def.x, dy: def.y },
      to: cornerTarget(),
      href,
    };
    document.body.classList.add('is-leaving');
    if (reduceMotion) requestAnimationFrame(render);
  };
  const flyStep = (now) => {
    const k = Math.min(1, (now - flight.start) / flight.duration);
    const e = ease(k);
    const { from, to } = flight;
    pos.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
    logoW = from.w + (to.w - from.w) * e;
    unit.scale.setScalar(logoW / size.x);
    def.x = from.dx * (1 - e);
    def.y = from.dy * (1 - e);
    spin.rotation.set(from.rx * (1 - e), from.ry * (1 - e), from.rz * (1 - e));
    if (k >= 1 && !flight.done) {
      flight.done = true;
      window.setTimeout(() => { window.location.href = flight.href; }, 60);
    }
  };

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.hasAttribute('download') || !slot) return;
    if (link.target && link.target !== '_self') return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (!/(\.html|\/)$/.test(url.pathname)) return;
    if (url.pathname === window.location.pathname) return;
    event.preventDefault();
    flyTo(url.href);
  }, true);

  // Coming back with the browser's back button: start floating again.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    flight = null;
    document.body.classList.remove('is-leaving');
    resize();
    last = performance.now();
    requestAnimationFrame(render);
  });

  let last = performance.now();
  let t = 0;
  let running = true;
  const render = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    if (flight) {
      flyStep(now);
      squash.position.set(pos.x, pos.y, 0);
      squash.scale.set(1 + def.x, 1 + def.y, 1);
      renderer.render(scene, camera);
      if (!flight.done) requestAnimationFrame(render);
      return;
    }
    if (!reduceMotion) {
      // Small steps keep the bounces stable on slow frames.
      const sub = 3;
      for (let i = 0; i < sub; i += 1) step(dt / sub);
    }
    squash.position.set(pos.x, pos.y, 0);
    squash.scale.set(1 + def.x, 1 + def.y, 1 + (def.x + def.y) * 0.3);
    // Lean into the direction it flies, with a slow turn.
    spin.rotation.z = THREE.MathUtils.clamp(vel.y / (CRUISE * view.w * 8), -0.2, 0.2);
    spin.rotation.y = reduceMotion ? 0 : Math.sin(t * 0.5) * 0.35 + THREE.MathUtils.clamp(vel.x / (CRUISE * view.w * 6), -0.3, 0.3);
    spin.rotation.x = reduceMotion ? 0 : Math.sin(t * 0.37 + 1) * 0.15;
    renderer.render(scene, camera);
    if (running && !reduceMotion) requestAnimationFrame(render);
  };

  document.addEventListener('visibilitychange', () => {
    const wasRunning = running;
    running = !document.hidden;
    if (running && !wasRunning) {
      last = performance.now();
      requestAnimationFrame(render);
    }
  });

  window.addEventListener('resize', () => {
    resize();
    if (reduceMotion) render(performance.now());
  });

  requestAnimationFrame(render);
  document.body.classList.add('has-3d-background');
};

const begin = () => start().catch((err) => console.warn('3D background not available:', err));
if (document.readyState === 'complete') begin();
else window.addEventListener('load', begin);
