// ============================================================
// Cañón de corchos en 3D (minijuegos.html)
// Dibuja en su propio lienzo el patio, el cañón y las fichas; el juego lo
// copia a su pantalla y le pone encima los textos. No decide nada: lee el
// estado que publica minijuegos-extra.js.
// ============================================================
(function () {
  'use strict';

  var FICHAS = ['huaco-erotico', 'cabeza-clava', 'mototaxi', 'combi', 'llama', 'carretilla', 'rata-con-terno', 'cuy-con-chullo'];
  var THREE = null, S = null, loading = false, broken = false;

  function build() {
    var K = window.TinkiFichas3D, small = Math.min(innerWidth, innerHeight) < 600;
    var s = { seats: {}, bits: [], last: 0, seq: -1, size: small ? [640, 360] : [1280, 720] };
    s.canvas = document.createElement('canvas');
    s.renderer = new THREE.WebGLRenderer({ canvas: s.canvas, antialias: true, preserveDrawingBuffer: true });
    s.renderer.setSize(s.size[0], s.size[1], false);
    s.renderer.shadowMap.enabled = !small;
    s.canvas.addEventListener('webglcontextlost', function () { broken = true; });
    var sc = s.scene = new THREE.Scene();
    sc.background = new THREE.Color('#2a1650');
    sc.fog = new THREE.Fog('#2a1650', 22, 48);
    sc.add(new THREE.HemisphereLight('#d8ccff', '#6b4a5a', 1.7));
    var sun = new THREE.DirectionalLight('#ffd9a0', 2.5), c = sun.shadow.camera;
    sun.position.set(-6, 14, 10); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.05;
    c.left = c.bottom = -13; c.right = c.top = 13;
    sc.add(sun);
    s.cam = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 80);
    s.cam.position.set(0, 8.6, 14.2); s.cam.lookAt(0, 1, -0.6);
    s.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    var b = K.decor(THREE), i;
    b.cyl('#4b2f86', 26, 26, 0.4, 0, -0.42, 0, null, 48);
    b.cyl('#6a47b0', 9.6, 9.8, 0.3, 0, -0.16, 0, null, 48);
    b.cyl('#7d58c9', 5, 5, 0.06, 0, 0.02, 1, null, 40);
    for (i = 0; i < 9; i++) { // casitas y banderines de la fiesta
      var a = -1.25 + i * 0.3125, x = Math.sin(a) * 17, z = -Math.cos(a) * 17 + 3;
      b.box(['#d99a5b', '#5b8cff', '#ff7a8f', '#38b877'][i % 4], 4, 4 + (i * 7) % 3, 3, x, 2, z, [0, -a, 0]);
      b.box('#ffe08a', 0.8, 0.9, 0.1, x * 0.91, 2.6, z * 0.91 + 0.3, [0, -a, 0]);
    }
    for (i = 0; i < 40; i++) { var t = i / 39 * 2 - 1; b.cone(['#f4b93f', '#ff4d6d', '#38d996', '#5b8cff', '#f6f0e4'][i % 5], 0.24, 0.5, t * 12, 6.6 - (1 - t * t) * 1.3, -6.5, [Math.PI, 0, 0], 4); }
    s.land = add(s, b.geometry());
    // cañón: apunta hacia +Z y gira completo
    s.gun = new THREE.Group(); s.gun.position.set(0, 0, 2.6);
    b = K.decor(THREE);
    [-1, 1].forEach(function (q) { b.cyl('#6b3f22', 0.72, 0.72, 0.22, q * 0.78, 0.74, 0, [0, 0, Math.PI / 2], 18); b.cyl('#f4b93f', 0.2, 0.2, 0.3, q * 0.8, 0.74, 0, [0, 0, Math.PI / 2], 12); });
    b.box('#8a5a34', 1.2, 0.3, 2, 0, 0.7, -0.5);
    var base = add(s, b.geometry()); s.gun.add(base);
    b = K.decor(THREE);
    b.cyl('#f4b93f', 0.56, 0.7, 2.4, 0, 0, 0.5, [Math.PI / 2, 0, 0], 20); b.cyl('#ffd97a', 0.68, 0.68, 0.24, 0, 0, 1.66, [Math.PI / 2, 0, 0], 20); b.ball('#d9992a', 0.7, 0, 0, -0.7); b.cyl('#241a3d', 0.42, 0.42, 0.06, 0, 0, 1.78, [Math.PI / 2, 0, 0], 18);
    b.cyl('#ff4d6d', 0.72, 0.74, 0.18, 0, 0, -0.1, [Math.PI / 2, 0, 0], 20);
    s.barrel = add(s, b.geometry()); s.barrel.position.y = 1.4; s.barrel.rotation.x = -0.16; s.gun.add(s.barrel);
    sc.add(s.gun);
    b = K.decor(THREE); b.cyl('#c98b57', 0.34, 0.28, 0.7, 0, 0, 0, [Math.PI / 2, 0, 0], 14); b.cyl('#ff4d6d', 0.35, 0.35, 0.12, 0, 0, 0, [Math.PI / 2, 0, 0], 14);
    s.cork = add(s, b.geometry()); s.cork.visible = false;
    s.ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.08, 8, 32), new THREE.MeshBasicMaterial({ color: '#ffd34d' })); s.ring.rotation.x = -Math.PI / 2; sc.add(s.ring);
    s.flash = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10), new THREE.MeshBasicMaterial({ color: '#fff0c0', transparent: true })); s.flash.visible = false; sc.add(s.flash);
    s.paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.15), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 160); s.paper.frustumCulled = false; s.paper.count = 0; sc.add(s.paper);
    return s;
  }
  function add(s, g) { var m = new THREE.Mesh(g, s.mat); m.castShadow = m.receiveShadow = true; s.scene.add(m); return m; }

  function seat(id, color) {
    var g = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.14, 24), new THREE.MeshLambertMaterial({ color: color }));
    b.position.y = 0.07; g.add(b);
    var f = new THREE.Mesh(window.TinkiFichas3D.ficha(THREE, FICHAS[id % 8]), S.mat); f.position.y = 0.14; f.castShadow = true;
    g.add(f); g.body = f; g.fall = 0; g.shake = 0;
    S.scene.add(g);
    return g;
  }
  function burst(p, n, spread) {
    for (var i = 0; i < n && S.bits.length < 160; i++) { var a = Math.random() * 7, v = Math.random() * spread; S.bits.push({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * v, vy: 3 + Math.random() * 4, vz: Math.sin(a) * v, r: Math.random() * 7, life: 2, c: ['#ffd34d', '#ff4d6d', '#38d996', '#5b8cff', '#fff6e2'][i % 5] }); }
  }

  // Dibuja un cuadro. Devuelve el lienzo y dónde quedó cada jugador (en 1280 x 720)
  function frame(s, players, colors) {
    if (broken) return null;
    if (!S) { load(); return null; }
    var now = performance.now(), dt = Math.min(0.08, (now - S.last) / 1000); S.last = now;
    var ids = Object.keys(players), n = ids.length, seen = {}, out = {}, v = new THREE.Vector3();
    ids.forEach(function (id, i) {
      var g = S.seats[id] || (S.seats[id] = seat(+id, colors[id])), a = n < 2 ? 0 : (i / (n - 1) - 0.5) * Math.min(2.5, 0.55 * n);
      seen[id] = 1;
      g.position.set(Math.sin(a) * 7.2, 0, 2.2 - Math.cos(a) * 5.4);
      var dead = !(s.l[id] > 0);
      g.fall += ((dead ? 1 : 0) - g.fall) * Math.min(1, dt * 6);
      g.shake = Math.max(0, g.shake - dt);
      g.scale.setScalar(1.5);
      g.body.rotation.set(-g.fall * 1.45, Math.atan2(0 - g.position.x, 9 - g.position.z) * 0.8, Math.sin(now / 28) * g.shake * 0.5);
      if (String(s.t) === id && s.ph === 'turn') g.position.y = Math.abs(Math.sin(now / 240)) * 0.16;
      v.copy(g.position); v.y += 3.5; v.project(S.cam);
      out[id] = { x: (v.x + 1) * 640, y: (1 - v.y) * 360 };
    });
    Object.keys(S.seats).forEach(function (id) { if (!seen[id]) { S.scene.remove(S.seats[id]); delete S.seats[id]; } });
    var cur = S.seats[s.t];
    S.ring.visible = !!cur && s.l[s.t] > 0; if (cur) { S.ring.position.set(cur.position.x, 0.08, cur.position.z); S.ring.scale.setScalar(1.3 + Math.sin(now / 200) * 0.05); }
    var target = s.e && S.seats[s.e.to];
    if (target) {
      var yaw = Math.atan2(target.position.x - S.gun.position.x, target.position.z - S.gun.position.z);
      var d = ((yaw - S.gun.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      S.gun.rotation.y += d * Math.min(1, dt * 7);
    } else if (s.ph !== 'aim') S.gun.rotation.y += Math.sin(now / 900) * dt * 0.25;
    S.gun.position.y = s.ph === 'aim' ? Math.sin(now / 24) * 0.03 : 0;
    // el tiro: sale apenas se resuelve
    if (s.ph === 'show' && s.e && target && S.seq !== s.q) {
      S.seq = s.q; S.shot = { at: now, from: S.barrel.localToWorld(new THREE.Vector3(0, 0, 1.9)), to: target.position.clone().add(new THREE.Vector3(0, 1.2, 0)), real: s.e.r, seat: target };
      if (!s.e.r) burst(S.shot.from, 70, 4);
    }
    var sh = S.shot;
    S.flash.visible = false; S.cork.visible = false;
    if (sh) {
      var k = (now - sh.at) / 260;
      if (k < 0.7) { S.flash.visible = true; S.flash.position.copy(sh.from); S.flash.scale.setScalar(0.5 + k); S.flash.material.opacity = 1 - k / 0.7; }
      S.barrel.position.z = k < 2 ? -0.5 * Math.max(0, 1 - k / 2) : 0;
      if (sh.real && k < 1) { S.cork.visible = true; S.cork.position.lerpVectors(sh.from, sh.to, k); S.cork.lookAt(sh.to); }
      if (k >= 1 && !sh.hit) { sh.hit = true; if (sh.real) { sh.seat.shake = 0.8; burst(sh.to, 14, 2); } else burst(sh.to, 40, 3); }
      if (k > 3) S.shot = null;
    }
    var m = new THREE.Matrix4(), e = new THREE.Euler(), col = new THREE.Color();
    S.bits = S.bits.filter(function (b) { return (b.life -= dt) > 0; });
    S.bits.forEach(function (b, i) { b.vy = Math.max(-2.2, b.vy - 9 * dt); b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += dt * 6; m.makeRotationFromEuler(e.set(b.r, b.r * 0.7, 0)).setPosition(b.x, b.y, b.z); S.paper.setMatrixAt(i, m); S.paper.setColorAt(i, col.set(b.c)); });
    S.paper.count = S.bits.length; S.paper.instanceMatrix.needsUpdate = true; if (S.paper.instanceColor) S.paper.instanceColor.needsUpdate = true;
    S.renderer.render(S.scene, S.cam);
    return { canvas: S.canvas, seats: out };
  }

  function load() {
    if (loading || broken) return;
    loading = true;
    import('/vendor/three.module.min.js').then(function (t) { THREE = t; S = build(); }).catch(function (e) { console.warn('[Corcho 3D]', e); broken = true; });
  }

  window.TinkiCorcho = { frame: frame, load: load };
})();
