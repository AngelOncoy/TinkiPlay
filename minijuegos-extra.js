// ============================================================
// Minijuegos sin mapa: Carrera de toques, Semáforo y Cañón de corchos.
//
// Cada uno corre en el anfitrión y expone lo mismo:
//   start(ids)            empieza una ronda
//   step(dt, ids)         avanza; devuelve el id ganador o null
//   act(id, msg)          acción de un jugador
//   state()               foto pública (se manda a los celulares)
//   me(id, players)       datos solo para ese celular
//   draw(g, state, players, ui)   dibuja en un lienzo de 1280 x 720
// ============================================================
(function () {
  'use strict';
  var W = 1280, H = 720;

  // Filas de la carrera y del semáforo: una por jugador, con su meta
  function lanes(g, players, progress, ui, out) {
    var ids = Object.keys(players), h = Math.min(92, 560 / Math.max(1, ids.length));
    ids.forEach(function (id, i) {
      var y = 130 + i * h, x = 250 + (progress[id] || 0) / 100 * 900;
      g.fillStyle = i % 2 ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.08)';
      ui.box(g, 40, y + 4, W - 80, h - 8, 14); g.fill();
      g.textAlign = 'left';
      ui.label(g, players[id].name, 60, y + h / 2 + 9, 28, ui.colors[id]);
      g.textAlign = 'center';
      var r = Math.min(30, h / 2 - 8);
      // estela detrás de la ficha
      if (x > 270) { g.fillStyle = ui.colors[id]; g.globalAlpha = 0.22; ui.box(g, 250, y + h / 2 - 7, x - 250, 14, 7); g.fill(); g.globalAlpha = 1; }
      ui.look.chip(g, x, y + h / 2, r + 4, ui.colors[id], players[id].av);
      if (out && out[id]) ui.label(g, '¡Al inicio!', x + 110, y + h / 2 + 8, 24, '#ff4d6d');
    });
    g.fillStyle = ui.paper; // meta a cuadros
    for (var k = 0; k < 28; k++) g.fillRect(1185 + (k % 2) * 14, 130 + k * 20, 14, 20);
  }

  /* ------------------------- Carrera de toques ------------------------- */
  function carrera() {
    var pos = {};
    return {
      start: function () { pos = {}; },
      act: function (id, m) {
        if (m.a !== 'taps') return;
        var n = Math.max(0, Math.min(8, m.n | 0)); // tope por envío: no más de 20 toques por segundo
        pos[id] = Math.min(100, (pos[id] || 0) + n * 1.6);
      },
      step: function (dt, ids) {
        var done = ids.filter(function (id) { return pos[id] >= 100; });
        return done.length ? done[0] : null;
      },
      state: function () { return { p: pos }; },
      me: function () { return {}; }
    };
  }
  carrera.draw = function (g, s, players, ui) {
    g.textAlign = 'center';
    ui.label(g, '¡Toca lo más rápido que puedas!', W / 2, 80, 44, ui.gold);
    lanes(g, players, s.p, ui);
  };

  /* ------------------------------ Semáforo ----------------------------- */
  var GRACE = 0.7; // margen tras la luz roja, por la demora de la red
  function semaforo() {
    var pos, hold, out, green, timer, since;
    function light(on) { green = on; since = 0; timer = on ? 2 + Math.random() * 2.5 : 1.8 + Math.random() * 1.8; }
    return {
      start: function () { pos = {}; hold = {}; out = {}; light(true); },
      act: function (id, m) { if (m.a === 'hold') hold[id] = !!m.v; },
      step: function (dt, ids) {
        timer -= dt; since += dt;
        if (timer <= 0) light(!green);
        var winner = null;
        ids.forEach(function (id) {
          if (out[id]) out[id] = Math.max(0, out[id] - dt);
          if (!hold[id]) return;
          if (!green && since > GRACE) { if (pos[id]) { pos[id] = 0; out[id] = 1.5; } return; }
          if (green) pos[id] = Math.min(100, (pos[id] || 0) + 8 * dt);
          if (pos[id] >= 100 && winner === null) winner = id;
        });
        return winner;
      },
      state: function () {
        var p = {}, o = {};
        Object.keys(pos).forEach(function (id) { p[id] = Math.round(pos[id]); });
        Object.keys(out).forEach(function (id) { if (out[id]) o[id] = 1; });
        return { p: p, o: o, v: green ? 1 : 0 };
      },
      me: function () { return {}; }
    };
  }
  semaforo.draw = function (g, s, players, ui) {
    var color = s.v ? '#38d996' : '#ff4d6d';
    g.textAlign = 'center';
    // farol con sus dos luces
    g.fillStyle = '#140a24'; ui.box(g, 120, 24, 168, 88, 44); g.fill(); g.lineWidth = 4; g.strokeStyle = ui.paper; g.stroke();
    ui.disc(g, 164, 68, 30, s.v ? '#4a1a2a' : '#ff4d6d');
    ui.disc(g, 244, 68, 30, s.v ? '#38d996' : '#14432f');
    ui.label(g, s.v ? 'VERDE: mantén pulsado' : 'ROJO: ¡suelta!', W / 2 + 60, 82, 46, color);
    lanes(g, players, s.p, ui, s.o);
  };

  /* -------------------------- Cañón de corchos -------------------------
     El cañón se carga con corchos (pegan) y confeti (no pega) en orden
     secreto. En tu turno eliges a quién apunta, incluso a ti: si te sale
     confeti, juegas otra vez. El corcho quita una vida y hace tomar.
     Cada tiro va por partes para que todos lo sigan:
       load (se carga) → turn (elige) → aim (apunta) → show (qué salió) */
  var ITEMS = {
    lupa: { name: 'Lupa', text: 'Mira en secreto qué sale en el próximo tiro' },
    sacar: { name: 'Sacar una carga', text: 'Bota el próximo tiro y muestra qué era' },
    doble: { name: 'Doble corcho', text: 'Si te sale corcho, quita 2 vidas' }
  };
  var LIVES = 3, TURN_S = 20, TIMES = { load: 3.2, aim: 1.4, show: 2.6 };
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function loadText(c, f) { return plural(c, 'corcho', 'corchos') + ' y ' + plural(f, 'confeti', 'confetis'); }

  function ruleta() {
    var order, lives, shells, turn, items, note, secret, double, clock, phase, timer, shot, seq = 0, after, count;
    var names = {};
    function random(list) { return list[Math.floor(Math.random() * list.length)]; }
    function alive() { return order.filter(function (id) { return lives[id] > 0; }); }
    function recount() { var c = shells.filter(Boolean).length; count = [c, shells.length - c]; }
    function go(next, text) { phase = next; timer = TIMES[next] || 0; if (text) note = text; seq++; }
    function load() {
      var total = 3 + Math.floor(Math.random() * 4), real = 1 + Math.floor(Math.random() * (total - 1));
      shells = [];
      for (var i = 0; i < total; i++) shells.push(i < real ? 1 : 0);
      for (var j = shells.length - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)), t = shells[j]; shells[j] = shells[k]; shells[k] = t; }
      alive().forEach(function (id) { items[id] = random(Object.keys(ITEMS)); });
      secret = {}; shot = null;
      recount();
      go('load', 'Se carga el cañón: ' + loadText(count[0], count[1]));
    }
    function begin() { // empieza a elegir quien tiene el turno
      shot = null; clock = TURN_S;
      go('turn', 'Le toca a ' + (names[turn] || '…') + ': ¿a quién le apunta?');
    }
    function following() {
      var i = order.indexOf(turn);
      for (var k = 1; k <= order.length; k++) { var id = order[(i + k) % order.length]; if (lives[id] > 0) return id; }
      return turn;
    }
    function resolve() {
      var real = shells.shift(), to = shot.to, from = shot.from, self = to === from;
      secret = {};
      shot.real = real ? 1 : 0;
      after = turn;
      if (real) {
        lives[to] = Math.max(0, lives[to] - (double ? 2 : 1));
        note = '¡PUM! ' + names[to] + ' toma' + (lives[to] ? ' y le ' + (lives[to] === 1 ? 'queda 1 vida' : 'quedan ' + lives[to] + ' vidas') : ' y queda fuera');
        after = following();
      } else if (self) note = '¡Confeti! ' + names[to] + ' juega otra vez';
      else { note = '¡Confeti! ' + names[to] + ' se salvó'; after = following(); }
      double = false;
      recount();
      go('show');
    }
    function done() { // terminó de verse el tiro
      if (alive().length < 2) return;
      if (after !== null && after !== undefined && lives[after] > 0) turn = after; else if (!(lives[turn] > 0)) turn = following();
      if (!shells.length) load(); else begin();
    }
    return {
      start: function (ids, players) {
        order = ids.slice(); lives = {}; items = {}; double = false;
        remember(players);
        order.forEach(function (id) { lives[id] = LIVES; });
        turn = random(order);
        after = turn;
        load();
      },
      act: function (id, m, players) {
        remember(players);
        if (id !== turn || phase !== 'turn' || alive().length < 2) return;
        if (m.a === 'item') {
          var it = items[id];
          if (!it) return;
          delete items[id];
          if (it === 'lupa') { secret[id] = shells[0] ? 'corcho' : 'confeti'; note = names[id] + ' usó la lupa: ya sabe qué sigue'; }
          else if (it === 'doble') { double = true; note = names[id] + ' cargó doble: el corcho quita 2 vidas'; }
          else { var was = shells.shift(); secret = {}; after = turn; recount(); go('show', names[id] + ' botó una carga: era ' + (was ? 'CORCHO' : 'confeti')); }
          return;
        }
        if (m.a !== 'shoot') return;
        var to = m.self ? id : String(m.to);
        if (!(lives[to] > 0)) return;
        shot = { from: id, to: to, real: -1 };
        go('aim', to === id ? names[id] + ' se arriesga y se apunta solo…' : names[id] + ' le apunta a ' + names[to] + '…');
      },
      step: function (dt, ids, players) {
        remember(players);
        order.forEach(function (id) { if (ids.indexOf(id) === -1) lives[id] = 0; }); // se fue de la sala
        if (phase !== 'turn') {
          timer -= dt;
          if (timer > 0) return null;
          if (phase === 'aim') { resolve(); return null; }
          if (phase === 'load') begin(); else done();
        }
        var left = alive();
        if (left.length < 2) return left.length ? left[0] : null;
        if (!(lives[turn] > 0)) { turn = following(); begin(); }
        clock -= dt;
        if (phase === 'turn' && clock <= 0) this.act(turn, { a: 'shoot', self: true }, players); // se durmió
        return null;
      },
      state: function () {
        return { l: lives, t: turn, n: note, ph: phase, q: seq, c: count[0], f: count[1], s: phase === 'turn' ? Math.ceil(clock / 5) * 5 : 0, d: double ? 1 : 0, e: shot ? { f: shot.from, to: shot.to, r: phase === 'show' ? shot.real : -1 } : null };
      },
      me: function (id, players) {
        var mine = turn === id && phase === 'turn' && lives[id] > 0, it = items[id];
        return {
          turn: mine, phase: phase, note: note, lives: lives[id] || 0, c: count[0], f: count[1], secret: secret[id] || '', double: mine && double,
          targets: mine ? alive().filter(function (k) { return k !== id && players[k]; }).map(function (k) { return [k, players[k].name, lives[k]]; }) : [],
          item: it && lives[id] > 0 ? ITEMS[it] : null
        };
      }
    };
    function remember(players) { if (players) Object.keys(players).forEach(function (k) { names[k] = players[k].name; }); }
  }

  // Lo que hay en el cañón, dibujado: un corcho o un papelito por carga
  function drawLoad(g, s, x, y, k, ui) {
    var n = s.c + s.f, w = Math.max(n * 44, 130) * k;
    g.fillStyle = 'rgba(20,10,36,.82)'; ui.box(g, x, y, w + 40 * k, 104 * k, 20 * k); g.fill();
    g.textAlign = 'left';
    ui.label(g, 'En el cañón', x + 20 * k, y + 34 * k, 24 * k, ui.paper);
    for (var i = 0; i < n; i++) {
      var cx = x + (42 + i * 44) * k, cy = y + 70 * k;
      if (i < s.c) { g.fillStyle = '#c98b57'; ui.box(g, cx - 13 * k, cy - 19 * k, 26 * k, 38 * k, 7 * k); g.fill(); g.fillStyle = '#ff4d6d'; g.fillRect(cx - 13 * k, cy - 5 * k, 26 * k, 9 * k); }
      else ['#ffd34d', '#38d996', '#5b8cff', '#ff8fa3', '#fff6e2'].forEach(function (c, q) { g.save(); g.translate(cx + [-9, 8, 0, -8, 9][q] * k, cy + [-11, -9, 1, 11, 12][q] * k); g.rotate(q * 1.1); g.fillStyle = c; g.fillRect(-6 * k, -4 * k, 12 * k, 8 * k); g.restore(); });
    }
    g.textAlign = 'center';
  }
  ruleta.draw = function (g, s, players, ui) {
    var scene = window.TinkiCorcho && window.TinkiCorcho.frame(s, players, ui.colors), ids = Object.keys(players);
    g.textAlign = 'center';
    if (scene) g.drawImage(scene.canvas, 0, 0, W, H);
    ids.forEach(function (id, k) {
      var a = -Math.PI / 2 + Math.PI / ids.length + k * 2 * Math.PI / ids.length;
      var p = scene ? scene.seats[id] : { x: W / 2 + Math.cos(a) * 440, y: 430 + Math.sin(a) * 200 }, left = s.l[id] || 0;
      g.globalAlpha = left > 0 ? 1 : 0.5;
      if (!scene) ui.look.chip(g, p.x, p.y + 60, 40, ui.colors[id], players[id].av);
      ui.label(g, players[id].name, p.x, p.y, 28, ui.colors[id]);
      if (left > 0) for (var v = 0; v < LIVES; v++) ui.look.icon(g, 'corazon', p.x + (v - 1) * 32, p.y + 24, 28, '#241a3d', v < left ? '#ff4d6d' : '#5a4a80');
      else ui.label(g, 'Fuera', p.x, p.y + 30, 24, ui.paper);
      g.globalAlpha = 1;
    });
    // qué está pasando, en grande
    var hot = s.ph === 'show' && s.e && s.e.r === 1, size = 46;
    g.font = '800 ' + size + 'px "Bricolage Grotesque", system-ui, sans-serif';
    var w = g.measureText(s.n).width;
    if (w > W - 140) { size *= (W - 140) / w; w = W - 140; }
    g.fillStyle = hot ? '#ff4d6d' : 'rgba(20,10,36,.86)'; ui.box(g, W / 2 - w / 2 - 34, 22, w + 68, 78, 39); g.fill();
    ui.label(g, s.n, W / 2, 61 + size * 0.34, size, hot ? '#fff6e2' : ui.gold);
    drawLoad(g, s, 26, H - 130, 1, ui);
    if (s.s) { ui.disc(g, W - 74, H - 74, 44, 'rgba(20,10,36,.86)'); ui.label(g, String(s.s), W - 74, H - 60, 38, s.s <= 5 ? '#ff8fa3' : ui.paper); }
  };

  window.TinkiMini = { carrera: carrera, semaforo: semaforo, ruleta: ruleta };
})();
