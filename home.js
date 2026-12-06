// slowmorn — home: 바다가 보이는 카페.
// A wooden café counter under a window onto the sea, four clay objects
// on it (one per service), and a wind chime (풍경) hanging from the
// window frame. The painted sky, sea and frame (home.css) sit behind a
// transparent canvas; this file tells them where the counter's edge
// lands (--wall-top) and where the horizon goes (--horizon), and lays a
// .thing button over each object. Every few seconds the next object
// glows, hops and shows its name, so it reads as something to press;
// hover, tap or focus opens its card and pauses the round.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const root = document.documentElement;
const scene3 = document.querySelector('.scene');
const canvas = document.querySelector('.stage');
const frameEl = document.querySelector('.window-frame');
const things = [...document.querySelectorAll('.thing')];

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

if (scene3 && canvas && things.length === 5 && webglOK()) start();

function start() {
  root.classList.add('is-3d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

  /* ---------- light: low warm sun through the window, cool fill ---------- */
  scene.add(new THREE.HemisphereLight(0xdcecef, 0xb98a68, 1.2));
  const sun = new THREE.DirectionalLight(0xffdfba, 2.7);
  sun.position.set(-7, 6, -2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -4, near: 1, far: 30 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff3e6, 0.9);
  fill.position.set(3, 4, 9);
  scene.add(fill);

  /* ---------- the counter ---------- */
  const topWood = new THREE.MeshStandardMaterial({ map: woodTexture(false), roughness: 0.7, color: 0xffffff });
  const frontWood = new THREE.MeshStandardMaterial({ map: woodTexture(true), roughness: 0.85, color: 0xd9c2ae });
  const slab = new THREE.Mesh(new RoundedBoxGeometry(80, 0.24, 2.7, 3, 0.06), topWood);
  slab.position.set(0, -0.12, -0.15);
  slab.receiveShadow = true;
  const body = new THREE.Mesh(new THREE.BoxGeometry(80, 10, 2.3), frontWood);
  body.position.set(0, -5.2, -0.3);
  body.receiveShadow = true;
  scene.add(slab, body);
  const EDGE_Z = -0.15 + 1.35;

  /* ---------- clay ---------- */
  const clay = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78, metalness: 0 });
  const C = {
    cream: clay(0xf3ebdd), coral: clay(0xee8463), teal: clay(0x3e9e92),
    butter: clay(0xf3c65a), ink: clay(0x2c3640), pink: clay(0xf4b7a8), coffee: clay(0x5a3626),
  };
  const box = (w, h, d, r, mat) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat);
  const cyl = (rt, rb, h, mat, seg = 40) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);

  function wallet() {
    const g = new THREE.Group();
    const b = box(0.95, 0.62, 0.3, 0.12, C.cream);
    b.position.set(-0.12, 0.31, 0);
    b.rotation.set(0, 0.35, -0.08);
    const flap = box(0.97, 0.26, 0.33, 0.1, C.coral);
    flap.position.set(-0.1, 0.5, 0.01);
    flap.rotation.copy(b.rotation);
    const snap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), C.ink);
    snap.position.set(-0.02, 0.44, 0.19);
    g.add(b, flap, snap);
    for (let i = 0; i < 3; i++) {
      const coin = cyl(0.21, 0.21, 0.085, i === 1 ? C.teal : C.butter);
      coin.position.set(0.48 + (i % 2) * 0.03, 0.045 + i * 0.09, 0.28);
      g.add(coin);
    }
    const lean = cyl(0.2, 0.2, 0.08, C.butter);
    lean.rotation.set(Math.PI / 2 - 0.3, 0, 0.2);
    lean.position.set(0.2, 0.2, 0.42);
    g.add(lean);
    return g;
  }

  function bottle() {
    const g = new THREE.Group();
    const b = cyl(0.25, 0.27, 0.72, C.cream);
    b.position.y = 0.36;
    const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.262, 0.022, 12, 48), C.teal);
    band1.rotation.x = Math.PI / 2;
    band1.position.y = 0.26;
    const band2 = band1.clone();
    band2.position.y = 0.46;
    const collar = cyl(0.285, 0.285, 0.14, C.coral);
    collar.position.y = 0.79;
    const teat = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.12, 8, 20), C.pink);
    teat.position.y = 0.98;
    g.add(b, band1, band2, collar, teat);
    return g;
  }

  function boxes() {
    const g = new THREE.Group();
    const big = box(1.0, 0.5, 0.74, 0.09, C.teal);
    big.position.y = 0.25;
    const grip = box(0.3, 0.07, 0.04, 0.03, C.ink);
    grip.position.set(0, 0.34, 0.375);
    const small = box(0.7, 0.38, 0.58, 0.08, C.cream);
    small.position.set(-0.06, 0.69, -0.02);
    small.rotation.y = 0.28;
    const lid = box(0.74, 0.08, 0.62, 0.04, C.coral);
    lid.position.set(-0.06, 0.9, -0.02);
    lid.rotation.y = 0.28;
    g.add(big, grip, small, lid);
    return g;
  }

  function books() {
    const g = new THREE.Group();
    const spec = [
      [1.0, 0.17, 0.7, C.coral, 0.05],
      [0.94, 0.15, 0.66, C.butter, -0.12],
      [0.9, 0.18, 0.64, C.ink, 0.18],
      [0.84, 0.13, 0.6, C.teal, -0.04],
    ];
    let y = 0;
    for (const [w, h, d, mat, rot] of spec) {
      const cover = box(w, h, d, 0.04, mat);
      cover.position.set(0, y + h / 2, 0);
      cover.rotation.y = rot;
      const pages = box(w * 0.97, h * 0.64, d * 0.9, 0.02, C.cream);
      pages.position.set(0.035, y + h / 2, 0.02);
      pages.rotation.y = rot;
      g.add(cover, pages);
      y += h;
    }
    return g;
  }

  // 풍경: pivot at the top, everything hangs below
  function chime() {
    const g = new THREE.Group();
    const string = cyl(0.012, 0.012, 0.55, C.ink, 8);
    string.position.y = -0.275;
    const bellShape = [
      [0.0, 0.0], [0.07, 0.0], [0.11, -0.04], [0.15, -0.14], [0.2, -0.3], [0.27, -0.44], [0.29, -0.48], [0.0, -0.48],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const bell = new THREE.Mesh(new THREE.LatheGeometry(bellShape, 40), C.teal);
    bell.position.y = -0.55;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), C.teal);
    knob.position.y = -0.55;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 10, 40), C.cream);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -1.02;
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), C.butter);
    clapper.position.y = -1.07;
    const thread = cyl(0.008, 0.008, 0.3, C.ink, 6);
    thread.position.y = -1.25;
    const strip = box(0.26, 0.62, 0.025, 0.012, C.cream);
    strip.position.y = -1.71;
    const band = box(0.265, 0.1, 0.03, 0.012, C.coral);
    band.position.y = -1.51;
    g.add(string, bell, knob, rim, clapper, thread, strip, band);
    return g;
  }

  function cup() {
    const g = new THREE.Group();
    const saucer = cyl(0.42, 0.36, 0.05, C.cream);
    saucer.position.y = 0.025;
    const c = cyl(0.25, 0.2, 0.36, C.cream);
    c.position.y = 0.23;
    const coffee = cyl(0.225, 0.225, 0.01, C.coffee);
    coffee.position.y = 0.395;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 10, 24, Math.PI * 1.2), C.cream);
    handle.position.set(0.25, 0.24, 0);
    handle.rotation.z = -Math.PI * 0.6;
    g.add(saucer, c, coffee, handle);
    g.rotation.y = -0.5;
    return g;
  }

  const shadowed = (g) => { g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; };

  const objects = [wallet, bottle, boxes, books, chime].map((make, i) => {
    const g = shadowed(make());
    scene.add(g);
    return { group: g, lift: 0, target: 0, spin: 0, hanging: i === 4 };
  });
  const decor = shadowed(cup());
  scene.add(decor);

  // a warm glow that drifts to whichever object is lit
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffd9a0, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: 0,
  }));
  scene.add(glow);
  const glowAt = new THREE.Vector3();
  let glowOpacity = 0;

  /* ---------- layout ---------- */
  let W = 1, H = 1;
  const box3 = new THREE.Box3();
  const v = new THREE.Vector3();
  const centres = [];

  function layout() {
    W = scene3.clientWidth;
    H = scene3.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;

    const narrow = camera.aspect < 0.85;
    const scale = narrow ? 1.3 : 1;
    const gap = narrow ? 1.55 : 1.95;
    objects.slice(0, 4).forEach((o, i) => {
      o.group.scale.setScalar(scale);
      o.group.position.set((i - 1.5) * gap, 0, 0);
    });

    const span = gap * 3 + scale * 1.7;
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tanH = tanV * camera.aspect;
    const d = Math.max(span / 2 / tanH, narrow ? 6 : 9.5);
    const h = d * 0.16;
    const yN = narrow ? -0.12 : -0.26;
    const beta = Math.atan(h / d);
    const alpha = beta - Math.atan(-yN * tanV);
    camera.position.set(0, h, d);
    camera.lookAt(0, h - d * Math.tan(alpha), 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // the cup only where there is room beside the row
    decor.visible = !narrow && camera.aspect > 1.25;
    decor.position.set(2.5 * gap, 0, 0.35);

    // hang the chime from the bottom of the window beam
    const beam = frameEl ? parseFloat(getComputedStyle(frameEl).borderTopWidth) || 70 : 70;
    const chimeZ = -0.6;
    const ndcX = narrow ? 0.5 : 0.48;
    const ndcY = 1 - (beam / H) * 2;
    v.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position).normalize();
    const t = (chimeZ - camera.position.z) / v.z;
    const chimeObj = objects[4];
    chimeObj.group.position.copy(camera.position).addScaledVector(v, t);
    chimeObj.group.scale.setScalar(narrow ? 1.15 : 1);

    // tell the painted sea where the counter and horizon are
    v.set(0, 0, EDGE_Z).project(camera);
    const edge = (1 - (v.y + 1) / 2) * H;
    scene3.style.setProperty('--wall-top', `${Math.round(edge)}px`);
    scene3.style.setProperty('--horizon', `${Math.round(edge - Math.max(80, H * 0.2))}px`);

    placeSpots();
  }

  function placeSpots() {
    objects.forEach((o, i) => {
      const y = o.group.position.y, r = o.group.rotation.z;
      o.group.position.y = o.hanging ? o.group.position.y : 0;
      o.group.rotation.z = 0;
      o.group.updateMatrixWorld(true);
      box3.setFromObject(o.group);
      o.group.position.y = y;
      o.group.rotation.z = r;
      box3.getCenter(centres[i] || (centres[i] = new THREE.Vector3()));
      const pts = [];
      for (const x of [box3.min.x, box3.max.x]) for (const yy of [box3.min.y, box3.max.y]) for (const z of [box3.min.z, box3.max.z]) {
        pts.push(v.set(x, yy, z).project(camera).clone());
      }
      const xs = pts.map((p) => (p.x + 1) / 2 * W);
      const ys = pts.map((p) => (1 - (p.y + 1) / 2) * H);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const el = things[i];
      el.style.setProperty('--x', `${(x0 + x1) / 2}px`);
      el.style.setProperty('--y', `${(y0 + y1) / 2}px`);
      el.style.setProperty('--w', `${Math.max(56, x1 - x0 + 12)}px`);
      el.style.setProperty('--h', `${Math.max(56, y1 - y0 + 12)}px`);
      const card = 300, margin = 16, cx = (x0 + x1) / 2;
      const nudge = Math.min(0, W - margin - (cx + card / 2)) + Math.max(0, margin - (cx - card / 2));
      el.style.setProperty('--nudge', `${Math.round(nudge)}px`);
    });
  }

  /* ---------- interaction ---------- */
  let open = -1;
  let pinned = false;
  let hint = -1;
  let hintTimer = 0;
  let resumeTimer = 0;

  function refresh() {
    things.forEach((t, k) => {
      t.classList.toggle('is-open', k === open);
      t.classList.toggle('is-hint', k === hint && open < 0);
      t.querySelector('.spot').setAttribute('aria-expanded', String(k === open));
      objects[k].target = k === open ? 1 : (k === hint && open < 0 && !still.matches ? 0.55 : 0);
    });
  }

  function setOpen(i, pin = false) {
    open = i;
    pinned = pin && i >= 0;
    if (i >= 0) stopRound();
    else { clearTimeout(resumeTimer); resumeTimer = setTimeout(startRound, 3500); }
    refresh();
  }

  function stopRound() {
    clearInterval(hintTimer);
    clearTimeout(resumeTimer);
    hintTimer = 0;
    hint = -1;
  }
  function startRound() {
    stopRound();
    const step = () => { hint = (hint + 1) % things.length; refresh(); };
    step();
    hintTimer = setInterval(step, 2600);
  }

  things.forEach((t, i) => {
    t.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !pinned) setOpen(i); });
    t.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pinned && open === i) setOpen(-1); });
    const spot = t.querySelector('.spot');
    spot.addEventListener('click', () => setOpen(open === i && pinned ? -1 : i, true));
    spot.addEventListener('focus', () => { if (open !== i) setOpen(i, true); });
  });
  document.addEventListener('pointerdown', (e) => {
    if (open >= 0 && !e.target.closest('.thing')) setOpen(-1);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open >= 0) {
      const spot = things[open].querySelector('.spot');
      setOpen(-1);
      spot.blur();
    }
  });

  /* ---------- render loop, paused while the scene is off screen ---------- */
  let visible = true;
  let last = performance.now();
  let clock = 0;

  function tick(now) {
    if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    const k = still.matches ? 1 : 1 - Math.exp(-dt * 9);

    objects.forEach((o) => {
      o.lift += (o.target - o.lift) * k;
      if (o.hanging) {
        // the chime sways a little always, and rings when lit
        const sway = still.matches ? 0 : Math.sin(clock * 1.3) * 0.05;
        const ring = still.matches ? 0 : Math.sin(clock * 7.5) * 0.16 * o.lift;
        o.group.rotation.z = sway + ring;
        return;
      }
      o.spin = o.target > 0 && !still.matches ? o.spin + dt : o.spin * (1 - k);
      o.group.position.y = o.lift * 0.24;
      o.group.rotation.y = Math.sin(o.spin * 2.4) * 0.16 * o.lift;
    });

    // glow follows the lit or open object
    const lit = open >= 0 ? open : hint;
    if (lit >= 0 && centres[lit]) {
      glowAt.copy(centres[lit]);
      if (objects[lit].hanging) glowAt.copy(objects[lit].group.position).add(v.set(0, -1.0, -0.2));
      else glowAt.z -= 0.5;
      glow.position.lerp(glowAt, glowOpacity < 0.05 ? 1 : k);
    }
    glowOpacity += ((lit >= 0 ? 0.5 : 0) - glowOpacity) * k;
    glow.material.opacity = glowOpacity;
    const gs = objects[lit]?.group.scale.x || 1;
    glow.scale.setScalar(1.7 * gs);

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  new IntersectionObserver(([entry]) => {
    const was = visible;
    visible = entry.isIntersecting;
    if (visible && !was) { last = performance.now(); requestAnimationFrame(tick); }
  }).observe(scene3);

  new ResizeObserver(layout).observe(scene3);
  layout();
  startRound();
  requestAnimationFrame(tick);
}

/* Oak-ish wood. Horizontal grain for the counter top; vertical planks
   with seams for the front. */
function woodTexture(planks) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  let seed = planks ? 23 : 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  g.fillStyle = planks ? '#8a5a3c' : '#c08a5e';
  g.fillRect(0, 0, c.width, c.height);
  if (planks) { g.translate(c.width, 0); g.rotate(Math.PI / 2); }
  const L = planks ? c.height : c.width;   // along the grain
  const A = planks ? c.width : c.height;   // across the grain

  for (let i = 0; i < 260; i++) {
    const y0 = rnd() * A, amp = 2 + rnd() * 7, f = 0.002 + rnd() * 0.006, ph = rnd() * 6;
    const dark = rnd() > 0.4;
    g.strokeStyle = dark ? `rgba(70,40,22,${0.05 + rnd() * 0.12})` : `rgba(255,225,190,${0.04 + rnd() * 0.08})`;
    g.lineWidth = 0.6 + rnd() * 2.2;
    g.beginPath();
    for (let x = 0; x <= L; x += 8) {
      const y = y0 + Math.sin(x * f + ph) * amp;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  // a few knots
  for (let i = 0; i < 4; i++) {
    const x = rnd() * L, y = rnd() * A, r = 6 + rnd() * 10;
    const grd = g.createRadialGradient(x, y, 0, x, y, r * 2.4);
    grd.addColorStop(0, 'rgba(60,32,18,.45)');
    grd.addColorStop(1, 'rgba(60,32,18,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(x, y, r * 2.6, r, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (planks) {
    g.strokeStyle = 'rgba(40,22,12,.55)';
    g.lineWidth = 3;
    for (let y = 0; y <= A; y += A / 6) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(L, y); g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(planks ? 10 : 8, planks ? 1.2 : 1);
  tex.anisotropy = 4;
  return tex;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,.9)');
  grd.addColorStop(0.3, 'rgba(255,255,255,.3)');
  grd.addColorStop(0.6, 'rgba(255,255,255,.08)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
