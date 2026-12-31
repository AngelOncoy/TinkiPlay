// ============================================================
// Tinki Party en 3D · escena
//
// Dibuja la misma partida que tablero.js: recibe el estado público y
// anima lo que cambió (saltos, dado, vaso, soles). No decide nada.
//
// - Cada tablero tiene su tema (THEMES): suelo, luz y paisaje. La Ruta
//   Tinki es una isla con costa, sierra y selva. La ruta sale de tablero-data.js
//   y las casillas usan el mismo dibujo que el tablero 2D.
// - En pantallas echadas el tablero se gira para llenar el ancho.
// - Si no hay WebGL o el equipo no da la talla, tablero.js usa el 2D.
// ============================================================
(function () {
  'use strict';

  var BOARDS = window.TINKI_BOARDS, BOARD = BOARDS.peru;
  var KIT = window.TinkiFichas3D;
  var W = 18.4, L = 22.2;          // tamaño del tablero en el mundo
  // Silueta de la isla; wave: costa irregular
  var ISLES = { peru: { cx: -2.4, hx: 13.6, hz: 13.6, r: 5, wave: 0 }, gira: { cx: 0.7, hx: 11, hz: 12.5, r: 5.5, wave: 0.55 } };
  function isle() { return ISLES[BOARD.id] || ISLES.peru; }
  var TILE_TOP = 0.26;             // alto de la casilla sobre el suelo
  var CALM = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Qué tan cerca va la cámara según el momento (1 = todo el tablero)
  var ZOOM = { roll: 0.74, rolling: 0.5, moving: 0.54, landed: 0.5, choose: 0.78, buy: 0.5, shop: 0.5, mission: 0.5, spinning: 0.5, claim: 0.6, 'duel-pick': 0.6, target: 0.8, over: 0.62 };

  var THREE = null, loading = null, broken = false;
  var S = null; // la escena, una sola vez

  /* ==========================================================================
     TERRENO
     ========================================================================== */
  function smooth(a, b, v) { var t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function at(p) { return { x: (p.x - 50) / 100 * W, z: (p.y - 50) / 100 * L }; }
  /* --- Relieve por casilla (tableros con h) ---
     Se recorre el camino y se anota su altura cada tanto: plano en la
     casilla y en rampa entre una y otra. Lejos del camino, el suelo
     mezcla las alturas cercanas. */
  var path = null; // [{ x, z, h }]
  function survey() {
    path = null;
    if (BOARD.loop[0].h === undefined) return;
    path = [];
    trace(BOARD.loop, true);
    BOARD.shortcuts.forEach(function (sc) { trace([BOARD.loop[sc.from]].concat(sc.cells, [BOARD.loop[sc.to]]), false); });
  }
  function trace(cells, closed) {
    var curve = curveOf(cells.map(at), closed), n = cells.length - (closed ? 0 : 1);
    for (var i = 0; i < n; i++) for (var k = 0; k < 14; k++) {
      var p = curve.getPoint((i + k / 14) / n);
      path.push({ x: p.x, z: p.z, h: mix(cells[i].h, cells[(i + 1) % cells.length].h, smooth(0.3, 0.7, k / 14)) });
    }
  }
  function relief(x, z, rim) {
    var best = Infinity, h = 0, sum = 0, all = 0;
    path.forEach(function (q) {
      var d = (q.x - x) * (q.x - x) + (q.z - z) * (q.z - z), w = 1 / Math.pow(d + 0.3, 2);
      if (d < best) { best = d; h = q.h; }
      sum += w; all += w * q.h;
    });
    return mix(h - (rim || 0), all / sum, smooth(1.05, 2.1, Math.sqrt(best)));
  }
  // El suelo va un poco más abajo que el camino para no asomar en las curvas
  function ground(x, z) { return path ? relief(x, z, 0.12) : level(x, z); }

  // Costa abajo, sierra al medio, selva arriba
  function level(x, z) {
    if (path) return relief(x, z);
    if (BOARD.id === 'lima') return 0.62; // la ciudad es plana
    var u = z / L * 100 + 50;
    return 0.42 + 1.3 * (1 - smooth(56, 80, u)) - 0.75 * (1 - smooth(20, 44, u));
  }
  function edge(x, z) { // distancia al borde de la isla: negativa adentro
    var s = isle(), dx = Math.abs(x - s.cx) - s.hx + s.r, dz = Math.abs(z) - s.hz + s.r;
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - s.r + s.wave * noise(x * 0.5, z * 0.5);
  }
  function noise(x, z) { return Math.sin(x * 1.7 + z * 0.6) * 0.5 + Math.sin(z * 1.9 - x * 0.8) * 0.5; }

  function terrain() {
    var nx = path ? 100 : 64, nz = path ? 98 : 60, x0 = -17.5, x1 = 13, z0 = -15, z1 = 15;
    var g = new THREE.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = mix(x0, x1, p.getX(i) + 0.5), z = mix(z0, z1, 0.5 - p.getY(i));
      var inside = smooth(0.4, -1.5, edge(x, z)), far = smooth(W / 2 + 1, W / 2 + 2.4, Math.abs(x));
      p.setXYZ(i, x, mix(-1.4, ground(x, z) + noise(x, z) * (0.05 + 0.2 * far), inside), z);
    }
    g = g.toNonIndexed();
    p = g.attributes.position;
    var theme = THEMES[BOARD.id], tones = theme.ground || { arena: ['#f0d49a', '#e8c884'], sierra: ['#a9b25f', '#98a552'], selva: ['#46a866', '#3b985a'] };
    var col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (var t = 0; t < p.count; t += 3) {
      var mx = (p.getX(t) + p.getX(t + 1) + p.getX(t + 2)) / 3, mz = (p.getZ(t) + p.getZ(t + 1) + p.getZ(t + 2)) / 3;
      var u = mz / L * 100 + 50 + noise(mx, mz) * 4;
      var zone = edge(mx, mz) > -1.15 || u > 71 ? tones.arena : u > 33 ? tones.sierra : tones.selva;
      if (theme.paint) zone = theme.paint(mx, mz, edge(mx, mz), (p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3);
      c.set(zone[(t / 3) % 2]);
      for (var k = 0; k < 3; k++) { col[(t + k) * 3] = c.r; col[(t + k) * 3 + 1] = c.g; col[(t + k) * 3 + 2] = c.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }

  // Cinta que sigue una línea de puntos, pegada al suelo
  function curveOf(points, closed) {
    return new THREE.CatmullRomCurve3(points.map(function (q) { return new THREE.Vector3(q.x, 0, q.z); }), closed, 'centripetal');
  }
  function ribbon(points, closed, width, lift) {
    var curve = curveOf(points, closed);
    var n = points.length * (path ? 16 : 7), pos = [], idx = [];
    for (var i = 0; i <= n; i++) {
      var a = curve.getPoint(i / n), t = curve.getTangent(i / n);
      [-1, 1].forEach(function (s) { pos.push(a.x - t.z * s * width / 2, level(a.x, a.z) + lift, a.z + t.x * s * width / 2); });
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  // Los costados del camino, para que las rampas se vean macizas
  function banks(points, closed, width, lift) {
    var top = ribbon(points, closed, width, lift).attributes.position, pos = [], idx = [];
    for (var i = 0; i < top.count; i++) { pos.push(top.getX(i), top.getY(i), top.getZ(i), top.getX(i), top.getY(i) - 0.5, top.getZ(i)); }
    for (i = 0; i < top.count - 2; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 4, i * 2 + 1, i * 2 + 5, i * 2 + 4);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* ==========================================================================
     CASILLAS
     ========================================================================== */
  function eachTile(fn) {
    BOARD.loop.forEach(function (c, i) { fn('L' + i, c, i ? 0.84 : 0.95, i ? 34.5 : 41); }); // la salida es más grande
    BOARD.shortcuts.forEach(function (s, k) { s.cells.forEach(function (c, i) { fn('S' + k + '-' + i, c, 0.74, 28.5); }); });
  }
  // Caras de arriba: recortes redondos del dibujo 2D, siempre derechos hacia la cámara
  function tileTops(yaw) {
    var pos = [], uv = [], N = 28;
    eachTile(function (id, c, r, px) {
      var p = at(c), y = level(p.x, p.z) + TILE_TOP + 0.005;
      function put(a, k) {
        var ex = Math.cos(a) * k, ez = Math.sin(a) * k;
        pos.push(p.x + (ex * Math.cos(yaw) - ez * Math.sin(yaw)) * r, y, p.z + (ex * Math.sin(yaw) + ez * Math.cos(yaw)) * r);
        uv.push(c.x / 100 + ex * px / 920, 1 - (c.y / 100 + ez * px / 1110));
      }
      for (var i = 0; i < N; i++) { put(0, 0); put((i + 1) / N * Math.PI * 2, 1); put(i / N * Math.PI * 2, 1); }
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }

  // Luz, camino y mar de cada tablero
  var THEMES = {
    peru: { fog: '#4a2b78', sky: ['#cdbbff', '#7a5a4a', 1.5], sun: ['#ffe3b3', 2.6], sea: '#2f6fd0', foam: 0.55, road: ['#fff0cf', '#4b3580'], cut: ['#f4b93f', '#6b4a2a'] },
    lima: { fog: '#1a1f4d', sky: ['#a9b4ff', '#5a4a8a', 1.35], sun: ['#c7d2ff', 1.5], sea: '#173a78', foam: 0.3, road: ['#ffd27a', '#2f2f55'], cut: ['#ff9f43', '#2a2a4c'],
      ground: { arena: ['#8d84b5', '#847bab'], sierra: ['#5f588f', '#585187'], selva: ['#5f588f', '#585187'] } },
    gira: { fog: '#3d4f9a', sky: ['#d6e4ff', '#8a6a4a', 1.55], sun: ['#ffe9c2', 2.7], sea: '#1f86bd', foam: 0.6, road: ['#fff0cf', '#4b3580'], cut: ['#f4b93f', '#6b4a2a'], paint: region }
  };
  // Color del suelo de la Gira: manda la zona más cercana y, arriba, la nieve
  var REGIONS = [[13, 50, 'arena'], [5, 66, 'arena'], [12, 30, 'arena'], [18, 6, 'arena'], [34, 5, 'arena'], [28, 82, 'desierto'], [30, 97, 'desierto'], [77, 84, 'tierra'], [62, 82, 'tierra'], [92, 78, 'tierra'],
    [40, 62, 'sierra'], [50, 48, 'sierra'], [62, 62, 'sierra'], [28, 30, 'puna'], [42, 32, 'puna'], [82, 46, 'selva'], [66, 30, 'selva'], [82, 14, 'selva'], [58, 6, 'selva'], [100, 30, 'selva']];
  var SOILS = { arena: ['#f0d49a', '#e8c884'], desierto: ['#e3ab6b', '#d99d5c'], tierra: ['#c98f5a', '#bd824e'], sierra: ['#a9b25f', '#98a552'], puna: ['#8d9c78', '#7f8f6c'], selva: ['#46a866', '#3b985a'], nieve: ['#ffffff', '#e8f1ff'] };
  function region(x, z, rim, y) {
    if (rim > -0.9) return SOILS.arena;
    var u = x / W * 100 + 50 + noise(x, z) * 3, v = z / L * 100 + 50 + noise(z, x) * 3, best = Infinity, kind;
    REGIONS.forEach(function (q) { var d = Math.hypot(q[0] - u, (q[1] - v) * 1.2); if (d < best) { best = d; kind = q[2]; } });
    return SOILS[kind === 'puna' && y > 2.7 ? 'nieve' : kind];
  }
  // Gira por el Perú: un lugar conocido en cada zona, bajo si detrás pasa el camino
  function tour() {
    var b = KIT.decor(THREE), i, k;
    function P(px, py) { var p = at({ x: px, y: py }); p.y = level(p.x, p.z); return p; }
    function put(kind, px, py, a, c) { var p = P(px, py); b[kind](p.x, p.y, p.z, a, c); }
    eachTile(function (id, c, r) { var p = at(c); b.cyl('#fff6e2', r + 0.08, r + 0.16, TILE_TOP + 0.5, p.x, level(p.x, p.z) + TILE_TOP / 2 - 0.25, p.z, null, 24); });
    // Lima: la catedral y casonas de balcón
    var m = P(27, 52);
    b.box('#f2dfb8', 1.5, 0.75, 0.9, m.x, m.y + 0.37, m.z);
    [-1, 1].forEach(function (s) { b.box('#f2dfb8', 0.42, 1.25, 0.42, m.x + s * 0.78, m.y + 0.62, m.z + 0.2); b.cone('#c98b57', 0.32, 0.4, m.x + s * 0.78, m.y + 1.45, m.z + 0.2, [0, Math.PI / 4, 0], 4); });
    b.box('#6b3f22', 0.28, 0.42, 0.04, m.x, m.y + 0.21, m.z + 0.46); b.box('#6b3f22', 0.04, 0.42, 0.28, m.x + 1, m.y + 0.21, m.z + 0.2);
    [[22, 58, '#5f86d8'], [27, 62, '#d9704f'], [34, 50, '#e0b040']].forEach(function (q) { var p = P(q[0], q[1]); b.box(q[2], 0.95, 0.7, 0.75, p.x, p.y + 0.35, p.z); b.box('#f6f0e4', 1.05, 0.1, 0.85, p.x, p.y + 0.74, p.z); b.box('#6b3f22', 0.4, 0.26, 0.2, p.x, p.y + 0.45, p.z + 0.44); b.box('#6b3f22', 0.2, 0.26, 0.4, p.x + 0.54, p.y + 0.45, p.z); });
    put('sombrilla', 1, 47, 0.8, 1); put('sombrilla', 0, 58, 0.8, 2); put('palmera', 3, 39, 0.9, 2);
    // Nazca: el colibrí dibujado en el desierto, dunas y la Huacachina
    var bird = [[0, 0], [-0.9, 0.25], [-1.25, 0.05], [-0.85, -0.1], [0, 0], [0.35, -0.95], [0.5, -0.95], [0.42, -0.1], [0.75, -1], [0.9, -0.95], [0.75, -0.02], [1.35, 0.02], [0.75, 0.18], [0.95, 0.95], [0.78, 0.98], [0.45, 0.22], [0.45, 0.98], [0.28, 0.98], [0.15, 0.2], [0, 0]];
    var n = at({ x: 32, y: 83.5 });
    for (i = 1; i < bird.length; i++) for (k = 0; k < 4; k++) {
      var one = [0, 1].map(function (e) { var t = (k + e) / 4; return { x: n.x + mix(bird[i - 1][0], bird[i][0], t) * 1.15, z: n.z + mix(bird[i - 1][1], bird[i][1], t) * 1.15 }; });
      var dx = one[1].x - one[0].x, dz = one[1].z - one[0].z, cx = (one[0].x + one[1].x) / 2, cz = (one[0].z + one[1].z) / 2;
      b.box('#fff6dd', Math.hypot(dx, dz) + 0.04, 0.05, 0.075, cx, level(cx, cz) + 0.05, cz, [0, -Math.atan2(dz, dx), 0]);
    }
    [[8, 80, 1.1], [6, 92, 1.4], [47, 97, 1]].forEach(function (q) { var p = P(q[0], q[1]); b.ball('#ecb878', q[2], p.x, p.y - q[2] * 0.15, p.z, [1.5, 0.45, 0.9]); });
    put('cactus', 41, 80, 0.75, 0); put('cactus', 9, 87, 0.8, 0); put('cactus', 55, 93, 0.8, 0);
    // Cusco: andenes con casitas de piedra
    var c = P(77, 84);
    [['#5d8f4c', 3.1, 1.9, 0.28], ['#74a85c', 2.4, 1.45, 0.56], ['#8cc06c', 1.7, 1, 0.84]].forEach(function (q, j) { b.box('#b9ad98', q[1], q[3], q[2], c.x, c.y + q[3] / 2 - 0.04, c.z - j * 0.1); b.box(q[0], q[1] - 0.12, 0.06, q[2] - 0.12, c.x, c.y + q[3] - 0.02, c.z - j * 0.1); });
    [[-0.45, -0.2], [0.35, -0.3], [-0.05, 0.12]].forEach(function (q) { b.box('#d8cdb8', 0.5, 0.36, 0.34, c.x + q[0], c.y + 1, c.z + q[1]); [-1, 1].forEach(function (s) { b.box('#c9a45c', 0.56, 0.05, 0.27, c.x + q[0], c.y + 1.26, c.z + q[1] + s * 0.1, [s * 0.75, 0, 0]); }); });
    put('casa', 59, 85, 0.75, 0.5); put('casa', 98, 78, 0.8, -0.6); put('casa', 85, 77, 0.6, 0.2);
    // Sierra central
    put('casa', 45, 51, 0.8, 0.5); put('casa', 53, 47.5, 0.7, -0.5); put('cactus', 39, 56, 0.8, 0); put('arbol', 37, 48, 0.75, 3); put('arbol', 61, 49, 0.8, 5); put('casa', 43, 69, 0.7, 0.2);
    // Selva: monte, maloca y bote en el río
    [[73, 39, 0.8, 1], [71, 45, 0.9, 2], [66, 50, 0.8, 5], [97, 57, 0.8, 6], [92, 60, 0.9, 7], [90, 8, 1.15, 9], [97, 14, 1.2, 1], [88, 1, 1.1, 3], [67, 28.5, 0.75, 6], [83, 60, 0.85, 2], [96, 2, 1, 5]].forEach(function (q) { put('arbol', q[0], q[1], q[2], q[3]); });
    var h = P(91, 17); b.cyl('#a9743f', 0.5, 0.5, 0.45, h.x, h.y + 0.22, h.z, null, 8); b.cone('#d9b25c', 0.85, 0.75, h.x, h.y + 0.8, h.z, null, 8);
    var w = P(80, 24); b.caballito(w.x, w.y + 0.02, w.z, 0.7, 1.4);
    // Trujillo: la huaca de adobe y los caballitos de totora
    var t = P(23.5, 13);
    [['#b9854a', 2.5, 1.15], ['#cf9b5c', 1.9, 0.85], ['#e0b070', 1.3, 0.55]].forEach(function (q, j) { b.box(q[0], q[1], 0.3, q[2], t.x, t.y + 0.15 + j * 0.3, t.z); });
    b.box('#ff8f5a', 0.9, 0.08, 0.05, t.x, t.y + 0.75, t.z + 0.29);
    [[-7, 10, 0.4], [-9, 20, 0.9], [-6, 33, 0.2], [109, 84, 1.3]].forEach(function (q) { var p = at({ x: q[0], y: q[1] }); b.caballito(p.x, 0, p.z, 1, q[2]); });
    put('palmera', 10, 0, 0.9, 1); put('palmera', 2, 18, 0.9, 4);
    // Huascarán
    put('nevado', 28, 31.5, 0.72, 0.5); put('nevado', 19.5, 32, 0.55, 1.6); put('casa', 52, 38, 0.65, 0.4);
    // Una bodega junto a cada casilla de tienda
    [[39.5, 74.5], [82, 39], [27.5, -1]].forEach(function (q) { put('bodega', q[0], q[1], Math.PI / 2); });
    return b.geometry();
  }
  function river() {
    return ribbon([[108, 20], [97, 23], [88, 21.5], [80, 24], [73, 26.5]].map(function (q) { return at({ x: q[0], y: q[1] }); }), false, 1.5, 0.05);
  }
  var SIGNS = { gira: [['Lima', 27, 52, 1.9], ['Nazca', 32, 77, 0.9], ['Cusco', 77, 82, 1.9], ['Selva', 74, 44, 1.6], ['Trujillo', 24, 12, 1.5], ['Huascarán', 26, 32, 2.3]] };
  // Lima de noche: casonas y parque al medio; edificios altos por fuera, donde no tapan casillas
  function city() {
    var b = KIT.decor(THREE), g = KIT.decor(THREE), y = level(0, 0), i; // g: lo que brilla (ventanas, faroles)
    var walls = ['#7a6cc4', '#c76b98', '#5f86d8', '#d9904f', '#8a5fc0', '#4fa39a'], lit = ['#ffd27a', '#ffe9b0', '#ffb35c', '#a8dcff'];
    function P(px, py) { return at({ x: px, y: py }); }
    function tower(px, py, w, h, d, n) {
      var p = P(px, py), r, c;
      b.box(walls[n % 6], w, h, d, p.x, y + h / 2, p.z); b.box('#2b2452', w + 0.12, 0.14, d + 0.12, p.x, y + h, p.z);
      if (n % 3 === 0) b.box('#9a92c8', w * 0.3, 0.5, d * 0.3, p.x, y + h + 0.25, p.z);
      for (r = 0.42; r < h - 0.25; r += 0.52) {
        for (c = 0; c < Math.floor(w / 0.42); c++) if ((r * 100 + c * 7 + n * 13 | 0) % 5) g.box(lit[(c + n + (r * 10 | 0)) % 4], 0.2, 0.26, 0.04, p.x + (c - (Math.floor(w / 0.42) - 1) / 2) * 0.42, y + r, p.z + d / 2);
        for (c = 0; c < Math.floor(d / 0.42); c++) if ((r * 100 + c * 11 + n * 5 | 0) % 5) g.box(lit[(c + n * 2) % 4], 0.04, 0.26, 0.2, p.x + w / 2, y + r, p.z + (c - (Math.floor(d / 0.42) - 1) / 2) * 0.42);
      }
    }
    function lamp(px, py) { var p = P(px, py); b.cyl('#2b2452', 0.05, 0.07, 1.3, p.x, y + 0.65, p.z, null, 6); g.ball('#ffe9b0', 0.17, p.x, y + 1.4, p.z); }
    function palm(px, py, s, t) { var p = P(px, py); b.palmera(p.x, y, p.z, s, t); }
    eachTile(function (id, c, r) { var p = at(c); b.cyl('#fff6e2', r + 0.08, r + 0.14, TILE_TOP, p.x, y + TILE_TOP / 2, p.z, null, 24); });
    // Plaza Mayor: pileta, jardines y palmeras
    var m = P(50, 77);
    [[-2.7, -1], [2.7, -1], [-2.7, 1.3], [2.7, 1.3]].forEach(function (q) { b.box('#3f9c5e', 2.1, 0.1, 1.4, m.x + q[0], y + 0.05, m.z + q[1]); b.ball('#ff7ac6', 0.16, m.x + q[0] - 0.5, y + 0.16, m.z + q[1]); b.ball('#ffd34d', 0.16, m.x + q[0] + 0.5, y + 0.16, m.z + q[1]); });
    b.cyl('#d8cff5', 1.25, 1.35, 0.26, m.x, y + 0.13, m.z, null, 20); g.cyl('#7fd0ff', 1.08, 1.08, 0.06, m.x, y + 0.26, m.z, null, 20);
    b.cyl('#d8cff5', 0.2, 0.3, 0.9, m.x, y + 0.6, m.z, null, 10); b.cyl('#d8cff5', 0.6, 0.3, 0.16, m.x, y + 1.02, m.z, null, 16); g.ball('#bfe8ff', 0.2, m.x, y + 1.24, m.z);
    [[24, 71, 0.85, 1], [76, 71, 0.85, 3], [25, 84, 0.8, 4], [75, 84, 0.8, 2]].forEach(function (q) { palm(q[0], q[1], q[2], q[3]); });
    // Casonas con balcón y la catedral, bajitas para no tapar la ruta
    var k = P(50, 35), s;
    b.box('#f2dfb8', 2.6, 1, 1.5, k.x, y + 0.5, k.z);
    for (s = -1; s < 2; s += 2) { b.box('#f2dfb8', 0.7, 1.7, 0.7, k.x + s * 1.35, y + 0.85, k.z + 0.3); b.cone('#c98b57', 0.5, 0.6, k.x + s * 1.35, y + 2, k.z + 0.3, [0, Math.PI / 4, 0], 4); g.box('#ffd27a', 0.22, 0.34, 0.04, k.x + s * 1.35, y + 1.2, k.z + 0.66); }
    b.cone('#c98b57', 0.9, 0.5, k.x, y + 1.25, k.z + 0.3, [0, Math.PI / 4, 0], 4); g.box('#ffb35c', 0.42, 0.62, 0.04, k.x, y + 0.31, k.z + 0.76); g.box('#ffb35c', 0.04, 0.5, 0.42, k.x + 1.72, y + 0.4, k.z + 0.3);
    [[25, 36, '#d9904f'], [76, 36, '#5f86d8'], [31, 15, '#c76b98'], [68, 15, '#4fa39a']].forEach(function (q, n) {
      var p = P(q[0], q[1]); b.box(q[2], 1.7, 0.95, 1, p.x, y + 0.48, p.z); b.box('#f6f0e4', 1.8, 0.12, 1.1, p.x, y + 1, p.z); b.box('#6b3f22', 0.6, 0.4, 0.28, p.x - 0.4, y + 0.62, p.z + 0.6); b.box('#6b3f22', 0.28, 0.4, 0.6, p.x + 0.95, y + 0.62, p.z);
      g.box('#ffd27a', 0.26, 0.42, 0.04, p.x + 0.4, y + 0.3, p.z + 0.52); g.box(lit[n % 4], 0.4, 0.2, 0.04, p.x - 0.4, y + 0.64, p.z + 0.75);
    });
    [[50, 14], [40, 40], [61, 40], [38, 66], [62, 66], [36, 88], [64, 88], [1, 49], [99, 49]].forEach(function (q) { lamp(q[0], q[1]); });
    // Edificios: al costado izquierdo (el fondo cuando la pantalla está echada) y en las muescas del reloj
    for (i = 0; i < 15; i++) tower(-9 - (i % 3) * 9.5, 4 + Math.floor(i / 3) * 21 + (i % 3) * 5, 1.25 + (i * 7 % 3) * 0.2, 1.9 + (i % 3) * 1.35 + (i * 5 % 4) * 0.5, 1.4, i);
    tower(5, 54.4, 1.3, 1.5, 1.6, 2); tower(94.5, 54.4, 1.3, 1.1, 1.6, 4);
    // El Morro con su cruz encendida
    var c = P(-31, 101); b.cone('#6b5a94', 2.6, 2.6, c.x, y + 1.1, c.z, [0, 0.4, 0], 7); g.box('#ffe9b0', 0.12, 1.2, 0.12, c.x, y + 2.9, c.z); g.box('#ffe9b0', 0.12, 0.12, 0.7, c.x, y + 3.05, c.z); g.box('#ffe9b0', 0.7, 0.12, 0.12, c.x, y + 3.05, c.z);
    [[14, 109, 0.5], [109, 82, 1.3]].forEach(function (q) { var p = P(q[0], q[1]); b.caballito(p.x, 0, p.z, 1, q[2]); });
    b.glow = g.geometry();
    return b;
  }

  function scenery() {
    var b = KIT.decor(THREE), i;
    function put(kind, px, py, a, c) { var p = at({ x: px, y: py }); b[kind](p.x, level(p.x, p.z), p.z, a, c); }
    eachTile(function (id, c, r) { var p = at(c); b.cyl('#fff6e2', r + 0.08, r + 0.14, TILE_TOP, p.x, level(p.x, p.z) + TILE_TOP / 2, p.z, null, 24); });
    // Costa
    [[27, 85, 1.05, 1], [34, 78, 0.9, 3], [80, 77, 1.1, 5], [70, 85, 0.85, 2], [-9, 90, 1.2, 4], [-14, 78, 1, 2]].forEach(function (q) { put('palmera', q[0], q[1], q[2], q[3]); });
    [[42, 80, 1, 1], [57, 84, 1, 2], [48, 86, 0.8, 3]].forEach(function (q) { put('sombrilla', q[0], q[1], q[2], q[3]); });
    [[20, 77, 0.9, 0], [75, 80, 0.8, 0], [-12, 66, 1, 0]].forEach(function (q) { put('cactus', q[0], q[1], q[2], q[3]); });
    // Sierra: chakana al centro y nevados al fondo
    var mid = at({ x: 50, y: 49.5 });
    b.chakana(mid.x, level(mid.x, mid.z) - 0.05, mid.z);
    [[-14, 58, 1.05, 0.3], [-24, 47, 1.35, 1.1], [-13, 38, 1.15, 0.7], [-27, 62, 0.9, 0.1], [-26, 33, 1, 2]].forEach(function (q) { put('nevado', q[0], q[1], q[2], q[3]); });
    [[24, 42, 0.95, 0.4], [23, 57, 0.85, 2.4], [77, 42, 0.95, -0.4], [78, 57, 0.8, 0.8]].forEach(function (q) { put('casa', q[0], q[1], q[2], q[3]); });
    [[32, 60, 0.8, 0], [68, 39, 0.8, 0]].forEach(function (q) { put('cactus', q[0], q[1], q[2], q[3]); });
    // Selva
    [[20, 14, 1, 1], [28, 24, 1.15, 2], [38, 13, 0.9, 3], [47, 23, 1.2, 4], [56, 13, 1, 5], [66, 24, 1.1, 6], [77, 14, 1.05, 7], [81, 24, 0.85, 8], [34, 18, 0.7, 9], [62, 17, 0.75, 10],
      [-9, 24, 1.2, 2], [-15, 12, 1.4, 5], [-24, 20, 1.3, 4], [-8, 5, 1.1, 7], [-20, 4, 1.1, 8]].forEach(function (q) { put('arbol', q[0], q[1], q[2], q[3]); });
    // Las dos bodegas, por fuera del camino
    var t1 = at({ x: -3.5, y: 49.55 }); b.bodega(t1.x, level(t1.x, t1.z), t1.z, Math.PI / 2);
    var t2 = at({ x: 81.5, y: 49.55 }); b.bodega(t2.x, level(t2.x, t2.z), t2.z, Math.PI / 2);
    // Caballitos de totora en el mar
    [[14, 109, 0.5], [64, 111, 0.2], [109, 82, 1.3]].forEach(function (q) { var p = at({ x: q[0], y: q[1] }); b.caballito(p.x, 0, p.z, 1, q[2]); });
    return b.geometry();
  }

  /* ==========================================================================
     TEXTOS Y DADO
     ========================================================================== */
  function drawText(text, opts) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), size = 64;
    var font = '800 ' + size + 'px "Bricolage Grotesque", Inter, system-ui, sans-serif';
    x.font = font;
    var w = Math.ceil(x.measureText(text).width) + 56;
    c.width = w; c.height = 92;
    x.font = font;
    x.textBaseline = 'middle'; x.textAlign = 'center';
    if (opts.bg) {
      x.fillStyle = opts.bg;
      x.beginPath();
      if (x.roundRect) x.roundRect(2, 4, w - 4, 84, 42); else x.rect(2, 4, w - 4, 84);
      x.fill();
    } else { x.lineWidth = 14; x.lineJoin = 'round'; x.strokeStyle = '#1a0f2e'; x.strokeText(text, w / 2, 48); }
    x.fillStyle = opts.color;
    x.fillText(text, w / 2, 49);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { tex: tex, ratio: w / 92 };
  }
  function label(text, opts) {
    var t = drawText(text, opts);
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.tex, depthTest: false, transparent: true }));
    s.scale.set(opts.size * t.ratio, opts.size, 1);
    s.renderOrder = opts.order || 5;
    return s;
  }
  function drop(obj) {
    if (!obj) return;
    if (obj.parent) obj.parent.remove(obj);
    if (obj.material && obj.material.map) obj.material.map.dispose();
    if (obj.material && obj.isSprite) obj.material.dispose();
  }

  var FACES = [1, 6, 2, 5, 3, 4]; // orden de caras de la caja: +x -x +y -y +z -z
  var NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function dieMaterials() {
    return FACES.map(function (v) {
      var c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = c.height = 128;
      x.fillStyle = '#f4b93f'; x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#fff6e2'; x.fillRect(7, 7, 114, 114);
      x.fillStyle = v === 1 ? '#ff4d6d' : '#241a3d';
      PIPS[v].forEach(function (i) { x.beginPath(); x.arc(32 + (i % 3) * 32, 32 + Math.floor(i / 3) * 32, v === 1 ? 19 : 12, 0, 7); x.fill(); });
      var tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshLambertMaterial({ map: tex });
    });
  }

  /* ==========================================================================
     MONTAJE
     ========================================================================== */
  function build() {
    var s = { tokens: {}, tweens: [], quality: 2, slow: 0, frames: 0, phase: null, wide: null, zoom: 1, near: null, overview: false, bits: [] };
    s.el = document.createElement('div');
    s.el.className = 'tp-board tp-board--3d';
    s.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    s.renderer.shadowMap.enabled = true;
    s.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    s.el.appendChild(s.renderer.domElement);
    s.renderer.domElement.setAttribute('role', 'img');
    s.renderer.domElement.setAttribute('aria-label', 'Tablero Ruta Tinki en 3D');
    s.renderer.domElement.addEventListener('webglcontextlost', function () { giveUp(); });
    s.scene = new THREE.Scene();
    s.scene.fog = new THREE.Fog('#4a2b78', 38, 95);
    s.camera = new THREE.PerspectiveCamera(32, 1, 1, 160);

    s.sky = new THREE.HemisphereLight('#cdbbff', '#7a5a4a', 1.5);
    s.scene.add(s.sky);
    s.sun = new THREE.DirectionalLight('#ffe3b3', 2.6);
    s.sun.position.set(-13, 24, 12);
    s.sun.castShadow = true;
    var cam = s.sun.shadow.camera;
    cam.left = cam.bottom = -18; cam.right = cam.top = 18; cam.near = 4; cam.far = 60;
    s.sun.shadow.mapSize.set(2048, 2048);
    s.sun.shadow.bias = -0.0006; s.sun.shadow.normalBias = 0.05;
    s.scene.add(s.sun);

    s.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    s.land = new THREE.Group();
    s.scene.add(s.land);
    s.sea = new THREE.Mesh(new THREE.CircleGeometry(120, 48), new THREE.MeshLambertMaterial({ color: '#2f6fd0' }));
    s.sea.rotation.x = -Math.PI / 2;
    s.scene.add(s.sea);

    s.vaso = new THREE.Mesh(KIT.vaso(THREE), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#7a4a00', emissiveIntensity: 0.55 }));
    s.vaso.castShadow = true;
    s.halo = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.045, 8, 32), new THREE.MeshBasicMaterial({ color: '#ffe08a' }));
    s.vaso.add(s.halo);
    s.scene.add(s.vaso);
    s.turnRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.07, 8, 36), new THREE.MeshBasicMaterial({ color: '#ffd34d' }));
    s.turnRing.rotation.x = -Math.PI / 2;
    s.scene.add(s.turnRing);
    s.dieMats = dieMaterials();
    s.dice = [0, 1].map(function () {
      var d = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), s.dieMats);
      d.castShadow = true; d.visible = false; d.spin = 0;
      s.scene.add(d);
      return d;
    });
    s.look = new THREE.Vector3();
    s.size = { w: 0, h: 0 };
    if (window.ResizeObserver) new ResizeObserver(function () { resize(); }).observe(s.el);
    else window.addEventListener('resize', resize);
    s.el.addEventListener('click', function () { s.overview = !s.overview; }); // un toque aleja o acerca
    return s;
  }
  // Monta el tablero vigente (BOARD) y quita el anterior
  function dress(s, boardTex) {
    var theme = THEMES[BOARD.id];
    s.land.children.slice().forEach(function (o) {
      s.land.remove(o);
      if (o.isSprite) { drop(o); return; } // su geometría es compartida
      o.geometry.dispose();
      if (o.material !== s.mat) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    s.board = BOARD.id;
    s.scene.fog.color.set(theme.fog);
    s.sky.color.set(theme.sky[0]); s.sky.groundColor.set(theme.sky[1]); s.sky.intensity = theme.sky[2];
    s.sun.color.set(theme.sun[0]); s.sun.intensity = theme.sun[1];
    s.sea.material.color.set(theme.sea);
    s.renderer.domElement.setAttribute('aria-label', 'Tablero ' + BOARD.name + ' en 3D');
    function mesh(g, m, cast, receive) { var o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = receive; s.land.add(o); return o; }
    function paint(c) { return new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }); }
    survey();
    mesh(terrain(), s.mat, false, true);
    var loop = BOARD.loop.map(at);
    if (path) mesh(banks(loop, true, 2.0, 0.05), paint('#e0c48e'), false, true);
    mesh(ribbon(loop, true, 2.0, 0.05), paint(theme.road[0]), false, true);
    mesh(ribbon(loop, true, 1.72, 0.08), paint(theme.road[1]), false, true);
    BOARD.shortcuts.forEach(function (sc) {
      var line = [BOARD.loop[sc.from]].concat(sc.cells, [BOARD.loop[sc.to]]).map(at);
      if (path) mesh(banks(line, false, 1.35, 0.03), paint('#c98f2f'), false, true);
      mesh(ribbon(line, false, 1.35, 0.03), paint(theme.cut[0]), false, true);
      mesh(ribbon(line, false, 1.1, 0.045), paint(theme.cut[1]), false, true);
    });
    if (BOARD.id === 'lima') {
      var lima = city();
      mesh(lima.geometry(), s.mat, true, true);
      mesh(lima.glow, new THREE.MeshBasicMaterial({ vertexColors: true }), false, false);
    } else if (BOARD.id === 'gira') {
      mesh(tour(), s.mat, true, true);
      mesh(river(), paint('#3b9fd6'), false, true);
    } else mesh(scenery(), s.mat, true, true);
    (SIGNS[BOARD.id] || []).forEach(function (q) {
      var p = at({ x: q[1], y: q[2] }), l = label(q[0], { color: '#fff6e2', size: 0.8, order: 4 });
      l.position.set(p.x, level(p.x, p.z) + q[3], p.z);
      s.land.add(l);
    });
    s.top = mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ map: boardTex, emissive: '#ffffff', emissiveMap: boardTex, emissiveIntensity: BOARD.id === 'lima' ? 0.35 : 0 }), false, true);
    s.foam = mesh(foamRing(), new THREE.MeshBasicMaterial({ color: '#dff1ff', transparent: true, opacity: theme.foam, side: THREE.DoubleSide }), false, false);
    s.wide = null; s.size = { w: 0, h: 0 }; s.near = null; s.vasoAt = undefined; // se vuelve a medir y a acomodar todo
  }
  function foamRing() {
    var pts = [], n = 120, pos = [], idx = [], ISLAND = isle();
    for (var i = 0; i < n; i++) { // busca el borde de la isla en cada dirección
      var a = i / n * Math.PI * 2, lo = 4, hi = 26;
      for (var k = 0; k < 18; k++) { var m = (lo + hi) / 2; if (edge(ISLAND.cx + Math.cos(a) * m, Math.sin(a) * m) < 0.05) lo = m; else hi = m; }
      pts.push([a, lo]);
    }
    pts.forEach(function (p, i) {
      var r = p[1] + 0.35 + 0.1 * Math.sin(i * 1.3);
      pos.push(ISLAND.cx + Math.cos(p[0]) * (p[1] - 0.6), 0.03, Math.sin(p[0]) * (p[1] - 0.6), ISLAND.cx + Math.cos(p[0]) * r, 0.03, Math.sin(p[0]) * r);
      var j = (i + 1) % n;
      idx.push(i * 2, i * 2 + 1, j * 2, i * 2 + 1, j * 2 + 1, j * 2);
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }

  /* ==========================================================================
     CÁMARA
     ========================================================================== */
  function world(node, lift) { // centro de una casilla en el mundo
    var p = at(cell(node)), v = new THREE.Vector3(p.x, level(p.x, p.z) + TILE_TOP + (lift || 0), p.z);
    return v.applyAxisAngle(new THREE.Vector3(0, 1, 0), S.land.rotation.y);
  }
  function cell(node) {
    if (node.charAt(0) === 'L') return BOARD.loop[+node.slice(1)];
    var p = node.slice(1).split('-');
    return BOARD.shortcuts[+p[0]].cells[+p[1]];
  }
  function viewDir() { var e = S.wide ? 0.72 : 0.95; return new THREE.Vector3(0, Math.sin(e), Math.cos(e)); }

  function resize() {
    var s = S, w = s.el.clientWidth, h = s.el.clientHeight;
    if (!w || !h) return;
    s.size = { w: w, h: h };
    s.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, s.quality === 2 ? 2 : s.quality === 1 ? 1.25 : 0.8));
    s.renderer.setSize(w, h, false);
    if (s.arena) {
      s.arena.camera.aspect = w / h;
      s.arena.sized = false;
      return;
    }
    if (!s.board) return;
    s.camera.aspect = w / h;
    s.camera.updateProjectionMatrix();
    var wide = w > h;
    if (wide !== s.wide) {
      s.wide = wide;
      s.land.rotation.y = wide ? -Math.PI / 2 : 0;
      s.land.updateMatrixWorld();
      s.top.geometry.dispose();
      s.top.geometry = tileTops(s.land.rotation.y);
      s.near = null;
      Object.keys(s.tokens).forEach(function (n) { s.tokens[n].node = null; });
    }
    fit();
    if (s.pub) sync(s.pub);
  }
  // Busca la distancia justa para que entre toda la ruta, dejando sitio a los
  // letreros de la tele (abajo) y a las fichas (arriba)
  function fit() {
    var s = S, dir = viewDir(), pts = [];
    BOARD.loop.forEach(function (c, i) { pts.push(world('L' + i), world('L' + i, 1.9)); });
    var lowest = s.tv ? -0.6 : -0.95, highest = s.tv ? 0.8 : 0.93, side = s.tv ? 0.95 : 0.88;
    var cam = s.camera.clone(), v = new THREE.Vector3();
    for (var d = 16; d < 90; d += 0.75) {
      for (var z = -5; z <= 7; z += 0.5) {
        cam.position.set(0, 0.8, z).addScaledVector(dir, d);
        cam.lookAt(0, 0.8, z);
        cam.updateMatrixWorld();
        var ok = pts.every(function (p) { v.copy(p).project(cam); return Math.abs(v.x) < side && v.y > lowest && v.y < highest; });
        if (ok) { s.far = { d: d, z: z }; return; }
      }
    }
    s.far = { d: 60, z: 0 };
  }
  function moveCamera(k) {
    var s = S, t = s.focus && s.tokens[s.focus], z = s.overview || !t ? 1 : ZOOM[s.phase] || 1;
    if (CALM.matches) z = 1;
    s.zoom += (z - s.zoom) * k;
    var pull = Math.min(1, (1 - z) * 2), goal = new THREE.Vector3(0, 0.8, s.far.z);
    if (t) goal.lerp(t.base, pull);
    if (s.tv) goal.z += 1.2 * pull; // el letrero de la tele no tapa la ficha
    if (!s.near) { s.near = goal.clone(); s.zoom = z; } else s.near.lerp(goal, k);
    s.camera.position.copy(s.near).addScaledVector(viewDir(), s.far.d * s.zoom);
    if (s.phase === 'over' && !CALM.matches) s.camera.position.x += Math.sin(s.time / 2600) * 5;
    s.camera.lookAt(s.near);
  }

  /* ==========================================================================
     ESTADO → ANIMACIONES
     ========================================================================== */
  function tween(ms, step, done) { S.tweens.push({ t: 0, ms: CALM.matches ? 1 : ms, step: step, done: done }); }

  function makeToken(p, color) {
    var t = { name: p.name, id: null, node: null, base: new THREE.Vector3(), at: new THREE.Vector3(), size: 1, face: 0, hop: 0 };
    t.group = new THREE.Group();
    var b = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.66, 0.12, 24), new THREE.MeshLambertMaterial({ color: color }));
    b.position.y = 0.06; b.castShadow = true;
    t.group.add(b);
    t.body = new THREE.Mesh(new THREE.BufferGeometry(), S.mat);
    t.body.position.y = 0.12; t.body.castShadow = true;
    t.group.add(t.body);
    t.tag = label(p.name.length > 14 ? p.name.slice(0, 13) + '…' : p.name, { bg: color, color: '#1a0f2e', size: 0.5 });
    t.group.add(t.tag);
    t.disc = b;
    S.scene.add(t.group);
    return t;
  }
  function forget(t) { drop(t.tag); S.scene.remove(t.group); t.body.geometry.dispose(); }

  // Dónde se para cada ficha cuando comparten casilla
  function spot(n, i) {
    if (n === 1) return { x: 0, z: 0, s: 1 };
    var a = (i / n) * Math.PI * 2 + (n === 2 ? 0 : Math.PI / 2), r = n < 4 ? 0.52 : 0.72;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, s: n < 4 ? 0.74 : 0.6 };
  }
  function follows(a, b) { // ¿b es la casilla que sigue a a?
    if (!a) return false;
    if (a.charAt(0) === 'S') { var q = a.slice(1).split('-'), sc = BOARD.shortcuts[+q[0]]; return b === (+q[1] < sc.cells.length - 1 ? 'S' + q[0] + '-' + (+q[1] + 1) : 'L' + sc.to); }
    var i = +a.slice(1);
    return b === 'L' + ((i + 1) % BOARD.loop.length) || BOARD.shortcuts.some(function (x, k) { return x.from === i && b === 'S' + k + '-0'; });
  }

  function sync(pub) {
    var s = S, seen = {}, groups = {};
    var spotOfTurn = pub.phase === 'over' ? null : (pub.players.filter(function (p) { return p.name === pub.current; })[0] || {}).node;
    pub.players.forEach(function (p) { (groups[p.node] = groups[p.node] || []).push(p.name); });
    pub.players.forEach(function (p) {
      var fi = window.TinkiParty.tokens[p.token], t = s.tokens[p.name];
      seen[p.name] = true;
      if (t && t.id !== fi.id) { forget(t); t = null; }
      if (!t) {
        t = s.tokens[p.name] = makeToken(p, fi.color);
        t.id = fi.id;
        t.body.geometry = KIT.ficha(THREE, fi.id);
      }
      t.current = p.name === pub.current && pub.phase !== 'over';
      var list = groups[p.node], o = spot(list.length, list.indexOf(p.name));
      var goal = world(p.node).add(new THREE.Vector3(o.x, 0, o.z));
      var from = t.node;
      t.size = o.s;
      t.crowded = !t.current && p.node === spotOfTurn; // su letrero taparía al del turno
      if (from === null) { t.base.copy(goal); t.node = p.node; return; }
      if (from === p.node && t.base.distanceTo(goal) < 0.01) return;
      var start = t.base.clone(), step = from !== p.node, near = follows(from, p.node);
      t.node = p.node;
      if (step) { t.face = Math.atan2(goal.x - start.x, goal.z - start.z); t.turnAway = near ? 420 : 1000; }
      var key = t.run = {};
      if (step && near && t.current && s.left > 0) setLeft(s.left - 1);
      tween(!step ? 220 : near ? 270 : 1000, function (k) {
        if (t.run !== key) return;
        t.base.lerpVectors(start, goal, near || !step ? k : smooth(0, 1, k));
        t.hop = step ? Math.sin(k * Math.PI) * (near ? 0.75 : 4) : 0;
      }, function () { if (t.run === key) t.hop = 0; });
    });
    Object.keys(s.tokens).forEach(function (n) { if (!seen[n]) { forget(s.tokens[n]); delete s.tokens[n]; } });

    if (s.vasoAt !== pub.vaso) {
      var first = s.vasoAt === undefined;
      s.vasoAt = pub.vaso;
      if (first) s.vasoScale = 1;
      else {
        burst(s.vaso.position, 70);
        tween(500, function (k) { s.vasoScale = k; });
      }
    }
    s.focus = pub.current;
    diceFor(pub);
    floatDeltas(pub);
    if (pub.phase === 'over' && s.phase !== 'over' && s.tokens[pub.winner]) {
      s.focus = pub.winner;
      for (var i = 0; i < 4; i++) tween(700 * i + 1, function () {}, function () { burst(s.tokens[pub.winner] ? s.tokens[pub.winner].base : s.look, 80); });
    }
    if (pub.phase === 'over') s.focus = pub.winner;
    s.phase = pub.phase;
    s.pub = pub;
  }

  /* --- dado --- */
  function diceFor(pub) {
    var s = S, now = pub.phase;
    if (now === 'rolling') {
      if (s.roll !== 'spin') { s.roll = 'spin'; setLeft(0); s.dieSize = 0; tween(200, function (k) { s.dieSize = k; }); }
      s.dice.forEach(function (d, i) { d.visible = !!pub.die && i < pub.die.length; });
    } else if (now === 'moving' && s.roll === 'spin' && pub.die) {
      s.roll = 'show';
      s.dice.forEach(function (d, i) { if (pub.die[i]) d.goal = facing(pub.die[i]); });
      setLeft(pub.die.reduce(function (a, b) { return a + b; }, 0));
      tween(900, function () {}, function () { if (s.roll === 'show') tween(200, function (k) { s.dieSize = 1 - k; }, function () { s.dice.forEach(function (d) { d.visible = false; }); s.roll = null; }); });
    } else if (now !== 'moving' && now !== 'choose' && now !== 'buy') {
      setLeft(0);
      if (s.roll) { s.roll = null; s.dice.forEach(function (d) { d.visible = false; }); }
    }
  }
  // Gira el dado para que el número que salió mire a la cámara
  function facing(v) {
    var n = NORMALS[FACES.indexOf(v)];
    var dir = viewDir().add(new THREE.Vector3(0.28, 0.12, 0)).normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(n[0], n[1], n[2]), dir);
  }
  // Pasos que faltan, sobre la ficha
  function setLeft(n) {
    var s = S;
    if (s.left === n) return;
    s.left = n;
    drop(s.leftTag);
    s.leftTag = n > 0 ? label(String(n), { color: '#ffd34d', size: 1.5, order: 8 }) : null;
    if (s.leftTag) s.scene.add(s.leftTag);
  }

  /* --- soles y sorbos que suben --- */
  function floatDeltas(pub) {
    var s = S, key = pub.deltas.length ? JSON.stringify([pub.round, pub.turn, pub.phase === 'mg', pub.deltas]) : null;
    if (key === s.deltaKey) return;
    s.deltaKey = key;
    if (!key || s.phase === null || pub.phase === 'over') return; // al entrar a media partida no se repite lo anterior
    pub.deltas.forEach(function (d) {
      var t = s.tokens[d.name], i = 0;
      if (!t) return;
      function up(text, color) {
        var l = label(text, { color: color, size: 0.95, order: 9 }), row = i++, wait = 160 * row;
        l.visible = false;
        s.scene.add(l);
        tween(wait + 1, function () {}, function () {
          l.visible = true;
          tween(1900, function (k) { l.position.copy(t.base); l.position.y += 2.7 + row * 1.05 + k * 1.2; l.material.opacity = k > 0.7 ? (1 - k) / 0.3 : 1; }, function () { drop(l); });
        });
      }
      if (d.vasos) { up((d.vasos > 0 ? '+' : '−') + Math.abs(d.vasos) + (Math.abs(d.vasos) === 1 ? ' vaso' : ' vasos'), '#ffd34d'); if (d.vasos > 0) burst(t.base, 90); }
      if (d.soles) up((d.soles > 0 ? '+' : '−') + Math.abs(d.soles) + (Math.abs(d.soles) === 1 ? ' sol' : ' soles'), d.soles > 0 ? '#5ff0ae' : '#ff9db0');
      if (d.sorbos) up(d.sorbos === 1 ? '¡1 sorbo!' : '¡' + d.sorbos + ' sorbos!', '#ff6f8a');
    });
  }

  /* --- papelitos --- */
  function burst(p, n) {
    var s = S;
    if (CALM.matches || s.quality === 0) return;
    if (!s.confetti) {
      s.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.13), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 320);
      s.confetti.frustumCulled = false;
      s.confetti.count = 0;
      (s.arena ? s.arena.scene : s.scene).add(s.confetti);
    }
    var tones = ['#ffd34d', '#ff4d6d', '#38d996', '#5b8cff', '#fff6e2'];
    for (var i = 0; i < n && s.bits.length < 320; i++) {
      var a = Math.random() * 7, v = 1.5 + Math.random() * 3.2;
      s.bits.push({ x: p.x, y: p.y + 1.2, z: p.z, vx: Math.cos(a) * v, vy: 5 + Math.random() * 4, vz: Math.sin(a) * v, r: Math.random() * 7, life: 2.6, c: tones[i % 5] });
    }
  }
  function moveBits(dt) {
    var s = S;
    if (!s.confetti) return;
    var m = new THREE.Matrix4(), e = new THREE.Euler(), c = new THREE.Color();
    s.bits = s.bits.filter(function (b) { return (b.life -= dt) > 0; });
    s.bits.forEach(function (b, i) {
      b.vy -= 9 * dt; b.vy = Math.max(b.vy, -2.4); b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += dt * 6;
      m.makeRotationFromEuler(e.set(b.r, b.r * 0.7, b.r * 0.4)).setPosition(b.x, b.y, b.z);
      s.confetti.setMatrixAt(i, m);
      s.confetti.setColorAt(i, c.set(b.c));
    });
    s.confetti.count = s.bits.length;
    s.confetti.instanceMatrix.needsUpdate = true;
    if (s.confetti.instanceColor) s.confetti.instanceColor.needsUpdate = true;
  }

  /* ==========================================================================
     CUADRO A CUADRO
     ========================================================================== */
  /* --- escena de un minijuego (mg-*.js) en lugar del tablero --- */
  function kit() {
    var own = new THREE.Scene();
    return {
      THREE: THREE, label: label, solid: function (g) { var m = new THREE.Mesh(g, S.mat); m.castShadow = m.receiveShadow = true; return m; },
      decor: function () { return KIT.decor(THREE); },
      ficha: function (id) { return KIT.ficha(THREE, id); },
      burst: function (p, n) { burst(p, n); },
      // Escena con cielo de atardecer, luz y sombras; alcance: hasta dónde hay sombra
      scene: function (top, low, reach) {
        var c = document.createElement('canvas'), x = c.getContext('2d'), r = reach || 16;
        c.width = 4; c.height = 256;
        var g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, top); g.addColorStop(1, low);
        x.fillStyle = g; x.fillRect(0, 0, 4, 256);
        own.background = new THREE.CanvasTexture(c); own.background.colorSpace = THREE.SRGBColorSpace;
        own.add(new THREE.HemisphereLight('#d8ccff', '#7a5a4a', 1.6));
        var sun = new THREE.DirectionalLight('#ffe3b3', 2.4), cam = sun.shadow.camera;
        sun.position.set(-8, 18, 12); sun.castShadow = S.quality > 0; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.05;
        cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.far = 60;
        own.add(sun); own.add(sun.target); own.sun = sun;
        return own;
      },
      // Ficha de un jugador con su base y su nombre
      token: function (p, size, noTag) {
        var fi = window.TinkiParty.tokens[p.token], g = new THREE.Group();
        var base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.66, 0.12, 24), new THREE.MeshLambertMaterial({ color: fi.color }));
        base.position.y = 0.06;
        var body = new THREE.Mesh(KIT.ficha(THREE, fi.id), S.mat);
        body.position.y = 0.12; body.castShadow = true;
        g.add(base); g.add(body); g.body = body; g.base = base;
        if (!noTag) { g.tag = label(p.name.length > 14 ? p.name.slice(0, 13) + '…' : p.name, { bg: fi.color, color: '#1a0f2e', size: 0.55 }); g.tag.position.y = 2.25; g.add(g.tag); }
        g.scale.setScalar(size || 1);
        return g;
      }
    };
  }
  function dropArena() {
    var s = S;
    if (!s.arena) return;
    s.arena.scene.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material !== s.mat) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    if (s.confetti) { s.confetti.parent.remove(s.confetti); s.confetti = null; s.bits = []; }
    s.arena = null; s.arenaKey = null;
  }
  // Muestra el minijuego; devuelve el lienzo, o null si no hay 3D
  function stage(mg, pub, opts) {
    if (broken) return null;
    if (!S) { load(); return null; }
    var s = S, key = window.TinkiMg.keyOf(pub);
    if (s.arenaKey !== key) {
      dropArena();
      s.arena = window.TinkiMg.games[mg.id].arena(kit());
      s.arenaKey = key;
      s.arenaClock = null;
      s.size.w = 0;
    }
    s.tv = !!opts.tv;
    s.arenaMg = mg;
    s.arenaPlayers = pub.players.filter(function (p) { return mg.players.indexOf(p.name) !== -1; });
    if (opts.clock) s.arenaClock = opts.clock;
    requestAnimationFrame(function () {
      if (!S || broken || !s.arena || !s.el.isConnected) return;
      if (s.el.clientWidth !== s.size.w || s.el.clientHeight !== s.size.h) resize();
      if (s.size.w) run();
    });
    return s.el;
  }
  function frameArena(dt) {
    var s = S, a = s.arena;
    a.update(s.arenaMg.x, dt, s.arenaClock ? s.arenaClock() : 0, s.arenaPlayers, s.arenaMg.step);
    if (!a.sized) { a.sized = true; a.resize(s.size.w, s.size.h); a.camera.updateProjectionMatrix(); }
    moveBits(dt);
    s.renderer.render(a.scene, a.camera);
  }

  function frame(now) {
    var s = S;
    if (!s || broken) return;
    if (!s.el.isConnected || document.hidden || !s.size.w) { s.running = false; return; }
    requestAnimationFrame(frame);
    var gap = now - (s.last || now - 40); // el primer cuadro siempre se dibuja
    if (gap < (s.quality === 2 ? 14 : 30)) return; // en equipos modestos, 30 cuadros por segundo
    s.last = now;
    var ms = Math.min(gap, 120), dt = ms / 1000;
    s.time = (s.time || 0) + ms;
    tuneQuality(gap);
    if (s.arena) { frameArena(dt); return; }

    s.tweens.slice().forEach(function (t) {
      t.t += ms;
      var k = Math.min(1, t.t / t.ms);
      t.step(k);
      if (k === 1) { s.tweens.splice(s.tweens.indexOf(t), 1); if (t.done) t.done(); }
    });

    var live = CALM.matches ? 0 : 1;
    Object.keys(s.tokens).forEach(function (n) {
      var t = s.tokens[n], g = t.group;
      g.position.copy(t.base);
      g.position.y += t.hop + (t.current && !t.hop ? Math.abs(Math.sin(s.time / 260)) * 0.12 * live : 0);
      var size = (t.current ? Math.max(t.size, 0.85) * 1.12 : t.size) * 1.22;
      t.scale = (t.scale || size) + (size - (t.scale || size)) * Math.min(1, dt * 8);
      g.scale.setScalar(t.scale);
      if (t.turnAway > 0) t.turnAway -= ms; // camina de frente y al parar mira a la cámara
      var goal = t.turnAway > 0 ? t.face : 0.25, diff = ((goal - g.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      g.rotation.y += diff * Math.min(1, dt * 12);
      t.tag.position.y = 2.2;
      t.tag.visible = !t.crowded && !(t.current && (s.roll || s.left > 0));
    });
    var cur = s.tokens[s.focus];
    s.turnRing.visible = !!cur && s.phase !== 'over';
    if (cur) {
      s.turnRing.position.copy(cur.base); s.turnRing.position.y += 0.06;
      s.turnRing.scale.setScalar(1 + Math.sin(s.time / 200) * 0.05 * live);
      if (s.leftTag) { s.leftTag.position.copy(cur.base); s.leftTag.position.y += 3 + (s.roll === 'show' ? 1.3 : 0); s.leftTag.visible = s.roll !== 'show'; }
      s.dice.forEach(function (d, i) {
        if (!d.visible) return;
        d.position.copy(cur.base);
        d.position.x += s.dice[1].visible ? (i ? 0.8 : -0.8) : 0;
        d.position.y += 3.1 + (s.roll === 'spin' ? Math.sin(s.time / 90 + i) * 0.12 : 0);
        d.scale.setScalar(Math.max(0.01, 1.15 * s.dieSize));
        if (s.roll === 'spin') { d.rotation.x += dt * 13; d.rotation.y += dt * 9; } else if (d.goal) d.quaternion.slerp(d.goal, Math.min(1, dt * 14));
      });
    }
    var shared = s.pub && s.pub.players.some(function (p) { return p.node === 'L' + s.vasoAt; });
    s.vaso.position.copy(world('L' + s.vasoAt, (shared ? 2.75 : 1.05) + Math.sin(s.time / 520) * 0.12 * live));
    s.vaso.rotation.y = s.time / 900 * live;
    s.vaso.scale.setScalar(Math.max(0.01, s.vasoScale * 0.95));
    s.foam.scale.setScalar(1 + Math.sin(s.time / 900) * 0.006 * live);
    moveBits(dt);
    moveCamera(s.near ? 1 - Math.pow(0.03, dt) : 1);
    s.renderer.render(s.scene, s.camera);
  }
  // Si el equipo va lento se baja la calidad; si ni así alcanza, vuelve el 2D
  function tuneQuality(gap) {
    var s = S;
    if (gap > 1000 || ++s.frames < 12) return; // el arranque y las pausas no cuentan
    s.slow = s.slow * 0.9 + gap * 0.1;
    if (s.slow < (s.quality === 2 ? 38 : s.quality === 1 ? 75 : 250) || s.frames < 40) return;
    s.frames = 0; s.slow = 0;
    if (s.quality === 0) { giveUp(); return; }
    s.quality--;
    if (s.quality === 0) { s.renderer.shadowMap.enabled = false; s.sun.castShadow = false; s.scene.traverse(function (o) { if (o.material) [].concat(o.material).forEach(function (m) { m.needsUpdate = true; }); }); }
    resize();
  }
  function run() {
    if (S.running) return;
    S.running = true;
    S.last = 0;
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', function () { if (S && !document.hidden && S.el.isConnected) run(); });

  /* ==========================================================================
     PARA tablero.js
     ========================================================================== */
  function announce() { document.dispatchEvent(new CustomEvent('tinki:3d')); }
  function giveUp() { broken = true; announce(); }
  function hasWebGL() {
    try { var c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }
  function loadBoardArt() {
    return new Promise(function (ok, fail) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = 1840; c.height = 2220;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        ok(c);
      };
      img.onerror = fail;
      img.src = BOARD.art;
    });
  }
  function texture(canvas) {
    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  function load(id) {
    if (BOARDS[id]) BOARD = BOARDS[id];
    if (S && !broken && S.board !== BOARD.id && wearing !== BOARD.id) wear(); // cambió el tablero en la sala de espera
    if (loading || broken) return;
    if (!hasWebGL()) { broken = true; return; }
    loading = import('/vendor/three.module.min.js').then(function (m) {
      THREE = m;
      S = build();
      return wear();
    }).catch(function (e) { console.warn('[Tinki 3D]', e); broken = true; });
  }
  // Pone el dibujo del tablero elegido; si lo cambian mientras carga, vale el último
  function wear() {
    var id = BOARD.id;
    wearing = id;
    return loadBoardArt().then(function (art) {
      if (BOARD.id !== id) return;
      wearing = null;
      dress(S, texture(art));
      announce();
    }).catch(function (e) { console.warn('[Tinki 3D]', e); broken = true; announce(); });
  }
  var wearing = null;

  // Devuelve el tablero 3D al día, o null mientras no esté listo
  function view(pub, opts) {
    if (broken) return null;
    if (BOARDS[pub.board]) BOARD = BOARDS[pub.board];
    if (!S) { load(); return null; }
    if (S.board !== BOARD.id) { if (wearing !== BOARD.id) wear(); return null; } // mientras, tablero.js usa el 2D
    if (S.arena) { dropArena(); S.size.w = 0; }
    if (S.tv !== !!opts.tv) { S.tv = !!opts.tv; S.size.w = 0; }
    S.next = pub;
    // El tamaño se conoce recién cuando el tablero vuelve a la página
    requestAnimationFrame(function () {
      if (!S || broken || !S.el.isConnected || !S.next) return;
      if (S.el.clientWidth !== S.size.w || S.el.clientHeight !== S.size.h) { S.pub = null; resize(); }
      if (!S.size.w) return;
      sync(S.next);
      S.next = null;
      run();
    });
    return S.el;
  }

  window.Tinki3D = { view: view, stage: stage, load: load, _debug: function () { return S; } };
})();
