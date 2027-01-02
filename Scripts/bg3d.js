// PREVIEW: the 3D logo (images/3d-logo.glb) as a big, light grey background on the homepage.
// It floats around like a real object: it bounces off the edges of the screen, and only the
// side that hits the edge dents in a little and springs back. It calmly moves away from the mouse.
// Clicking a link: the logo glides to its corner spot, the page turns blue, the next page opens.
const MODEL_URL = 'images/3d-logo.glb';
const DRACO_URL = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/libs/draco/gltf/';

const CRUISE = 0.05;      // normal speed, in screen widths per second (calm)
const MAX_SPEED = 2.2;    // at most this many times the normal speed, also when fleeing
const FLEE_RADIUS = 0.22; // how close the mouse may come (screen widths, measured from the logo's edge)
const FLEE_FORCE = 0.35;  // how gently it moves away from the mouse
const BOUNCE = 0.94;      // how much speed it keeps after hitting an edge
const DENT = 0.05;        // how deep the hit side dents in, relative to the logo's width
const DENT_BAND = 0.22;   // how far the dent reaches into the logo, relative to its width
const DENT_SPRING = 90;   // how fast the dent springs back out
const DENT_DAMP = 7;      // how quickly the dent stops wobbling
const SPIN = 0.6;         // how much a glancing hit makes it turn (kept small)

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
  const ratio = size.y / size.x; // height of the logo relative to its width

  const body = new THREE.Group(); // position and turn of the logo
  body.add(unit);
  scene.add(body);

  // Dents: the shader pushes the part of the logo near the side that hit the edge inwards.
  // x/y/z/w = left, right, bottom, top.
  const dentUniforms = {
    uDent: { value: new THREE.Vector4() },  // how deep each side is dented (world units)
    uEdge: { value: new THREE.Vector4() },  // where each side of the logo is now (world units)
    uBand: { value: 0.1 },                  // how far in the dent reaches (world units)
  };
  model.traverse((node) => {
    if (!node.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((material) => {
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, dentUniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>
uniform vec4 uDent;
uniform vec4 uEdge;
uniform float uBand;`)
          .replace('#include <project_vertex>', `vec4 worldDent = modelMatrix * vec4( transformed, 1.0 );
float dentR = clamp( ( worldDent.x - ( uEdge.y - uBand ) ) / uBand, 0.0, 1.0 );
float dentL = clamp( ( ( uEdge.x + uBand ) - worldDent.x ) / uBand, 0.0, 1.0 );
float dentT = clamp( ( worldDent.y - ( uEdge.w - uBand ) ) / uBand, 0.0, 1.0 );
float dentB = clamp( ( ( uEdge.z + uBand ) - worldDent.y ) / uBand, 0.0, 1.0 );
worldDent.x += uDent.x * dentL * dentL - uDent.y * dentR * dentR;
worldDent.y += uDent.z * dentB * dentB - uDent.w * dentT * dentT;
vec4 mvPosition = viewMatrix * worldDent;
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

  // Motion state, in world units.
  const pos = new THREE.Vector2(0, 0);
  const angle = Math.random() * Math.PI * 2;
  const vel = new THREE.Vector2(Math.cos(angle), Math.sin(angle)).multiplyScalar(CRUISE * view.w);
  let turn = 0;      // rotation in the screen plane
  let turnVel = 0;
  const dents = [0, 0, 0, 0].map(() => ({ d: 0, v: 0 })); // left, right, bottom, top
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

  // Half width/height of the logo as it is turned now.
  const extents = () => {
    const halfW = logoW / 2;
    const halfH = (logoW * ratio) / 2;
    const c = Math.abs(Math.cos(turn));
    const s = Math.abs(Math.sin(turn));
    return { hx: halfW * c + halfH * s, hy: halfW * s + halfH * c, halfW, halfH };
  };

  const hit = (index, speed) => {
    const cruise = CRUISE * view.w;
    dents[index].v += Math.min(speed / cruise, 3) * DENT * logoW * 14;
  };

  const step = (dt) => {
    const { hx, hy, halfW, halfH } = extents();
    const cruise = CRUISE * view.w;

    // Drift gently away from the mouse: the closer it comes, the more it eases away.
    if (mouse.active) {
      const dx = pos.x - mouse.x;
      const dy = pos.y - mouse.y;
      const inside = Math.hypot(dx / halfW, dy / halfH);
      const dist = Math.hypot(dx, dy);
      const edge = dist - dist / Math.max(inside, 0.0001);
      const reach = FLEE_RADIUS * view.w;
      if (edge < reach && dist > 0.0001) {
        const near = 1 - Math.max(edge, -reach) / reach;
        const push = near * near * FLEE_FORCE * view.w;
        vel.x += (dx / dist) * push * dt;
        vel.y += (dy / dist) * push * dt;
      }
    }

    // Ease back to the calm cruising speed.
    const speed = vel.length() || 0.0001;
    const target = THREE.MathUtils.clamp(speed + (cruise - speed) * Math.min(1, dt * 0.6), cruise * 0.5, cruise * MAX_SPEED);
    vel.multiplyScalar(target / speed);

    pos.addScaledVector(vel, dt);

    // Bounce off the edges like a solid object. A glancing hit gives it a small turn.
    const right = view.w / 2;
    const top = view.h / 2;
    if (pos.x + hx > right && vel.x > 0) {
      pos.x = right - hx; hit(1, vel.x); turnVel -= (vel.y / logoW) * SPIN; vel.x = -vel.x * BOUNCE;
    } else if (pos.x - hx < -right && vel.x < 0) {
      pos.x = -right + hx; hit(0, -vel.x); turnVel += (vel.y / logoW) * SPIN; vel.x = -vel.x * BOUNCE;
    }
    if (pos.y + hy > top && vel.y > 0) {
      pos.y = top - hy; hit(3, vel.y); turnVel += (vel.x / logoW) * SPIN; vel.y = -vel.y * BOUNCE;
    } else if (pos.y - hy < -top && vel.y < 0) {
      pos.y = -top + hy; hit(2, -vel.y); turnVel -= (vel.x / logoW) * SPIN; vel.y = -vel.y * BOUNCE;
    }
    // Stay inside, also after the window got smaller.
    pos.x = THREE.MathUtils.clamp(pos.x, -Math.max(0, right - hx), Math.max(0, right - hx));
    pos.y = THREE.MathUtils.clamp(pos.y, -Math.max(0, top - hy), Math.max(0, top - hy));

    // Turning slows down and slowly settles back to upright.
    turnVel += (-turn * 0.6 - turnVel * 0.9) * dt;
    turn = THREE.MathUtils.clamp(turn + turnVel * dt, -0.12, 0.12);

    // Dents spring back out.
    dents.forEach((dent) => {
      dent.v += (-DENT_SPRING * dent.d - DENT_DAMP * dent.v) * dt;
      dent.d = THREE.MathUtils.clamp(dent.d + dent.v * dt, -0.2 * DENT * logoW, 2.5 * DENT * logoW);
    });
  };

  const place = () => {
    body.position.set(pos.x, pos.y, 0);
    body.rotation.z = turn;
    const { hx, hy } = extents();
    dentUniforms.uEdge.value.set(pos.x - hx, pos.x + hx, pos.y - hy, pos.y + hy);
    dentUniforms.uDent.value.set(dents[0].d, dents[1].d, dents[2].d, dents[3].d);
    dentUniforms.uBand.value = DENT_BAND * logoW;
  };

  // Clicking a link: the logo glides to the corner where it sits on the other pages,
  // the page fades away, the blue transition covers the screen, then the next page opens.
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

  const goBlue = (href, clientX, clientY) => {
    const x = Math.round((clientX / window.innerWidth) * 100);
    const y = Math.round((clientY / window.innerHeight) * 100);
    const overlay = document.querySelector('.page-swoosh');
    try {
      // Tell the next page to keep the blue until its 3D logo is ready.
      sessionStorage.setItem('swoosh', JSON.stringify({ x, y, t: Date.now(), logo: true }));
    } catch (err) {
      // Private mode: the next page simply appears without the transition.
    }
    if (!overlay || reduceMotion) {
      window.location.href = href;
      return;
    }
    overlay.style.setProperty('--swoosh-x', `${x}%`);
    overlay.style.setProperty('--swoosh-y', `${y}%`);
    overlay.classList.add('is-active');
    window.setTimeout(() => { window.location.href = href; }, 460);
  };

  const flyTo = (href, clientX, clientY) => {
    if (flight) return;
    flight = {
      start: performance.now(),
      duration: 850,
      from: { x: pos.x, y: pos.y, w: logoW, turn, dents: dents.map((d) => d.d) },
      to: cornerTarget(),
      href,
      clientX,
      clientY,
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
    applySize();
    turn = from.turn * (1 - e);
    dents.forEach((dent, i) => { dent.d = from.dents[i] * (1 - e); dent.v = 0; });
    if (k >= 1 && !flight.done) {
      flight.done = true;
      goBlue(flight.href, flight.clientX, flight.clientY);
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
    document.body.classList.remove('is-leaving');
    document.querySelector('.page-swoosh')?.classList.remove('is-active');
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
      if (!flight.done) requestAnimationFrame(render);
      return;
    }
    if (!reduceMotion) {
      // Small steps keep the bounces stable on slow frames.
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
};

const begin = () => start().catch((err) => console.warn('3D background not available:', err));
if (document.readyState === 'complete') begin();
else window.addEventListener('load', begin);
