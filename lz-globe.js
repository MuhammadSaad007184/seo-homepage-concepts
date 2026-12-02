/* LinkZone footer globe: night-side earth, city pins and link arcs (three.js r128, global THREE).
   Adapted from the Vital Web Solution footer globe. Loaded on demand when the footer comes near. */
(() => {
  const host = document.querySelector('.lzg-globe');
  if (!host || !window.THREE || host.dataset.ready) return;
  host.dataset.ready = '1';

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ACCENT = new THREE.Color('#5B86FF');
  const ACCENT_DEEP = new THREE.Color('#2E5BFF');

  // [label, lat, lon]: the UK office and the buyer markets named on the site (US, UK, Europe)
  const CITIES = [
    ['London', 51.51, -0.13, 'left'],
    ['New York', 40.71, -74.0],
    ['San Francisco', 37.77, -122.42],
    ['Berlin', 52.52, 13.4]
  ];
  const ROUTES = [[0, 1], [0, 3], [1, 2], [3, 1], [0, 2]];

  let renderer;
  try { renderer = new THREE.WebGLRenderer({antialias: true, alpha: true}); } catch (e) { return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0, 5.2);
  const tilt = new THREE.Group(), spin = new THREE.Group();
  tilt.add(spin); scene.add(tilt);

  /* earth */
  const tex = new THREE.TextureLoader().load(host.dataset.texture || 'earth-night.webp', () => host.classList.add('is-ready'));
  tex.anisotropy = 8;
  spin.add(new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 96),
    new THREE.ShaderMaterial({
      uniforms: {map: {value: tex}, tint: {value: new THREE.Color('#1F3A8A')}},
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){ vUv = uv; vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position,1.0); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){ vec3 night = texture2D(map, vUv).rgb; float lum = dot(night, vec3(.299,.587,.114));
          vec3 base = mix(tint * .22, tint * .62, smoothstep(.02,.18,lum));
          vec3 col = base + night * vec3(1.7,1.5,1.0);
          float light = clamp(dot(vN, normalize(vec3(-.6,.45,.7))), 0.0, 1.0); col *= .32 + .9 * light;
          float rim = pow(1.0 - max(dot(vN, vView), 0.0), 3.0); col += vec3(.18,.36,1.0) * rim * .6;
          gl_FragColor = vec4(col, 1.0); }`
    })
  ));

  /* atmosphere */
  tilt.add(new THREE.Mesh(
    new THREE.SphereGeometry(1.09, 64, 64),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {color: {value: ACCENT}},
      vertexShader: `varying vec3 vN; varying vec3 vView;
        void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0);
          vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 color; varying vec3 vN; varying vec3 vView;
        void main(){ float i = pow(max(.66 - dot(vN, vView), 0.0), 2.4); gl_FragColor = vec4(color, 1.0) * i * .9; }`
    })
  ));

  const toVec = (lat, lon, r = 1) => {
    const phi = (90 - lat) * Math.PI / 180, theta = (lon + 180) * Math.PI / 180;
    return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
  };

  /* city pins (HTML) over a soft pulse */
  const markers = [];
  const pulseGeo = new THREE.RingGeometry(0.03, 0.034, 64);
  const labelLayer = document.createElement('div');
  labelLayer.className = 'lzg-labels';
  host.append(labelLayer);
  const PIN = '<svg class="lzg-pin" viewBox="0 0 24 30" aria-hidden="true"><path d="M12 29s-10-9.3-10-17a10 10 0 0 1 20 0c0 7.7-10 17-10 17z" fill="currentColor" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="12" r="3.6" fill="#fff"/></svg>';
  CITIES.forEach(([name, lat, lon, side], i) => {
    const pos = toVec(lat, lon, 1.003), g = new THREE.Group();
    g.position.copy(pos); g.lookAt(pos.clone().multiplyScalar(2));
    const pulses = [0, 1].map(() => { const m = new THREE.Mesh(pulseGeo, new THREE.MeshBasicMaterial({color: ACCENT, transparent: true, depthWrite: false})); g.add(m); return m; });
    spin.add(g);
    const label = document.createElement('div');
    label.className = 'lzg-label' + (side === 'left' ? ' is-left' : '');
    label.innerHTML = `${PIN}<span>${name}</span>`;
    labelLayer.append(label);
    markers.push({g, pulses, label, offset: i * 0.37});
  });

  /* link arcs between cities, with a yellow pulse running along each */
  const arcs = [];
  function arcPoints(a, b, n) {
    const va = toVec(a[1], a[2]).normalize(), vb = toVec(b[1], b[2]).normalize();
    const ang = va.angleTo(vb), sinA = Math.sin(ang), pts = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const v = va.clone().multiplyScalar(Math.sin((1 - t) * ang) / sinA).add(vb.clone().multiplyScalar(Math.sin(t * ang) / sinA));
      pts.push(v.normalize().multiplyScalar(1.004 + Math.min(ang, 1.1) * 0.13 * Math.sin(Math.PI * t)));
    }
    return pts;
  }
  ROUTES.forEach(([a, b], i) => {
    const pts = arcPoints(CITIES[a], CITIES[b], 160);
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    spin.add(new THREE.Line(geo, new THREE.LineBasicMaterial({color: ACCENT_DEEP, transparent: true, opacity: 0.85, depthWrite: false})));
    const trail = new THREE.Line(geo.clone(), new THREE.LineBasicMaterial({color: 0xFFD66B, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
    spin.add(trail);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 12), new THREE.MeshBasicMaterial({color: 0xFFF3C4}));
    spin.add(head);
    arcs.push({pts, trail, head, count: pts.length, speed: 0.14 + i * 0.03, offset: i * 0.33});
  });

  /* city tour, plus buttons that jump to a city */
  const D2R = Math.PI / 180;
  const buttons = Array.from(document.querySelectorAll('.lzg-city'));
  let focus = 0, focusYaw = (-90 - CITIES[0][2]) * D2R, focusTilt = CITIES[0][1] * D2R * 0.7;
  spin.rotation.y = focusYaw; tilt.rotation.x = focusTilt;
  let nextTour = 0, holdUntil = 0;
  function goTo(i, now = performance.now()) {
    focus = i;
    let yaw = (-90 - CITIES[i][2]) * D2R;
    while (yaw - spin.rotation.y > Math.PI) yaw -= Math.PI * 2;
    while (yaw - spin.rotation.y < -Math.PI) yaw += Math.PI * 2;
    focusYaw = yaw; focusTilt = CITIES[i][1] * D2R * 0.7; nextTour = now + 4200;
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  }
  buttons.forEach((b, i) => b.addEventListener('click', () => { holdUntil = performance.now() + 8000; goTo(i); }));

  /* pointer: lean toward the cursor, drag to spin */
  const lean = {x: 0, y: 0, tx: 0, ty: 0};
  let dragging = false, lastX = 0;
  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    lean.tx = ((e.clientY - r.top) / r.height - 0.5) * 0.25;
    lean.ty = ((e.clientX - r.left) / r.width - 0.5) * 0.25;
    if (dragging) { const dx = e.clientX - lastX; lastX = e.clientX; focusYaw += dx * 0.006; holdUntil = performance.now() + 6000; }
  });
  host.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; host.setPointerCapture(e.pointerId); host.classList.add('is-dragging'); });
  const endDrag = () => { dragging = false; host.classList.remove('is-dragging'); };
  host.addEventListener('pointerup', endDrag); host.addEventListener('pointercancel', endDrag);
  host.addEventListener('pointerleave', () => { lean.tx = 0; lean.ty = 0; });

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host); resize();

  let running = false, last = performance.now();
  const wp = new THREE.Vector3(), camDir = new THREE.Vector3();
  function placeLabels() {
    const w = host.clientWidth, h = host.clientHeight;
    markers.forEach((m, i) => {
      m.g.getWorldPosition(wp);
      camDir.copy(camera.position).sub(wp).normalize();
      const facing = wp.clone().normalize().dot(camDir);
      const v = wp.clone().project(camera);
      const vis = Math.max(0, Math.min(1, (facing - 0.12) * 4));
      m.label.style.transform = `translate(${((v.x + 1) / 2 * w).toFixed(1)}px, ${((1 - v.y) / 2 * h).toFixed(1)}px)`;
      m.label.style.opacity = vis.toFixed(3);
      m.label.classList.toggle('is-active', i === focus);
    });
  }
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000, still = reduce.matches;
    if (!still && !dragging && now > nextTour && now > holdUntil) { if (nextTour) goTo((focus + 1) % CITIES.length, now); else nextTour = now + 4200; }
    focusYaw += still ? 0 : 0.012 * dt;
    const k = still ? 1 : 1 - Math.pow(0.02, dt);
    spin.rotation.y += (focusYaw - spin.rotation.y) * k;
    lean.x += (lean.tx - lean.x) * 0.05; lean.y += (lean.ty - lean.y) * 0.05;
    tilt.rotation.x += (focusTilt + lean.x - tilt.rotation.x) * k; tilt.rotation.y = lean.y;
    markers.forEach((m) => m.pulses.forEach((ring, j) => {
      const p = still ? 0.4 : (t * 0.45 + m.offset + j / 2) % 1;
      ring.scale.setScalar(0.4 + p * 2.6); ring.material.opacity = (1 - p) * 0.6;
    }));
    arcs.forEach((a) => {
      const p = still ? 1 : (t * a.speed + a.offset) % 1.35, headAt = Math.min(1, p);
      const start = Math.floor(Math.max(0, headAt - 0.28) * (a.count - 1));
      const end = Math.max(start + 1, Math.floor(headAt * (a.count - 1)));
      a.trail.geometry.setDrawRange(start, end - start + 1);
      a.trail.material.opacity = p > 1 ? Math.max(0, 1 - (p - 1) * 4) : 1;
      a.head.position.copy(a.pts[Math.round(headAt * (a.count - 1))]);
      a.head.visible = p <= 1 && !still;
    });
    renderer.render(scene, camera);
    placeLabels();
  }
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
    if (!entry.isIntersecting) running = false;
  }, {rootMargin: '100px'}).observe(host);
})();
