// The 3D logo (images/3d-logo.glb) as a big, light grey background on the homepage.
// It stays in the middle and reacts to the mouse like a real object: it turns and tilts toward
// the pointer with a little weight and overshoot, leans slightly along, and the surface gives way
// softly where the pointer is. It breathes very slowly on its own.
// Clicking a link: the logo glides to its corner spot, the page turns blue, the next page opens.
const MODEL_URL = 'images/3d-logo.glb';
const DRACO_URL = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/libs/draco/gltf/';

const MAX_TURN = 0.5;     // radians left/right toward the mouse
const MAX_TILT = 0.28;    // radians up/down toward the mouse
const SHIFT = 0.025;      // how far it leans along with the mouse, relative to the screen width
const SPRING = 28;        // how quickly it follows the mouse (higher = quicker)
const DAMP = 8.5;         // how smoothly it settles (lower = more overshoot)
const PRESS = 0.035;      // how deep the surface gives way under the pointer, relative to the logo's width
const PRESS_RADIUS = 0.16; // how wide that soft spot is, relative to the logo's width

const canvas = document.querySelector('.home-bg-canvas');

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
  const ratio = size.y / size.x; // height of the logo relative to its width

  const body = new THREE.Group(); // position and turn of the logo
  body.add(unit);
  scene.add(body);

  // Soft spot: the shader pushes the surface away from the viewer around the pointer.
  const pressUniforms = {
    uPress: { value: new THREE.Vector3() }, // x, y: pointer in world units, z: depth
    uRadius: { value: 0.1 },
  };
  model.traverse((node) => {
    if (!node.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => {
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, pressUniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>
uniform vec3 uPress;
uniform float uRadius;`)
          .replace('#include <project_vertex>', `vec4 worldPress = modelMatrix * vec4( transformed, 1.0 );
float pressD = length( worldPress.xy - uPress.xy ) / uRadius;
worldPress.z -= uPress.z * exp( -pressD * pressD );
vec4 mvPosition = viewMatrix * worldPress;
gl_Position = projectionMatrix * mvPosition;`);
      };
      material.needsUpdate = true;
    });
  });

  // Screen in world units (at depth 0) and the logo's size.
  const view = { w: 1, h: 1 };
  let logoW = 1;
  const applySize = () => unit.scale.setScalar(logoW / size.x);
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
    applySize();
  };
  resize();

  // State: position (only leans a little), turn and tilt with their speeds, and the soft spot.
  const pos = new THREE.Vector2(0, 0);
  const rot = { x: 0, y: 0, vx: 0, vy: 0 };
  const lean = { x: 0, y: 0, vx: 0, vy: 0 };
  const press = { x: 0, y: 0, d: 0 };
  const mouse = { nx: 0, ny: 0, active: false }; // -0.5 .. 0.5 across the screen
  let turn = 0; // kept for the flight to the corner

  const toPointer = (clientX, clientY) => {
    mouse.nx = clientX / window.innerWidth - 0.5;
    mouse.ny = clientY / window.innerHeight - 0.5;
    mouse.active = true;
  };
  window.addEventListener('pointermove', (e) => toPointer(e.clientX, e.clientY), { passive: true });
  window.addEventListener('pointerdown', (e) => toPointer(e.clientX, e.clientY), { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse.active = false; });
  window.addEventListener('touchend', () => { mouse.active = false; }, { passive: true });

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t = 0;

  const spring = (state, key, velKey, goal, dt) => {
    state[velKey] += (SPRING * (goal - state[key]) - DAMP * state[velKey]) * dt;
    state[key] += state[velKey] * dt;
  };

  const step = (dt) => {
    t += dt;
    // Where it wants to face: toward the pointer, or back to the front when the pointer leaves.
    const gx = mouse.active ? THREE.MathUtils.clamp(mouse.nx * 2, -1, 1) : 0;
    const gy = mouse.active ? THREE.MathUtils.clamp(mouse.ny * 2, -1, 1) : 0;
    // A very slow breathing sway on top, so it never looks frozen.
    const swayY = Math.sin(t * 0.35) * 0.03;
    const swayX = Math.sin(t * 0.27 + 1) * 0.02;
    spring(rot, 'y', 'vy', gx * MAX_TURN + swayY, dt);
    spring(rot, 'x', 'vx', gy * MAX_TILT + swayX, dt);
    spring(lean, 'x', 'vx', gx * SHIFT * view.w, dt);
    spring(lean, 'y', 'vy', -gy * SHIFT * view.w + Math.sin(t * 0.5) * 0.004 * view.h, dt);
    // The soft spot follows the pointer and only presses in when the pointer is on the logo.
    const px = mouse.nx * view.w;
    const py = -mouse.ny * view.h;
    press.x += (px - press.x) * Math.min(1, dt * 10);
    press.y += (py - press.y) * Math.min(1, dt * 10);
    const onLogo = mouse.active && Math.abs(px - pos.x) < logoW / 2 && Math.abs(py - pos.y) < (logoW * ratio) / 2;
    press.d += ((onLogo ? PRESS * logoW : 0) - press.d) * Math.min(1, dt * 4);
  };

  const place = () => {
    body.position.set(pos.x + lean.x, pos.y + lean.y, 0);
    body.rotation.set(rot.x, rot.y, turn);
    pressUniforms.uPress.value.set(press.x, press.y, press.d);
    pressUniforms.uRadius.value = PRESS_RADIUS * logoW;
  };

  // Clicking a link: the logo glides to the corner where it sits on the other pages,
  // the page fades away, the blue transition covers the screen, then the next page opens.
  let flight = null;
  const slot = document.querySelector('.site-logo-slot');
  // The logo's vertices at rest, centred, in model units (sampled), for measuring its drawn size.
  let points = null;
  const restPoints = () => {
    if (points) return points;
    points = [];
    model.updateMatrixWorld(true);
    const toUnit = new THREE.Matrix4().copy(unit.matrixWorld).invert();
    const vertex = new THREE.Vector3();
    model.traverse((node) => {
      if (!node.isMesh || !node.geometry?.attributes?.position) return;
      const matrix = new THREE.Matrix4().multiplyMatrices(toUnit, node.matrixWorld);
      const position = node.geometry.attributes.position;
      const stride = Math.max(1, Math.floor(position.count / 20000));
      for (let i = 0; i < position.count; i += stride) {
        points.push(vertex.fromBufferAttribute(position, i).applyMatrix4(matrix).clone());
      }
    });
    return points;
  };
  const cornerTarget = () => {
    // The corner logo is hidden on this page; give it its usual size again to measure it.
    const rootStyle = getComputedStyle(document.documentElement);
    for (const name of ['--site-logo-height', '--site-logo-offset-y', '--site-logo-offset-x']) {
      slot.style.setProperty(name, rootStyle.getPropertyValue(name));
    }
    const rect = slot.getBoundingClientRect();
    const px = view.w / window.innerWidth;
    // Exactly as wide as the corner logo draws itself (Scripts/logo3d.js: camera fov 20,
    // fitted with a small margin and pulled back by the logo's depth), so the swap is seamless.
    const t = Math.tan(THREE.MathUtils.degToRad(20 / 2));
    const aspect = rect.width / rect.height;
    const fitW = (size.x * 1.08) / 2 / t / aspect;
    const fitH = (size.y * 1.1) / 2 / t;
    const distance = Math.max(fitW, fitH) + size.z;
    // Project the logo's own points like that camera does: its front sticks out a little,
    // so it looks slightly wider than its middle plane.
    let minX = Infinity;
    let maxX = -Infinity;
    restPoints().forEach((point) => {
      const x = point.x / (distance - point.z);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    });
    const drawnPx = ((maxX - minX) / (2 * t * aspect)) * rect.width;
    const widthPx = Number.isFinite(drawnPx) ? drawnPx : (rect.width * size.x) / (2 * distance * t * aspect);
    return {
      rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      x: (rect.left + rect.width / 2 - window.innerWidth / 2) * px,
      y: -(rect.top + rect.height / 2 - window.innerHeight / 2) * px,
      w: widthPx * px,
    };
  };
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - ((-2 * k + 2) ** 3) / 2);

  const goBlue = (href, clientX, clientY) => {
    const x = Math.round(Math.min(1, Math.max(0, clientX / window.innerWidth)) * 100);
    const y = Math.round(Math.min(1, Math.max(0, clientY / window.innerHeight)) * 100);
    const overlay = document.querySelector('.page-swoosh');
    try {
      // Tell the next page to keep the blue until its 3D logo is ready.
      sessionStorage.setItem('swoosh', JSON.stringify({ x, y, t: Date.now(), logo: true }));
    } catch (err) {
      // Private mode: the next page simply appears without the transition.
    }
    window.location.href = href;
  };

  // The blue starts right away, from the click point; the logo glides to its corner above it.
  const startBlue = (clientX, clientY) => {
    const overlay = document.querySelector('.page-swoosh');
    if (!overlay || reduceMotion) return;
    overlay.style.setProperty('--swoosh-x', `${Math.round(Math.min(1, Math.max(0, clientX / window.innerWidth)) * 100)}%`);
    overlay.style.setProperty('--swoosh-y', `${Math.round(Math.min(1, Math.max(0, clientY / window.innerHeight)) * 100)}%`);
    overlay.classList.add('is-active');
    document.documentElement.classList.add('swoosh-leaving');
  };

  const flyTo = (href, clientX, clientY) => {
    if (flight) return;
    flight = {
      start: performance.now(),
      duration: 850,
      from: { x: pos.x + lean.x, y: pos.y + lean.y, w: logoW, rx: rot.x, ry: rot.y, press: press.d },
      to: cornerTarget(),
      href,
      clientX,
      clientY,
    };
    document.body.classList.add('is-leaving');
    startBlue(clientX, clientY);
    if (reduceMotion) requestAnimationFrame(render);
  };
  const flyStep = (now) => {
    const k = Math.min(1, (now - flight.start) / flight.duration);
    const e = ease(k);
    const { from, to } = flight;
    pos.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
    lean.x = 0; lean.y = 0;
    logoW = from.w + (to.w - from.w) * e;
    applySize();
    rot.x = from.rx * (1 - e);
    rot.y = from.ry * (1 - e);
    press.d = from.press * (1 - e);
    if (k >= 1 && !flight.done) {
      flight.done = true;
      flight.snapshot = true;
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
    const rect = link.getBoundingClientRect();
    flyTo(url.href, event.clientX || rect.left + rect.width / 2, event.clientY || rect.top + rect.height / 2);
  }, true);

  // Coming back with the browser's back button: start floating again.
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    flight = null;
    pos.set(0, 0);
    document.body.classList.remove('is-leaving');
    document.querySelector('.page-swoosh')?.classList.remove('is-active');
    document.documentElement.classList.remove('swoosh-leaving');
    resize();
    last = performance.now();
    requestAnimationFrame(render);
  });

  let last = performance.now();
  let running = true;
  function render(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (flight) {
      flyStep(now);
      place();
      renderer.render(scene, camera);
      if (flight.snapshot) {
        // Cut the corner out of the full-screen canvas, right after drawing the last frame.
        flight.snapshot = false;
        const r = flight.to.rect;
        const sx = canvas.width / window.innerWidth;
        const sy = canvas.height / window.innerHeight;
        saveLogoSnapshot(canvas, { x: r.left * sx, y: r.top * sy, w: r.width * sx, h: r.height * sy }, r, 'grayscale(1)');
        goBlue(flight.href, flight.clientX, flight.clientY);
      }
      if (!flight.done) requestAnimationFrame(render);
      return;
    }
    if (!reduceMotion) {
      // Small steps keep the springs smooth on slow frames.
      const sub = 3;
      for (let i = 0; i < sub; i += 1) step(dt / sub);
    }
    place();
    renderer.render(scene, camera);
    if (running && !reduceMotion) requestAnimationFrame(render);
  }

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
  // Tell the page transition (site.js) that the logo is on screen, so the blue can open.
  requestAnimationFrame(() => requestAnimationFrame(() => document.dispatchEvent(new Event('logo3d:ready'))));
};

const begin = () => start().then(() => {
  if (!document.body.classList.contains('has-3d-background')) document.dispatchEvent(new Event('logo3d:failed'));
}).catch((err) => {
  console.warn('3D background not available:', err);
  document.dispatchEvent(new Event('logo3d:failed'));
});
// Arriving through the blue transition: start straight away, so the logo is there above the blue.
if (document.documentElement.classList.contains('swoosh-in') || document.readyState === 'complete') begin();
else window.addEventListener('load', begin);
