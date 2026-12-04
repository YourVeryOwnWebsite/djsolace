/**
 * DJ Solace — Interactive Nebula + Entrance Animations
 * three.js particle nebula rendered on a fixed canvas behind the UI.
 * Degrades gracefully if three.js CDN fails.
 *
 * Respects prefers-reduced-motion: if reduced, nebula is skipped entirely.
 */

(function () {
  'use strict';

  /* ── REDUCED MOTION GUARD ─────────────────────────────────── */
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReduced) {
    // Hide canvas — CSS already handles static state
    const c = document.getElementById('nebula-canvas');
    if (c) c.style.display = 'none';
    return;
  }

  /* ── THREE.JS AVAILABILITY GUARD ─────────────────────────── */
  if (typeof THREE === 'undefined') {
    console.warn('DJ Solace: three.js not loaded — nebula disabled.');
    return;
  }

  /* ── SETUP ────────────────────────────────────────────────── */
  const canvas  = document.getElementById('nebula-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x0f0a1e, 1);

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500);
  camera.position.z = 50;

  /* ── NEBULA PARTICLE SYSTEM ───────────────────────────────── */
  const PARTICLE_COUNT = 3200;
  const positions  = new Float32Array(PARTICLE_COUNT * 3);
  const colors     = new Float32Array(PARTICLE_COUNT * 3);
  const sizes      = new Float32Array(PARTICLE_COUNT);
  const phases     = new Float32Array(PARTICLE_COUNT);
  const radii      = new Float32Array(PARTICLE_COUNT);
  const angles     = new Float32Array(PARTICLE_COUNT);
  const heights    = new Float32Array(PARTICLE_COUNT);

  // Palette colours for nebula — from design tokens
  const palette = [
    new THREE.Color('#e879f9'), // magenta
    new THREE.Color('#22d3ee'), // cyan
    new THREE.Color('#fde047'), // yellow
    new THREE.Color('#b345e8'), // mid purple
    new THREE.Color('#7c3aed'), // violet
  ];

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    // Swirling arm distribution: mix of spiral arms + diffuse halo
    const arm     = Math.floor(Math.random() * 3);
    const armAngle = (arm / 3) * Math.PI * 2;
    const r       = 5 + Math.pow(Math.random(), 0.6) * 45;
    const theta   = armAngle + (r * 0.12) + (Math.random() - 0.5) * 1.2;
    const spread  = 1.2 + Math.random() * 2.8;

    radii[i]  = r;
    angles[i] = theta;
    heights[i] = (Math.random() - 0.5) * spread;
    phases[i]  = Math.random() * Math.PI * 2;

    positions[i * 3]     = Math.cos(theta) * r;
    positions[i * 3 + 1] = heights[i];
    positions[i * 3 + 2] = Math.sin(theta) * r;

    // Colour: bias by radius (core = magenta/purple, rim = cyan/yellow)
    const t = Math.random();
    const paletteIndex = Math.floor(t * palette.length);
    const col = palette[paletteIndex % palette.length];
    // Add slight per-particle brightness variation
    const bright = 0.6 + Math.random() * 0.4;
    colors[i * 3]     = col.r * bright;
    colors[i * 3 + 1] = col.g * bright;
    colors[i * 3 + 2] = col.b * bright;

    // Mixed sizes — most tiny, some larger glowing cores
    sizes[i] = Math.random() < 0.05
      ? 2.5 + Math.random() * 3
      : 0.6 + Math.random() * 1.4;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color',    new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('size',     new THREE.BufferAttribute(sizes, 1));

  /* Circular soft sprite using canvas texture */
  function makeSpriteTex() {
    const size = 64;
    const cv   = document.createElement('canvas');
    cv.width   = size;
    cv.height  = size;
    const ctx  = cv.getContext('2d');
    const grad = ctx.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
    grad.addColorStop(0,   'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1,   'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(cv);
  }

  const spriteTex = makeSpriteTex();

  const material = new THREE.PointsMaterial({
    size: 1.8,
    sizeAttenuation: true,
    vertexColors: true,
    map: spriteTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const particles = new THREE.Points(geometry, material);
  scene.add(particles);

  /* ── SOFT GLOW CORE ───────────────────────────────────────── */
  // Large diffuse ambient sphere at centre for nebula core glow
  const coreGeo = new THREE.SphereGeometry(8, 16, 16);
  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#6b1fa6'),
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  scene.add(coreMesh);

  /* ── MOUSE PARALLAX ───────────────────────────────────────── */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('mousemove', function (e) {
    mouse.tx = (e.clientX / window.innerWidth  - 0.5) * 2;
    mouse.ty = (e.clientY / window.innerHeight - 0.5) * -2;
  }, { passive: true });

  /* ── RESIZE HANDLER ───────────────────────────────────────── */
  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  window.addEventListener('resize', handleResize, { passive: true });

  /* ── ANIMATION LOOP ───────────────────────────────────────── */
  let lastTime = 0;

  function animate(now) {
    requestAnimationFrame(animate);

    const t = now * 0.001; // seconds

    // Slow galaxy rotation
    particles.rotation.y = t * 0.025;
    particles.rotation.z = t * 0.008;

    // Gentle sinusoidal tilt for "alive" feel
    particles.rotation.x = Math.sin(t * 0.07) * 0.15;

    // Subtle position breathing — update a subset of particles per frame
    // for a swirling nebula drift
    const posAttr = geometry.attributes.position;
    const BATCH   = 80; // update 80 particles per frame for perf
    const offset  = Math.floor((t * 120) % PARTICLE_COUNT);

    for (let n = 0; n < BATCH; n++) {
      const i = (offset + n) % PARTICLE_COUNT;
      const phase = phases[i];
      const r     = radii[i];
      const a     = angles[i] + t * 0.018 + phase * 0.001;
      const drift = Math.sin(t * 0.3 + phase) * 0.4;

      posAttr.array[i * 3]     = Math.cos(a) * (r + drift);
      posAttr.array[i * 3 + 2] = Math.sin(a) * (r + drift);
      posAttr.array[i * 3 + 1] = heights[i] + Math.sin(t * 0.5 + phase) * 0.3;
    }
    posAttr.needsUpdate = true;

    // Smooth mouse parallax
    mouse.x += (mouse.tx - mouse.x) * 0.03;
    mouse.y += (mouse.ty - mouse.y) * 0.03;

    camera.position.x = mouse.x * 4;
    camera.position.y = mouse.y * 2;
    camera.lookAt(scene.position);

    // Gentle core pulse
    const pulse = 0.06 + Math.abs(Math.sin(t * 0.4)) * 0.04;
    coreMat.opacity = pulse;

    renderer.render(scene, camera);
    lastTime = now;
  }

  requestAnimationFrame(animate);

})();