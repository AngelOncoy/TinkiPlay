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
     El tambor lleva corchos (pegan) y confeti (no pega), en orden secreto.
     Disparas a otro o a ti: si te toca confeti a ti mismo, sigues tú.
     Quien recibe corcho pierde una vida y toma. Gana la última persona.  */
  var ITEMS = { lupa: 'Lupa', sacar: 'Sacar carga', doble: 'Doble golpe' };
  function ruleta() {
    var order, lives, shells, turn, items, note, secret, double, clock;
    function random(list) { return list[Math.floor(Math.random() * list.length)]; }
    function load() {
      var total = 3 + Math.floor(Math.random() * 4), real = 1 + Math.floor(Math.random() * (total - 1));
      shells = [];
      for (var i = 0; i < total; i++) shells.push(i < real ? 1 : 0);
      for (var j = shells.length - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)), t = shells[j]; shells[j] = shells[k]; shells[k] = t; }
      order.forEach(function (id) { if (lives[id] > 0) items[id] = random(Object.keys(ITEMS)); });
      secret = {};
      note = 'Tambor nuevo: ' + real + ' corcho(s) y ' + (total - real) + ' de confeti';
    }
    function alive() { return order.filter(function (id) { return lives[id] > 0; }); }
    function next() {
      var i = order.indexOf(turn);
      for (var k = 1; k <= order.length; k++) {
        var id = order[(i + k) % order.length];
        if (lives[id] > 0) { turn = id; break; }
      }
      clock = 25; double = false;
    }
    var names = {};
    return {
      start: function (ids) {
        order = ids.slice(); lives = {}; items = {};
        order.forEach(function (id) { lives[id] = 3; });
        turn = order[0]; clock = 25; double = false;
        load();
      },
      act: function (id, m, players) {
        if (id !== turn || alive().length < 2) return;
        Object.keys(players).forEach(function (k) { names[k] = players[k].name; });
        if (m.a === 'item') {
          var it = items[id];
          if (!it) return;
          delete items[id];
          if (it === 'lupa') { secret[id] = shells[0] ? 'La siguiente es CORCHO' : 'La siguiente es confeti'; note = names[id] + ' usó la lupa'; }
          else if (it === 'doble') { double = true; note = names[id] + ': el próximo corcho quita 2 vidas'; }
          else { note = names[id] + ' sacó una carga de ' + (shells.shift() ? 'CORCHO' : 'confeti'); secret = {}; if (!shells.length) load(); }
          return;
        }
        if (m.a !== 'shoot') return;
        var to = m.self ? id : String(m.to);
        if (!m.self && (to === id || !(lives[to] > 0))) return;
        var real = shells.shift();
        secret = {};
        if (real) {
          var dmg = double ? 2 : 1;
          lives[to] = Math.max(0, lives[to] - dmg);
          note = '¡PUM! ' + names[to] + ' recibe el corcho y toma';
          next();
        } else if (to === id) {
          note = 'Confeti: ' + names[id] + ' se salvó y sigue';
          clock = 25;
        } else {
          note = 'Confeti: ' + names[to] + ' se salvó';
          next();
        }
        if (!shells.length && alive().length > 1) { var said = note; load(); note = said + '. ' + note; }
      },
      step: function (dt, ids, players) {
        order.forEach(function (id) { if (ids.indexOf(id) === -1) lives[id] = 0; }); // se fue de la sala
        var left = alive();
        if (left.length < 2) return left.length ? left[0] : null;
        if (lives[turn] <= 0) next();
        clock -= dt;
        if (clock <= 0) { // se durmió: dispara contra sí
          this.act(turn, { a: 'shoot', self: true }, players);
          clock = 25;
        }
        return null;
      },
      state: function () {
        return { l: lives, t: turn, n: note, c: shells.filter(Boolean).length, f: shells.length - shells.filter(Boolean).length, s: Math.ceil(clock / 5) * 5 };
      },
      me: function (id, players) {
        var targets = alive().filter(function (k) { return k !== id && players[k]; }).map(function (k) { return [k, players[k].name]; });
        return { turn: turn === id && lives[id] > 0, targets: targets, item: items[id] ? ITEMS[items[id]] : '', hint: (secret && secret[id]) || '' };
      }
    };
  }
  ruleta.draw = function (g, s, players, ui) {
    g.textAlign = 'center';
    ui.label(g, s.n, W / 2, 80, 36, ui.gold);
    ui.label(g, 'En el tambor: ' + s.c + ' corcho(s) · ' + s.f + ' confeti', W / 2, 135, 26, ui.paper);
    // tambor
    ui.disc(g, W / 2, 360, 120, ui.paper); g.lineWidth = 8; g.strokeStyle = ui.gold; g.stroke();
    for (var i = 0; i < 6; i++) {
      var a = i * Math.PI / 3;
      ui.disc(g, W / 2 + Math.cos(a) * 68, 360 + Math.sin(a) * 68, 26, i < s.c + s.f ? '#a86a00' : ui.ink);
    }
    ui.disc(g, W / 2, 360, 18, ui.ink);
    ui.look.icon(g, 'ruleta', W / 2, 540, 110, ui.gold);
    // jugadores alrededor
    var ids = Object.keys(players);
    ids.forEach(function (id, k) {
      var a = -Math.PI / 2 + Math.PI / ids.length + k * 2 * Math.PI / ids.length;
      var x = W / 2 + Math.cos(a) * 450, y = 410 + Math.sin(a) * 220, lives = s.l[id] || 0, on = String(s.t) === id;
      g.globalAlpha = lives > 0 ? 1 : 0.35;
      g.fillStyle = '#271a42'; ui.box(g, x - 130, y - 52, 260, 104, 24); g.fill();
      g.lineWidth = on ? 8 : 3; g.strokeStyle = on ? ui.gold : ui.colors[id]; g.stroke();
      ui.look.chip(g, x - 82, y, 34, ui.colors[id], players[id].av);
      ui.label(g, players[id].name, x + 30, y - 8, 28, ui.colors[id]);
      for (var v = 0; v < 3; v++) ui.look.icon(g, 'corazon', x - 4 + v * 34, y + 24, 28, v < lives ? '#ff4d6d' : '#4a3b70');
      g.globalAlpha = 1;
    });
  };

  window.TinkiMini = { carrera: carrera, semaforo: semaforo, ruleta: ruleta };
})();
