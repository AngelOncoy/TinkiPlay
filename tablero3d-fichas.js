// ============================================================
// Tinki Party en 3D · piezas
//
// Todo está hecho con formas simples (cajas, conos, esferas) de
// colores planos. Cada pieza se junta en una sola malla: así el
// tablero entero se dibuja rápido también en un celular.
//
// Las fichas miran hacia +Z, pisan en y = 0 y miden cerca de 1,5.
// ============================================================
(function () {
  'use strict';

  var INK = '#241a3d', PAPER = '#f6f0e4', GOLD = '#f4b93f', EMBER = '#ff4d6d', MINT = '#38d996', BLUE = '#5b8cff';

  // Junta formas de colores en una sola geometría
  function builder(THREE) {
    var pos = [], nor = [], col = [];
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    function add(geo, color, x, y, z, r, s) {
      r = r || [0, 0, 0]; s = s || [1, 1, 1];
      m.compose(new THREE.Vector3(x || 0, y || 0, z || 0), q.setFromEuler(e.set(r[0], r[1], r[2])), new THREE.Vector3(s[0], s[1], s[2]));
      var g = geo.index ? geo.toNonIndexed() : geo;
      g.applyMatrix4(m);
      g.computeVertexNormals();
      var c = new THREE.Color(color), p = g.attributes.position, n = g.attributes.normal;
      for (var i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        nor.push(n.getX(i), n.getY(i), n.getZ(i));
        col.push(c.r, c.g, c.b);
      }
      return b;
    }
    var b = {
      add: add,
      box: function (c, w, h, d, x, y, z, r) { return add(new THREE.BoxGeometry(w, h, d), c, x, y, z, r); },
      cyl: function (c, top, bottom, h, x, y, z, r, seg) { return add(new THREE.CylinderGeometry(top, bottom, h, seg || 14), c, x, y, z, r); },
      cone: function (c, rad, h, x, y, z, r, seg) { return add(new THREE.ConeGeometry(rad, h, seg || 12), c, x, y, z, r); },
      ball: function (c, rad, x, y, z, s) { return add(new THREE.SphereGeometry(rad, 14, 10), c, x, y, z, null, s); },
      rock: function (c, rad, x, y, z, s, r) { return add(new THREE.IcosahedronGeometry(rad, 0), c, x, y, z, r, s); },
      ring: function (c, rad, tube, x, y, z, r) { return add(new THREE.TorusGeometry(rad, tube, 8, 18), c, x, y, z, r); },
      geometry: function () {
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        return g;
      }
    };
    return b;
  }

  function eyes(b, x, y, z, r) {
    [-1, 1].forEach(function (s) {
      b.ball('#ffffff', r, s * x, y, z);
      b.ball(INK, r * 0.58, s * x, y, z + r * 0.62);
    });
  }
  // Rueda parada, con el eje de lado a lado
  function wheel(b, r, x, y, z, w) {
    b.cyl(INK, r, r, w || 0.14, x, y, z, [0, 0, Math.PI / 2], 16);
    b.cyl('#b9acd6', r * 0.45, r * 0.45, (w || 0.14) + 0.03, x, y, z, [0, 0, Math.PI / 2], 10);
  }

  var FICHAS = {
    'huaco-erotico': function (b) {
      var clay = '#a5502c', skin = '#b9643a';
      b.cyl(clay, 0.5, 0.56, 0.2, 0, 0.1, 0, null, 20);
      b.ball(PAPER, 0.46, 0, 0.5, 0, [1, 0.95, 0.92]);
      b.cyl(clay, 0.475, 0.475, 0.07, 0, 0.42, 0, null, 20);
      [-1, 1].forEach(function (s) {
        b.ball(skin, 0.15, s * 0.42, 0.52, 0.14, [0.8, 1.5, 0.9]);
        b.ball(skin, 0.11, s * 0.24, 0.38, 0.4);
        b.cyl(GOLD, 0.12, 0.12, 0.06, s * 0.33, 1.06, 0.06, [0, 0, Math.PI / 2]);
      });
      b.ball(skin, 0.3, 0, 1.06, 0.02, [1, 1.05, 0.95]);
      b.cyl(PAPER, 0.33, 0.3, 0.16, 0, 1.3, 0, null, 18);
      b.cyl(GOLD, 0.35, 0.35, 0.05, 0, 1.24, 0, null, 18);
      b.add(b.half(0.36), PAPER, 0, 1.36, 0, null, [1, 1, 0.5]);
      b.add(b.half(0.22), clay, 0, 1.36, 0.1, null, [1, 1, 0.5]);
      eyes(b, 0.11, 1.1, 0.25, 0.06);
      b.cone(clay, 0.045, 0.12, 0, 1.03, 0.32, [Math.PI / 2, 0, 0], 6);
      b.box(INK, 0.15, 0.03, 0.03, 0, 0.93, 0.29);
    },
    'cabeza-clava': function (b) {
      var stone = '#a7a1b8', dark = '#8a84a0';
      b.box(stone, 0.96, 0.92, 0.8, 0, 0.62, 0);
      b.box(stone, 0.8, 1.1, 0.7, 0, 0.64, 0);
      b.box(dark, 0.62, 0.14, 0.84, 0, 0.09, 0);
      b.box(dark, 0.34, 0.34, 0.5, 0, 0.66, -0.55);
      b.box(dark, 0.9, 0.1, 0.12, 0, 0.98, 0.4);
      [-1, 1].forEach(function (s) {
        b.cyl(PAPER, 0.17, 0.17, 0.08, s * 0.23, 0.8, 0.41, [Math.PI / 2, 0, 0], 18);
        b.cyl(INK, 0.09, 0.09, 0.1, s * 0.23, 0.8, 0.42, [Math.PI / 2, 0, 0], 14);
        b.box(dark, 0.1, 0.3, 0.2, s * 0.52, 0.72, 0.05);
      });
      b.cone(dark, 0.14, 0.32, 0, 0.66, 0.46, [0.25, Math.PI / 4, 0], 4);
      b.box(INK, 0.66, 0.24, 0.06, 0, 0.33, 0.4);
      for (var i = -2; i <= 2; i++) {
        b.cone(PAPER, 0.065, 0.13, i * 0.125, 0.39, 0.44, [Math.PI, 0, 0], 5);
        b.cone(PAPER, 0.065, 0.13, i * 0.125 + 0.03, 0.27, 0.44, null, 5);
      }
    },
    'mototaxi': function (b) {
      wheel(b, 0.23, 0, 0.23, 0.68); wheel(b, 0.23, -0.4, 0.23, -0.4); wheel(b, 0.23, 0.4, 0.23, -0.4);
      b.box(EMBER, 0.8, 0.34, 0.8, 0, 0.45, -0.32);
      b.box(BLUE, 0.84, 0.1, 0.84, 0, 0.32, -0.32);
      b.box('#3f63c9', 0.76, 0.5, 0.06, 0, 0.8, -0.7);
      [-1, 1].forEach(function (s) {
        b.box(PAPER, 0.05, 0.62, 0.05, s * 0.36, 0.88, 0.04);
        b.box(PAPER, 0.05, 0.62, 0.05, s * 0.36, 0.88, -0.66);
        b.box(INK, 0.06, 0.05, 0.05, s * 0.24, 0.86, 0.5);
      });
      b.box(EMBER, 0.92, 0.1, 0.96, 0, 1.2, -0.3);
      b.box(GOLD, 0.94, 0.05, 0.98, 0, 1.12, -0.3);
      b.box(INK, 0.4, 0.1, 0.34, 0, 0.62, 0.16);
      b.box(EMBER, 0.24, 0.2, 0.4, 0, 0.56, 0.36);
      b.cyl(INK, 0.035, 0.035, 0.66, 0, 0.56, 0.58, [-0.35, 0, 0], 8);
      b.box(INK, 0.5, 0.05, 0.05, 0, 0.86, 0.48);
      b.cyl(GOLD, 0.11, 0.09, 0.1, 0, 0.7, 0.62, [Math.PI / 2, 0, 0]);
      for (var i = -3; i <= 3; i++) b.cone(i % 2 ? GOLD : MINT, 0.05, 0.1, i * 0.13, 1.08, 0.19, [Math.PI, 0, 0], 4);
    },
    'combi': function (b) {
      wheel(b, 0.21, -0.4, 0.21, 0.42, 0.16); wheel(b, 0.21, 0.4, 0.21, 0.42, 0.16); wheel(b, 0.21, -0.4, 0.21, -0.44, 0.16); wheel(b, 0.21, 0.4, 0.21, -0.44, 0.16);
      b.box(PAPER, 0.88, 0.86, 1.42, 0, 0.68, 0);
      b.box(PAPER, 0.8, 0.1, 1.3, 0, 1.14, 0);
      b.box(EMBER, 0.9, 0.12, 1.44, 0, 0.56, 0);
      b.box(GOLD, 0.9, 0.08, 1.44, 0, 0.45, 0);
      b.box('#2f3f7a', 0.74, 0.34, 0.04, 0, 0.88, 0.71);
      b.box('#2f3f7a', 0.7, 0.3, 0.04, 0, 0.88, -0.71);
      b.box('#2f3f7a', 0.04, 0.3, 1.16, -0.44, 0.88, 0);
      b.box('#2f3f7a', 0.04, 0.3, 0.5, 0.44, 0.88, -0.36);
      b.box(INK, 0.04, 0.66, 0.38, 0.44, 0.68, 0.2);
      [-1, 1].forEach(function (s) { b.cyl('#ffe08a', 0.09, 0.09, 0.06, s * 0.3, 0.5, 0.72, [Math.PI / 2, 0, 0]); });
      b.box(EMBER, 0.6, 0.13, 0.06, 0, 1.22, 0.56);
      // el cobrador, colgado de la puerta
      b.box(MINT, 0.2, 0.3, 0.22, 0.56, 0.72, 0.2, [0, 0, -0.2]);
      b.ball('#b9643a', 0.12, 0.62, 0.98, 0.2);
      b.cyl(EMBER, 0.12, 0.13, 0.07, 0.63, 1.07, 0.2);
      b.cyl('#b9643a', 0.04, 0.04, 0.34, 0.72, 0.98, 0.3, [0.5, 0, -0.7], 6);
    },
    'llama': function (b) {
      var wool = '#f3e6cf', dark = '#d8c4a2';
      [[-0.17, 0.3], [0.17, 0.3], [-0.17, -0.3], [0.17, -0.3]].forEach(function (p) {
        b.cyl(wool, 0.085, 0.075, 0.46, p[0], 0.25, p[1], null, 8);
        b.cyl(INK, 0.08, 0.085, 0.07, p[0], 0.035, p[1], null, 8);
      });
      b.ball(wool, 0.4, 0, 0.68, -0.02, [0.8, 0.76, 1.25]);
      b.ball(dark, 0.12, 0, 0.8, -0.52);
      b.cyl(wool, 0.13, 0.19, 0.66, 0, 1.06, 0.36, [0.16, 0, 0], 10);
      b.ball(wool, 0.17, 0, 1.42, 0.46, [0.95, 0.95, 1.15]);
      b.ball(dark, 0.1, 0, 1.37, 0.64, [1, 0.8, 1]);
      [-1, 1].forEach(function (s) {
        b.cone(wool, 0.05, 0.22, s * 0.09, 1.64, 0.42, [0, 0, -s * 0.15], 6);
        b.ball(s < 0 ? EMBER : MINT, 0.065, s * 0.13, 1.74, 0.42);
        b.ball(INK, 0.032, s * 0.125, 1.46, 0.58);
      });
      [[EMBER, 0.26], [GOLD, 0.13], [MINT, 0], [GOLD, -0.13], [EMBER, -0.26]].forEach(function (c) { b.cyl(c[0], 0.345, 0.345, 0.12, 0, 0.7, c[1], [Math.PI / 2, 0, 0], 16); });
      b.cyl(EMBER, 0.165, 0.18, 0.07, 0, 1.0, 0.35, [0.16, 0, 0], 10);
    },
    'carretilla': function (b) {
      var iron = '#8f87b8', dark = '#6d6596';
      b.box(iron, 0.76, 0.36, 1.0, 0, 0.66, 0);
      b.box(dark, 0.86, 0.09, 1.1, 0, 0.86, 0);
      b.box(INK, 0.7, 0.04, 0.94, 0, 0.92, 0);
      b.box(GOLD, 0.3, 0.2, 0.04, 0, 0.66, 0.51);
      [-1, 1].forEach(function (s) {
        b.ring(PAPER, 0.27, 0.045, s * 0.44, 0.3, -0.12, [0, Math.PI / 2, 0]);
        b.box(PAPER, 0.03, 0.52, 0.04, s * 0.44, 0.3, -0.12); b.box(PAPER, 0.03, 0.04, 0.52, s * 0.44, 0.3, -0.12);
        b.box(dark, 0.06, 0.48, 0.06, s * 0.3, 0.24, 0.4);
        b.cyl(dark, 0.03, 0.03, 0.5, s * 0.3, 0.82, -0.68, [Math.PI / 2 - 0.3, 0, 0], 6);
      });
      for (var i = -2; i <= 2; i++) {
        b.cyl('#e8d3a4', 0.014, 0.014, 0.8, i * 0.14, 0.98, 0, [Math.PI / 2, 0, 0], 5);
        for (var k = -1; k <= 1; k++) b.box(k ? '#8c3a24' : '#b5502f', 0.1, 0.09, 0.14, i * 0.14, 0.98, k * 0.18 + 0.04);
      }
      b.cyl(PAPER, 0.025, 0.025, 0.9, 0.26, 1.3, -0.4, null, 6);
      b.cone(EMBER, 0.62, 0.26, 0.1, 1.78, -0.16, null, 8);
      b.cone(GOLD, 0.34, 0.16, 0.1, 1.87, -0.16, null, 8);
    },
    'rata-con-terno': function (b) {
      var fur = '#8d879f', suit = '#2b2350';
      [-1, 1].forEach(function (s) {
        b.box(INK, 0.2, 0.09, 0.3, s * 0.15, 0.045, 0.06);
        b.cyl(suit, 0.12, 0.12, 0.26, s * 0.15, 0.2, 0, null, 8);
        b.cyl(suit, 0.075, 0.085, 0.42, s * 0.36, 0.56, 0.08, [-0.3, 0, s * 0.35], 8);
        b.ball(fur, 0.085, s * 0.43, 0.36, 0.15);
        b.cyl(fur, 0.19, 0.19, 0.07, s * 0.25, 1.38, -0.02, [Math.PI / 2, 0, 0], 16);
        b.cyl('#ffa7bb', 0.125, 0.125, 0.09, s * 0.25, 1.38, 0, [Math.PI / 2, 0, 0], 16);
      });
      b.cyl(suit, 0.24, 0.36, 0.56, 0, 0.55, 0, null, 14);
      b.box(PAPER, 0.2, 0.3, 0.06, 0, 0.68, 0.24, [-0.18, 0, 0]);
      b.box(EMBER, 0.07, 0.3, 0.07, 0, 0.65, 0.27, [-0.18, 0, 0]);
      // banda presidencial
      b.box(EMBER, 0.09, 0.76, 0.03, -0.03, 0.58, 0.32, [-0.2, 0, 0.75]); b.box('#ffffff', 0.05, 0.76, 0.045, -0.03, 0.58, 0.32, [-0.2, 0, 0.75]);
      b.ball(fur, 0.29, 0, 1.1, 0.02);
      b.cone(fur, 0.18, 0.36, 0, 1.03, 0.34, [Math.PI / 2, 0, 0], 12);
      b.ball(INK, 0.06, 0, 1.03, 0.54);
      eyes(b, 0.11, 1.18, 0.24, 0.065);
      b.box('#ffffff', 0.09, 0.09, 0.03, 0, 0.9, 0.38);
      b.ring('#ffa7bb', 0.24, 0.04, 0.12, 0.3, -0.42, [0.4, 0.5, 0]);
      b.box('#8a5a24', 0.34, 0.26, 0.1, 0.5, 0.24, 0.18); b.box(MINT, 0.2, 0.09, 0.05, 0.5, 0.41, 0.18); b.box(GOLD, 0.07, 0.06, 0.13, 0.5, 0.26, 0.18);
    },
    'cuy-con-chullo': function (b) {
      var fur = '#a8652f';
      b.ball(fur, 0.52, 0, 0.56, 0, [1, 0.98, 0.95]);
      b.ball(PAPER, 0.36, 0, 0.46, 0.2, [0.95, 1, 0.98]);
      [-1, 1].forEach(function (s) {
        b.ball('#ffa7bb', 0.12, s * 0.22, 0.06, 0.26, [1, 0.6, 1.4]);
        b.ball(fur, 0.12, s * 0.42, 0.46, 0.3, [0.8, 1.2, 0.9]);
        b.cone(EMBER, 0.15, 0.36, s * 0.46, 0.68, 0.06, [Math.PI, 0, s * 0.12], 8);
        b.ball(GOLD, 0.06, s * 0.48, 0.46, 0.08);
        b.ball(PAPER, 0.15, s * 0.13, 0.7, 0.4, [1, 0.85, 0.7]);
      });
      eyes(b, 0.19, 0.84, 0.4, 0.075);
      b.ball('#ff8fa3', 0.055, 0, 0.77, 0.52);
      b.box('#ffffff', 0.1, 0.1, 0.04, 0, 0.59, 0.51);
      b.cyl(EMBER, 0.46, 0.5, 0.16, 0, 0.98, 0, null, 18);
      b.cyl(GOLD, 0.43, 0.46, 0.08, 0, 1.09, 0, null, 18);
      b.cyl(MINT, 0.34, 0.43, 0.14, 0, 1.2, 0, null, 18);
      b.cyl(GOLD, 0.29, 0.34, 0.07, 0, 1.3, 0, null, 18);
      b.cone(EMBER, 0.29, 0.32, 0, 1.48, 0, null, 18);
      b.ball(GOLD, 0.11, 0, 1.67, 0);
    }
  };

  function ficha(THREE, id) {
    var b = builder(THREE);
    b.half = function (r) { return new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); };
    FICHAS[id](b);
    return b.geometry();
  }

  /* ==========================================================================
     PAISAJE: piezas sueltas que tablero3d.js reparte por la isla
     ========================================================================== */
  var DECOR = {
    palmera: function (b, x, y, z, s, t) {
      for (var i = 0; i < 4; i++) b.cyl(i % 2 ? '#a8743c' : '#8f5f2e', 0.09 * s, 0.12 * s, 0.5 * s, x + i * i * 0.03 * s * Math.cos(t), y + (0.25 + i * 0.46) * s, z + i * i * 0.03 * s * Math.sin(t), null, 7);
      var tx = x + 0.3 * s * Math.cos(t), tz = z + 0.3 * s * Math.sin(t);
      for (var k = 0; k < 7; k++) {
        var a = t + k * Math.PI * 2 / 7;
        b.add(b.leaf(1.1 * s, 0.26 * s), k % 2 ? '#2fae6b' : '#249a5c', tx, y + 1.95 * s, tz, [0, -a, -0.35]);
      }
      b.ball('#8a5a24', 0.1 * s, tx + 0.1 * s, y + 1.86 * s, tz);
    },
    arbol: function (b, x, y, z, s, t) {
      b.cyl('#7a4b26', 0.09 * s, 0.14 * s, 0.7 * s, x, y + 0.35 * s, z, null, 6);
      b.rock(t % 2 ? '#1f8f57' : '#27a566', 0.62 * s, x, y + 1.05 * s, z, [1, 0.9, 1], [0, t, 0]);
      b.rock('#38b877', 0.42 * s, x + 0.2 * s, y + 1.5 * s, z, null, [t, 0, 0]);
    },
    nevado: function (b, x, y, z, s, t) {
      b.cone('#5b4a86', 1.7 * s, 3.4 * s, x, y + 1.7 * s, z, [0, t, 0], 6);
      b.cone('#f3f0fb', 0.76 * s, 1.52 * s, x, y + 2.66 * s, z, [0, t, 0], 6);
    },
    cactus: function (b, x, y, z, s) {
      b.cyl('#3a9a63', 0.13 * s, 0.15 * s, 1 * s, x, y + 0.5 * s, z, null, 7);
      b.cyl('#3a9a63', 0.08 * s, 0.09 * s, 0.42 * s, x + 0.24 * s, y + 0.68 * s, z, null, 6);
      b.box('#3a9a63', 0.24 * s, 0.13 * s, 0.13 * s, x + 0.14 * s, y + 0.5 * s, z);
      b.ball(EMBER, 0.08 * s, x, y + 1.04 * s, z);
    },
    casa: function (b, x, y, z, s, t) {
      b.box('#d99a5b', 1 * s, 0.7 * s, 0.8 * s, x, y + 0.35 * s, z, [0, t, 0]);
      b.cone('#b5432f', 0.86 * s, 0.5 * s, x, y + 0.95 * s, z, [0, t + Math.PI / 4, 0], 4);
      b.box(INK, 0.24 * s, 0.4 * s, 0.84 * s, x, y + 0.2 * s, z, [0, t, 0]);
    },
    // toldo a rayas: marca las dos casillas de la bodega
    bodega: function (b, x, y, z, t) {
      b.box('#8a5a24', 1.5, 0.95, 1, x, y + 0.48, z, [0, t, 0]);
      b.box(PAPER, 1.6, 0.12, 1.1, x, y + 1.0, z, [0, t, 0]);
      for (var i = 0; i < 6; i++) {
        var o = (i - 2.5) * 0.26, c = Math.cos(t), n = Math.sin(t);
        b.box(i % 2 ? PAPER : EMBER, 0.26, 0.05, 0.6, x + o * c + 0.72 * n, y + 0.88, z - o * n + 0.72 * c, [0.35 * Math.cos(t), t, 0]);
      }
      b.box(GOLD, 0.9, 0.34, 0.08, x + 0.2 * Math.sin(t), y + 1.24, z + 0.2 * Math.cos(t), [0, t, 0]);
    },
    sombrilla: function (b, x, y, z, s, t) {
      b.cyl(PAPER, 0.03 * s, 0.03 * s, 1.1 * s, x, y + 0.55 * s, z, [0, 0, 0.1], 6);
      b.cone(t % 2 ? EMBER : BLUE, 0.66 * s, 0.34 * s, x - 0.05, y + 1.16 * s, z, [0, t, 0.1], 8);
      b.box(t % 2 ? GOLD : MINT, 0.42 * s, 0.05, 0.9 * s, x + 0.7 * s, y + 0.05, z, [0, t, 0]);
    },
    caballito: function (b, x, y, z, s, t) { // caballito de totora
      b.add(b.leaf(1.7 * s, 0.4 * s), '#e0b45a', x - 0.7 * s * Math.cos(t), y + 0.05, z + 0.7 * s * Math.sin(t), [0, t, 0.12]);
      b.cone('#cf9f43', 0.16 * s, 0.9 * s, x + 0.9 * s * Math.cos(t), y + 0.42 * s, z - 0.9 * s * Math.sin(t), [0, t, -0.6], 7);
    },
    // --- Vuelta al Perú ---
    casona: function (b, x, y, z, c, h) {
      b.box(c, 1.05, h, 0.95, x, y + h / 2, z);
      b.box(PAPER, 1.16, 0.1, 1.06, x, y + h, z);
      [-0.26, 0.26].forEach(function (o) {
        b.box('#ffe9b0', 0.24, 0.3, 0.03, x + o, y + 0.3, z + 0.48); b.box('#6b3f22', 0.3, 0.26, 0.16, x + o, y + h - 0.32, z + 0.54);
        b.box('#ffe9b0', 0.03, 0.3, 0.24, x + 0.53, y + 0.3, z + o); b.box('#6b3f22', 0.16, 0.26, 0.3, x + 0.59, y + h - 0.32, z + o);
      });
    },
    faro: function (b, x, y, z) {
      for (var i = 0; i < 5; i++) b.cyl(i % 2 ? '#3b74d8' : PAPER, 0.3 - i * 0.03, 0.33 - i * 0.03, 0.42, x, y + 0.21 + i * 0.42, z, null, 12);
      b.cyl(INK, 0.28, 0.28, 0.07, x, y + 2.12, z, null, 12); b.cyl('#ffe08a', 0.15, 0.15, 0.3, x, y + 2.3, z, null, 10); b.cone('#3b74d8', 0.24, 0.24, x, y + 2.56, z);
    },
    chanchan: function (b, x, y, z) { // muros de adobe con almenas
      var c = '#c98b57', d = '#b87a48';
      [[2.5, 0, -0.85], [2.5, 0, 0.85]].forEach(function (w) { b.box(c, w[0], 0.55, 0.16, x + w[1], y + 0.24, z + w[2]); for (var i = 0; i < 6; i++) b.box(d, 0.2, 0.18, 0.18, x - 1.05 + i * 0.42, y + 0.58, z + w[2]); });
      [-1.17, 1.17].forEach(function (o) { b.box(c, 0.16, 0.55, 1.55, x + o, y + 0.24, z); [-0.45, 0, 0.45].forEach(function (k) { b.box(d, 0.18, 0.18, 0.2, x + o, y + 0.58, z + k); }); });
      [[1.2, 0.26], [0.7, 0.5]].forEach(function (w, i) { b.box(i % 2 ? c : d, w[0], 0.3, w[0] * 0.75, x, y + w[1] - 0.12, z); });
    },
    andenes: function (b, x, y, z) {
      for (var i = 0; i < 4; i++) { b.cyl(i % 2 ? '#a89cb8' : '#94879f', 1.6 - i * 0.33, 1.68 - i * 0.33, 0.36, x, y + 0.1 + i * 0.34, z, null, 18); b.cyl('#4fb866', 1.54 - i * 0.33, 1.54 - i * 0.33, 0.05, x, y + 0.3 + i * 0.34, z, null, 18); }
      b.cone('#3d9a5c', 0.6, 1.7, x - 0.35, y + 2.1, z + 0.1, [0, 0.5, 0.08], 6);
      [[0.3, 0.1], [0.12, 0.42]].forEach(function (q) { b.box('#cfc4dc', 0.3, 0.26, 0.24, x + q[0], y + 1.44, z + q[1]); });
    },
    maloca: function (b, x, y, z) {
      b.cyl('#c98b57', 0.62, 0.62, 0.5, x, y + 0.25, z, null, 12); b.cone('#a8743c', 0.95, 0.95, x, y + 0.95, z, null, 10); b.cone('#c79452', 0.5, 0.5, x, y + 1.24, z, null, 10);
      b.box(INK, 0.28, 0.4, 0.1, x, y + 0.2, z + 0.6); b.box(INK, 0.1, 0.4, 0.28, x + 0.6, y + 0.2, z);
    },
    huascaran: function (b, x, y, z) {
      [[-0.4, -0.1, 1.75, 3.7, 0.3], [0.95, 0.15, 1.3, 2.7, 1]].forEach(function (q) {
        b.cone('#6a5a9e', q[2], q[3], x + q[0], y + q[3] / 2 - 0.3, z + q[1], [0, q[4], 0], 7);
        b.cone('#f6f4ff', q[2] * 0.56, q[3] * 0.56, x + q[0], y + q[3] * 0.72 - 0.28, z + q[1], [0, q[4], 0], 7);
      });
      b.rock('#7a6aae', 0.7, x + 2, y + 0.1, z - 0.4); b.rock('#e9e6f8', 0.45, x - 1.9, y + 0.2, z - 0.5);
    },
    // andenes en forma de chakana, al centro de la isla
    chakana: function (b, x, y, z) {
      var tones = ['#7a5aa8', '#8d6bbd', '#a47fd3', '#bd98e6'];
      for (var i = 0; i < 4; i++) {
        var w = 3.5 - i * 0.78, h = 0.42, yy = y + h * (i + 0.5);
        b.box(tones[i], w * 2, h, w * 0.72, x, yy, z);
        b.box(tones[i], w * 0.72, h, w * 2, x, yy + 0.002, z);
        b.box(tones[i], w * 1.42, h, w * 1.42, x, yy + 0.001, z);
        b.box('#38b877', w * 1.34, 0.05, w * 1.34, x, y + h * (i + 1), z);
      }
      b.cyl(GOLD, 0.62, 0.74, 0.2, x, y + 1.8, z, null, 20);
    }
  };

  function decor(THREE) {
    var b = builder(THREE);
    b.leaf = function (len, w) { // hoja: rombo alargado que nace en el origen
      var g = new THREE.ConeGeometry(w, len, 4);
      g.rotateZ(-Math.PI / 2); g.translate(len / 2, 0, 0); g.scale(1, 0.25, 1);
      return g;
    };
    Object.keys(DECOR).forEach(function (k) { b[k] = DECOR[k].bind(null, b); });
    return b;
  }

  // El vaso que se compra: dorado y con espuma
  function vaso(THREE) {
    var b = builder(THREE);
    b.cyl(GOLD, 0.44, 0.32, 0.86, 0, 0, 0, null, 18);
    b.cyl('#ffe08a', 0.47, 0.45, 0.1, 0, 0.42, 0, null, 18);
    b.cyl(PAPER, 0.4, 0.4, 0.06, 0, 0.48, 0, null, 18);
    [[0, 0, 0.17], [0.2, 0.08, 0.13], [-0.19, 0.1, 0.14], [0.03, -0.2, 0.13], [-0.05, 0.22, 0.12]].forEach(function (p) { b.ball('#ffffff', p[2], p[0], 0.53, p[1]); });
    b.cyl('#a86a00', 0.33, 0.33, 0.08, 0, -0.43, 0, null, 18);
    return b.geometry();
  }

  window.TinkiFichas3D = { ficha: ficha, decor: decor, vaso: vaso };
})();
