// ============================================================
// Carrera de combis · Tinki Party
// Acelerar y frenar por una avenida con paraderos, baches y semáforos.
// - Cada celular calcula su propia combi: responde al instante.
//   Manda su posición unas 4 veces por segundo y el anfitrión la reparte.
// - Los semáforos dependen del reloj de la carrera: son iguales para todos.
// ============================================================
(function () {
  'use strict';

  var LEN = 800, LIMIT = 80000, SEND_MS = 240, TOP = 27, BOOST = 42;
  var CYCLE = 6400, GREEN = 3700; // semáforo
  // Mismo recorrido siempre: se aprende y se mejora
  var TRACK = [
    { k: 'bache', at: 95 }, { k: 'paradero', at: 170, to: 192 }, { k: 'luz', at: 270 }, { k: 'bache', at: 335 },
    { k: 'paradero', at: 410, to: 432 }, { k: 'bache', at: 505 }, { k: 'luz', at: 565 }, { k: 'paradero', at: 640, to: 662 }, { k: 'bache', at: 725 }
  ];
  function red(i, t) { return (t + i * 2300) % CYCLE > GREEN; }
  var mine = null; // en este aparato, tu combi se dibuja sin esperar a la sala

  // Un paso de tu combi. s: { p, v, boost, hold, done: {} }; devuelve el aviso, si hubo
  function drive(s, dt, gas, brake, t) {
    if (s.hold > 0) { s.hold -= dt; s.v = 0; if (s.hold <= 0 && s.lift) { s.lift = false; s.boost = 4.6; return 'go'; } return null; }
    var top = s.boost > 0 ? BOOST : TOP, was = s.p, say = null;
    s.boost = Math.max(0, s.boost - dt);
    if (brake) s.v -= 34 * dt; else if (gas) s.v += (s.v > top ? -16 : s.boost > 0 ? 26 : 11) * dt; else s.v -= 5 * dt;
    s.v = Math.max(0, Math.min(BOOST, s.v));
    s.p += s.v * dt;
    TRACK.forEach(function (o, i) {
      if (s.done[i]) return;
      if (o.k === 'paradero') {
        if (s.p >= o.at && s.p <= o.to && s.v < 0.8) { s.done[i] = 1; s.hold = 0.9; s.lift = true; say = 'sube'; }
        else if (s.p > o.to) { s.done[i] = 1; s.v = 0; s.hold = 1.2; s.boost = 0; say = 'pasaste'; }
      } else if (was < o.at && s.p >= o.at) {
        s.done[i] = 1;
        if (o.k === 'bache' && s.v > 15) { s.v = 3; s.boost = 0; say = 'bache'; }
        if (o.k === 'luz' && red(i, t)) { s.v = 0; s.hold = 2.2; s.boost = 0; say = 'papeleta'; }
      }
    });
    return say;
  }
  function fresh() { return { p: 0, v: 0, boost: 0, hold: 0, done: {} }; }
  function order(d, names) {
    return names.slice().sort(function (a, b) { var x = d.fin[a] || Infinity, y = d.fin[b] || Infinity; return x === y ? (d.cars[b] || [0])[0] - (d.cars[a] || [0])[0] : x - y; });
  }

  var SAY = { sube: '¡Sube, sube! Un segundito', go: '¡Lleno! Sale con impulso', pasaste: 'Te pasaste: el cobrador baja a llamar', bache: '¡Bache! Frena antes', papeleta: '¡Papeleta! Pasaste en rojo' };

  window.TinkiMg.add({
    id: 'combis', name: 'Carrera de combis', online: true, drive: drive, fresh: fresh, TRACK: TRACK, red: red, LEN: LEN,
    rules: 'Dos botones: acelerar y frenar. Para dentro de los 3 paraderos y sales con impulso. Frena en los baches y no pases en rojo. La primera gana 10 soles y la última toma. Con 4 combis o más también cobran la segunda (5) y la tercera (2).',

    setup: function (a) {
      var d = a.d; d.cars = {}; d.fin = {}; d.seen = {};
      a.players.forEach(function (n) { d.cars[n] = [0, 0]; });
      a.publish();
    },
    start: function (a) {
      var d = a.d, last = a.now();
      a.every(SEND_MS, function () {
        var now = a.now(), dt = (now - last) / 1000; last = now;
        a.players.forEach(function (n) { // la de quien se fue sigue sola, despacio
          if (d.fin[n] || (a.online(n) && now - (d.seen[n] || 0) < 5000)) return;
          var c = d.cars[n]; c[1] = 13; c[0] += 13 * dt;
          if (c[0] >= LEN) finish(a, n, now);
        });
        if (a.over) return;
        if (now > LIMIT || (d.closing && now > d.closing)) { close(a); return; }
        a.publish();
      });
    },
    pub: function (d) {
      var cars = {};
      Object.keys(d.cars).forEach(function (n) { cars[n] = [+d.cars[n][0].toFixed(1), +d.cars[n][1].toFixed(1)]; });
      return { cars: cars, fin: d.fin, end: d.closing || null };
    },
    act: function (a, team, v) {
      var d = a.d, c = d.cars[team], now = a.now();
      if (d.fin[team] || !(v.p >= 0)) return false;
      // nadie avanza más de lo que da el motor
      c[0] = Math.max(c[0], Math.min(LEN, +v.p, now / 1000 * BOOST)); c[1] = Math.max(0, Math.min(BOOST, +v.v || 0));
      d.seen[team] = now;
      if (v.fin && c[0] >= LEN - 1) finish(a, team, Math.max(LEN / BOOST * 1000, Math.min(now, +v.fin)));
      return false; // el reloj del anfitrión reparte todas juntas
    },

    pad: function (c) {
      var road = c.el.appendChild(c.make('canvas', 'combi__road')), msg = c.el.appendChild(c.make('p', 'mgx__msg')), g = road.getContext('2d');
      road.setAttribute('aria-hidden', 'true'); msg.setAttribute('aria-live', 'polite');
      var keys = c.el.appendChild(c.make('div', 'hua__keys combi__keys')), press = { gas: false, brake: false };
      var x = null, s = fresh(), last = 0, sent = 0, raf = 0, color = '#f4b93f', note = '', noteAt = 0, done = false, prev = 0;
      function button(id, text, cls) {
        var b = keys.appendChild(c.make('button', 'mgx-big ' + cls, text));
        b.type = 'button';
        var on = function (v) { return function (e) { if (e.type === 'pointerdown') { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) {} } press[id] = v; b.classList.toggle('is-down', v); }; };
        b.addEventListener('pointerdown', on(true)); b.addEventListener('pointerup', on(false)); b.addEventListener('pointercancel', on(false));
        b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        return b;
      }
      var buttons = [button('brake', 'Frenar', 'combi__brake'), button('gas', 'Acelerar', '')];
      function key(e) {
        var id = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 'gas' : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? 'brake' : null;
        if (!id) return;
        e.preventDefault(); press[id] = e.type === 'keydown'; buttons[id === 'gas' ? 1 : 0].classList.toggle('is-down', press[id]);
      }
      document.addEventListener('keydown', key); document.addEventListener('keyup', key);
      function tell(k) { note = SAY[k]; noteAt = performance.now(); c.buzz(k === 'go' ? [30, 30, 30] : k === 'sube' ? 40 : [90, 50, 120]); }
      function send(now, fin) { sent = now; var v = { p: +s.p.toFixed(1), v: +s.v.toFixed(1) }; if (fin) v.fin = Math.round(fin); c.act(v); }
      function text() {
        if (done) return place(x) + '. ¡Llegaste!';
        if (note && performance.now() - noteAt < 1700) return note;
        for (var i = 0; i < TRACK.length; i++) {
          var o = TRACK[i], far = o.at - s.p;
          if (s.done[i] || far > 75) continue;
          if (o.k === 'paradero') return far > 0 ? 'Paradero a ' + Math.round(far) + ' m: para adentro' : '¡Para aquí!';
          if (o.k === 'bache') return s.v > 15 ? '¡Bache! Frena' : 'Bache: pasa despacio';
          return red(i, c.clock()) ? 'Semáforo en rojo' : 'Semáforo en verde';
        }
        return 'Vas ' + place(x);
      }
      function place(x) { var n = order({ fin: x.fin, cars: x.cars }, Object.keys(x.cars)).indexOf(c.me) + 1; return n + '.º de ' + Object.keys(x.cars).length; }
      function loop(now) {
        raf = requestAnimationFrame(loop);
        var dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
        if (!x) return;
        var t = c.clock();
        if (c.playing() && !done) {
          for (var left = dt; left > 0; left -= 0.02) { var say = drive(s, Math.min(0.02, left), press.gas, press.brake, t); if (say) tell(say); }
          if (s.p >= LEN) { done = true; send(now, t); c.buzz([60, 40, 60, 40, 200]); buttons.forEach(function (b) { b.disabled = true; }); }
          else if (now - sent > SEND_MS) send(now);
        }
        mine = { who: c.me, p: s.p, v: done ? 0 : s.v, boost: s.boost > 0 };
        var words = c.playing() ? text() : 'Toca Acelerar cuando diga ¡Ya!';
        if (msg.textContent !== words) msg.textContent = words;
        if (road.offsetParent) paint(t);
      }
      // Tu tramo de avenida: lo que viene en los próximos 110 metros
      function paint(t) {
        var ratio = Math.min(2, window.devicePixelRatio || 1), w = road.clientWidth, h = road.clientHeight;
        if (road.width !== Math.round(w * ratio)) { road.width = Math.round(w * ratio); road.height = Math.round(h * ratio); }
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        var X = function (p) { return w * 0.18 + (p - s.p) * w / 135; }, top = h * 0.34, base = h * 0.86;
        g.fillStyle = '#ff9e6d'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#7a4b6e'; for (var i = Math.floor(s.p / 40) - 1; i < s.p / 40 + 5; i++) g.fillRect(X(i * 40) , top - 26 - (i * 7 % 4 + 4) % 4 * 8, w / 5, 90);
        g.fillStyle = '#3b3350'; g.fillRect(0, top, w, base - top + h);
        g.fillStyle = '#f6f0e4'; for (i = Math.floor(s.p / 12) - 2; i < s.p / 12 + 11; i++) g.fillRect(X(i * 12), (top + base) / 2 + h * 0.1, w * 0.045, 5);
        g.font = '800 15px "Bricolage Grotesque", system-ui, sans-serif'; g.textAlign = 'center';
        TRACK.forEach(function (o, n) {
          var a = X(o.at);
          if (a > w + 80 || a < -200) return;
          if (o.k === 'paradero') {
            var b = X(o.to);
            g.fillStyle = s.done[n] ? 'rgba(56,217,150,.25)' : '#38d996'; g.fillRect(a, top, b - a, h);
            g.fillStyle = '#241a3d'; g.fillText('PARA', (a + b) / 2, top + 20);
          } else if (o.k === 'bache') { g.fillStyle = '#17101f'; g.beginPath(); g.ellipse(a, (top + base) / 2 + h * 0.16, w * 0.045, h * 0.07, 0, 0, 7); g.fill(); }
          else {
            g.fillStyle = '#f6f0e4'; g.fillRect(a - 2, top, 5, h); g.fillStyle = '#241a3d'; g.fillRect(a - 13, top - 48, 27, 50);
            var r = red(n, t); g.fillStyle = r ? '#ff4d6d' : '#5a2a3c'; g.beginPath(); g.arc(a, top - 35, 9, 0, 7); g.fill(); g.fillStyle = r ? '#1f4a3a' : '#38d996'; g.beginPath(); g.arc(a, top - 12, 9, 0, 7); g.fill();
          }
        });
        var f = X(LEN); if (f < w + 60) for (i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#241a3d' : '#f6f0e4'; g.fillRect(f + (i % 2) * 8, top + Math.floor(i / 2) * 14, 8, 14); g.fillStyle = i % 2 ? '#f6f0e4' : '#241a3d'; g.fillRect(f + 8 - (i % 2) * 8, top + Math.floor(i / 2) * 14, 8, 14); }
        var cx = w * 0.18, cw = Math.max(64, w * 0.17), ch = cw * 0.5, cy = base - ch - 8 + (s.v > 1 ? Math.sin(t / 45) * 1.5 : 0);
        if (s.boost > 0) { g.fillStyle = '#ffd34d'; for (i = 0; i < 3; i++) g.fillRect(cx - cw - 26 + i * 4, cy + 6 + i * 11, 22, 5); }
        g.fillStyle = color; g.strokeStyle = '#241a3d'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - cw, cy); g.lineTo(cx - cw * 0.16, cy); g.lineTo(cx, cy + ch * 0.5); g.lineTo(cx, cy + ch); g.lineTo(cx - cw, cy + ch); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#cfe8ff'; for (i = 0; i < 3; i++) g.fillRect(cx - cw * 0.9 + i * cw * 0.25, cy + 6, cw * 0.18, ch * 0.34);
        g.fillStyle = '#241a3d'; [0.78, 0.2].forEach(function (k) { g.beginPath(); g.arc(cx - cw * k, cy + ch, ch * 0.24, 0, 7); g.fill(); });
        g.textAlign = 'right'; g.fillStyle = '#fff6e2'; g.strokeStyle = '#241a3d'; g.lineWidth = 4; var kmh = Math.round(s.v * 2.2) + ' km/h'; g.strokeText(kmh, w - 12, 22); g.fillText(kmh, w - 12, 22);
        g.fillStyle = 'rgba(20,10,36,.6)'; g.fillRect(0, h - 7, w, 7); g.fillStyle = color; g.fillRect(0, h - 7, w * Math.min(1, s.p / LEN), 7);
      }
      raf = requestAnimationFrame(loop);
      return {
        update: function (nx, step) {
          if (!x) { // se volvió a armar el control a media carrera: sigue donde iba
            var tk = c.token(c.me); if (tk) color = window.TinkiParty.tokens[tk.token].color;
            var car = nx.cars[c.me]; if (car && car[0] > 0) { s.p = car[0]; s.v = car[1]; TRACK.forEach(function (o, i) { if (o.at < s.p) s.done[i] = 1; }); }
          }
          x = nx;
          if (x.fin[c.me]) done = true;
          buttons.forEach(function (b) { b.disabled = done || step === 'end'; });
        },
        destroy: function () { cancelAnimationFrame(raf); document.removeEventListener('keydown', key); document.removeEventListener('keyup', key); mine = null; }
      };
    },

    rows: function (x, players) {
      var list = order({ fin: x.fin, cars: x.cars }, players.map(function (p) { return p.name; }));
      return players.map(function (p) { return { name: p.name, value: x.cars[p.name][0] / LEN, text: x.fin[p.name] ? 'Llegó ' + (list.indexOf(p.name) + 1) + '.º' : (list.indexOf(p.name) + 1) + '.º' }; });
    },

    // Avenida vista de costado: la cámara sigue al grupo de adelante
    arena: function (k) {
      var T = k.THREE, sc = k.scene('#7d6bb0', '#ffc794', 20), cam = new T.PerspectiveCamera(36, 1, 0.5, 170), U = 0.42, LANE = 1.75, cars = {}, focus = 0, wide = 18, n = 0, ratio = 1, i;
      var b = k.decor(), L = LEN * U;
      b.box('#4a4460', L + 90, 0.4, 17, L / 2, -0.2, 0);
      b.box('#c9b8d8', L + 90, 0.5, 3, L / 2, -0.05, -10); b.box('#c9b8d8', L + 90, 0.5, 3, L / 2, -0.05, 10);
      for (i = 0; i < L / 4 + 14; i++) b.box('#f6f0e4', 1.7, 0.03, 0.14, i * 4 - 24, 0.02, 0);
      var paint = ['#ff9f43', '#5b8cff', '#38b877', '#f78fd0', '#f4b93f', '#ff6f61', '#8b7bd8'];
      for (i = 0; i < (L + 80) / 6.2; i++) { // casas y bodegas
        var hx = i * 6.2 - 34, hh = 4 + (i * 13 % 5) * 1.3;
        b.box(paint[i * 3 % 7], 5.8, hh, 5, hx, hh / 2, -14.6); b.box('#f6f0e4', 6, 0.3, 5.3, hx, hh + 0.1, -14.6);
        for (var w = 0; w < 2; w++) for (var f = 0; f < Math.floor(hh / 2.4); f++) b.box('#2b2146', 1.2, 1.1, 0.1, hx - 1.4 + w * 2.8, 1.6 + f * 2.2, -12.06);
        if (i % 3 === 0) b.box(i % 2 ? '#ff4d6d' : '#38d996', 4.4, 0.18, 1.5, hx, 2.7, -11.6, [0.25, 0, 0]);
        if (i % 4 === 1) { b.cyl('#6b4a2f', 0.14, 0.2, 2.2, hx + 3, 1.2, -9.6, null, 7); b.ball('#3f9c5e', 1.1, hx + 3, 2.9, -9.6); }
      }
      TRACK.forEach(function (o) {
        var x0 = o.at * U;
        if (o.k === 'paradero') {
          var x1 = o.to * U; b.box('#38d996', x1 - x0, 0.04, 15.4, (x0 + x1) / 2, 0.02, 0); b.box('#f6f0e4', 0.2, 0.05, 15.4, x0, 0.03, 0); b.box('#f6f0e4', 0.2, 0.05, 15.4, x1, 0.03, 0);
          b.box('#5b8cff', 5, 0.24, 2, (x0 + x1) / 2, 3.2, -9.8); [-2.2, 2.2].forEach(function (q) { b.cyl('#f6f0e4', 0.1, 0.1, 3.2, (x0 + x1) / 2 + q, 1.6, -10.4, null, 8); });
          for (i = 0; i < 4; i++) { b.cyl(paint[i], 0.24, 0.3, 0.9, (x0 + x1) / 2 - 1.5 + i, 0.7, -9.6, null, 9); b.ball('#c98a5b', 0.24, (x0 + x1) / 2 - 1.5 + i, 1.36, -9.6); }
        } else if (o.k === 'bache') for (i = 0; i < 8; i++) { b.cyl('#1d1626', 0.62, 0.62, 0.03, x0 + (i % 2) * 0.3, 0.03, (i - 3.5) * LANE, null, 11); b.ring('#6d6484', 0.64, 0.07, x0 + (i % 2) * 0.3, 0.04, (i - 3.5) * LANE, [Math.PI / 2, 0, 0]); }
        else { for (i = 0; i < 12; i++) b.box('#f6f0e4', 1.7, 0.03, 0.62, x0 + 1.3, 0.02, (i - 5.5) * 1.28); b.cyl('#241a3d', 0.11, 0.14, 5, x0, 2.5, -8.8, null, 8); b.box('#241a3d', 0.8, 2, 0.8, x0, 5.4, -8.8); }
      });
      for (i = 0; i < 40; i++) b.box(i % 2 ? '#241a3d' : '#f6f0e4', 0.7, 0.04, 0.72, L + (Math.floor(i / 20)) * 0.7, 0.03, (i % 20 - 9.5) * 0.74 , [0, 0, 0]);
      b.cyl('#ff4d6d', 0.2, 0.2, 7, L, 3.5, -8.7, null, 9); b.cyl('#ff4d6d', 0.2, 0.2, 7, L, 3.5, 8.7, null, 9); b.box('#ff4d6d', 0.3, 1.3, 17.6, L, 6.6, 0);
      var city = k.solid(b.geometry()); city.castShadow = false; city.frustumCulled = false; sc.add(city);
      var goal = k.label('META', { color: '#fff6e2', size: 1.5, order: 4 }); goal.position.set(L, 8.4, 0); sc.add(goal);
      var lamps = [];
      TRACK.forEach(function (o, idx) { if (o.k !== 'luz') return; var m = new T.Mesh(new T.SphereGeometry(0.62, 16, 12), new T.MeshBasicMaterial({ color: '#38d996' })); m.position.set(o.at * U, 5.6, -8.3); sc.add(m); lamps.push([m, idx]); });
      var crown = k.label('1.º', { bg: '#ffd34d', color: '#1a0f2e', size: 0.8, order: 9 }); sc.add(crown);

      function combi(p, i) {
        var color = window.TinkiParty.tokens[p.token].color, d = k.decor(), g = new T.Group();
        d.box(color, 3, 0.75, 1.25, 0, 0.75, 0); d.box('#f6f0e4', 2.6, 0.62, 1.16, -0.15, 1.4, 0); d.box(color, 2.7, 0.1, 1.24, -0.15, 1.75, 0);
        for (var w = 0; w < 3; w++) d.box('#2b3a5e', 0.6, 0.4, 1.2, -1 + w * 0.76, 1.42, 0);
        d.box('#2b3a5e', 0.08, 0.42, 1, 1.13, 1.42, 0); d.box('#ffd34d', 0.06, 0.2, 0.24, 1.51, 0.8, 0.4); d.box('#ffd34d', 0.06, 0.2, 0.24, 1.51, 0.8, -0.4);
        [[-0.95, 0.6], [0.95, 0.6], [-0.95, -0.6], [0.95, -0.6]].forEach(function (q) { d.cyl('#1d1626', 0.36, 0.36, 0.24, q[0], 0.36, q[1], [Math.PI / 2, 0, 0], 14); });
        g.body = k.solid(d.geometry()); g.add(g.body);
        var who = k.token(p, 0.62); who.position.set(-0.3, 1.8, 0); who.rotation.y = 0.9; g.add(who); g.tag = who.tag; g.tag.scale.multiplyScalar(2); g.tag.position.y = 2.7;
        g.z = (i - (n - 1) / 2) * LANE; g.position.set(0, 0, g.z); g.p = 0;
        sc.add(g); return g;
      }
      return {
        scene: sc, camera: cam,
        resize: function (w, h) { ratio = w / h; },
        update: function (x, dt, t, players, step) {
          n = players.length;
          var best = 0, min = LEN, lead = null;
          players.forEach(function (p, i) {
            var g = cars[p.name] || (cars[p.name] = combi(p, i)), c = x.cars[p.name], self = mine && mine.who === p.name;
            var v = x.fin[p.name] ? 0 : c[1], want = self ? mine.p : Math.min(LEN, c[0] + v * Math.min(0.5, Math.max(0, (t - x.t) / 1000)));
            if (x.fin[p.name]) want = LEN + 6 + 1.5 * order({ fin: x.fin, cars: x.cars }, players.map(function (q) { return q.name; })).indexOf(p.name);
            g.p += (want - g.p) * Math.min(1, dt * (self ? 30 : 9));
            g.position.x = g.p * U - 1.5;
            g.body.position.y = v > 1 ? Math.abs(Math.sin(t / 60 + i)) * 0.05 : 0;
            g.body.rotation.z += ((v - (g.v || 0)) * 0.012 - g.body.rotation.z) * Math.min(1, dt * 6); g.v = v;
            if (x.fin[p.name] && !g.fin) { g.fin = true; k.burst(g.position, 40); }
            if (g.p > best || !lead) { best = g.p; lead = g; }
            min = Math.min(min, g.p);
          });
          lamps.forEach(function (l) { l[0].material.color.set(red(l[1], t) ? '#ff4d6d' : '#38d996'); });
          crown.visible = step !== 'ready' && best > 4; if (lead) { crown.position.copy(lead.position); crown.position.y = 5.1; }
          // si el grupo se estira mucho, la cámara se queda con los de adelante (o con tu combi)
          var from = Math.max(min, best - 62), mid = (from + best) / 2 * U + 2.5, need = Math.max(16, (best - from) * U + 9);
          if (mine && mine.who && !players.every(function (p) { return p.name !== mine.who; })) { mid = mine.p * U + 4; need = 17; }
          focus += (mid - focus) * Math.min(1, dt * 4); wide += (need - wide) * Math.min(1, dt * 2);
          var z = Math.max(14 + n * 0.7, wide / 2 / Math.tan(18 * Math.PI / 180) / ratio);
          cam.position.set(focus - z * 0.18, z * 0.52, z); cam.lookAt(focus, 0.8, -1.5);
          if (sc.sun) { sc.sun.position.set(focus - 8, 18, 12); sc.sun.target.position.set(focus, 0, 0); }
        }
      };
    }
  });

  function finish(a, n, at) {
    var d = a.d;
    if (d.fin[n]) return;
    d.fin[n] = Math.round(at); d.cars[n] = [LEN, 0];
    var left = a.players.filter(function (q) { return !d.fin[q]; }).length;
    if (left === 0) { close(a); return; }
    if (left === 1 || !d.closing) d.closing = Math.min(d.closing || Infinity, a.now() + (left === 1 ? 7000 : 20000)); // no se espera por siempre a los últimos
  }
  function close(a) {
    var list = order(a.d, a.players), last = list[list.length - 1], prizes = (list.length >= 4 ? [10, 5, 2] : [10]);
    var soles = prizes.map(function (s, i) { return [list[i], s]; });
    a.finish('¡' + list[0] + ' llegó primero y gana 10 soles! ' + (soles.length > 1 ? list[1] + ' gana 5 y ' + list[2] + ', 2. ' : '') + last + ' quedó al final y toma.', { soles: soles, drinks: [[last, 1]] });
  }
})();
