// ============================================================
// Jala la soga · Tinki Party
// Dos equipos al azar. Se jala tocando justo cuando se cierra el aro.
// - El ritmo se mide en el celular de cada uno; a la sala solo viaja
//   el puntaje junto, cerca de una vez por segundo.
// - Cuenta el promedio del equipo: si son impares, sigue parejo.
// ============================================================
(function () {
  'use strict';

  var LIMIT = 32000, SEND_MS = 850, FIRST = 2200;
  var TEAMS = [{ name: 'Rojo', color: '#ff4d6d' }, { name: 'Azul', color: '#5b8cff' }];
  // Momentos de cada golpe: empieza lento y se acelera
  var BEATS = [];
  for (var at = FIRST; at < LIMIT - 300; at += 980 - 400 * at / LIMIT) BEATS.push(Math.round(at));
  function near(t) { // golpe más cercano
    var best = 0;
    for (var i = 1; i < BEATS.length; i++) if (Math.abs(BEATS[i] - t) < Math.abs(BEATS[best] - t)) best = i;
    return best;
  }
  function score(ms) { ms = Math.abs(ms); return ms < 75 ? 1 : ms < 140 ? 0.65 : ms < 220 ? 0.25 : 0; }

  window.TinkiMg.add({
    id: 'soga', name: 'Jala la soga', online: true, min: 4, BEATS: BEATS, score: score, near: near,
    rules: 'Dos equipos al azar. Toca justo cuando el aro se cierra: a mejor ritmo, más jala tu equipo. Tocar de más resta. El equipo que gana cobra 5 soles cada uno; el que pierde cae al barro y toma.',

    setup: function (a) {
      var list = a.players.slice().sort(function () { return Math.random() - 0.5; }), half = Math.ceil(list.length / 2);
      a.d.teams = [list.slice(0, half), list.slice(half)];
      a.d.rope = 0; a.d.sum = {}; a.d.hot = {}; a.d.power = [0, 0];
      a.publish();
    },
    start: function (a) {
      var d = a.d;
      a.every(420, function () {
        d.power = d.teams.map(function (team) { // los desconectados no cuentan
          var on = team.filter(function (n) { return a.online(n); }), s = 0;
          on.forEach(function (n) { s += Math.max(0, d.hot[n] || 0); });
          return on.length ? s / on.length : 0;
        });
        if (a.now() > FIRST + SEND_MS) d.rope += (d.power[1] - d.power[0]) * 0.115;
        if (Math.abs(d.rope) >= 1 || a.now() > LIMIT) { close(a); return; }
        a.publish();
      });
    },
    pub: function (d) {
      return { teams: d.teams, rope: +d.rope.toFixed(3), power: d.power.map(function (p) { return +p.toFixed(2); }), won: d.won === undefined ? null : d.won, end: LIMIT };
    },
    act: function (a, team, v) { // v.s: promedio de los últimos golpes, entre 0 y 1
      if (!(v.s >= 0)) return false;
      a.d.hot[team] = Math.min(1, +v.s);
      return false;
    },

    pad: function (c) {
      var tag = c.el.appendChild(c.make('p', 'soga__team')), b = c.el.appendChild(c.make('button', 'soga__tap')), msg = c.el.appendChild(c.make('p', 'mgx__msg'));
      b.type = 'button'; b.setAttribute('aria-label', 'Jalar');
      var ring = b.appendChild(c.make('i')), word = b.appendChild(c.make('span', '', '¡Jala!'));
      msg.setAttribute('aria-live', 'off');
      var x = null, got = {}, extra = 0, timer = null, raf = 0, ready = false;
      function tap() {
        if (!c.playing()) return;
        var t = c.clock(), i = near(t), s = score(t - BEATS[i]);
        if (i in got || !s) { extra++; say('Fuera de ritmo', 'bad'); return; }
        got[i] = s; c.buzz(s === 1 ? 30 : 12);
        say(s === 1 ? '¡Perfecto!' : s > 0.5 ? '¡Bien!' : t < BEATS[i] ? 'Muy pronto' : 'Tarde', s === 1 ? 'top' : '');
      }
      function say(text, cls) {
        msg.textContent = text;
        b.classList.remove('is-top', 'is-bad'); void b.offsetWidth;
        if (cls) b.classList.add('is-' + cls);
      }
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); tap(); });
      b.addEventListener('click', function (e) { if (e.detail === 0) tap(); });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      function key(e) { if (e.key === ' ' && !e.repeat && document.activeElement !== b) { e.preventDefault(); tap(); } }
      document.addEventListener('keydown', key);
      timer = setInterval(function () { // promedio de los últimos 3 golpes que ya pasaron
        if (!c.playing()) return;
        var t = c.clock() - 220, past = BEATS.filter(function (m) { return m < t; }).length, s = 0, n = Math.min(3, past);
        if (!n) return;
        for (var i = past - n; i < past; i++) s += got[i] || 0;
        s = Math.max(0, s / n - Math.min(1, extra * 0.3)); extra = Math.max(0, extra - 1);
        c.act({ s: +s.toFixed(2) });
      }, SEND_MS);
      (function loop() {
        raf = requestAnimationFrame(loop);
        if (!c.playing()) { ring.style.transform = 'scale(1.55)'; return; }
        var t = c.clock(), i = 0;
        while (i < BEATS.length && BEATS[i] < t - 90) i++;
        var left = BEATS[i] === undefined ? 1 : Math.max(0, (BEATS[i] - t) / 850);
        ring.style.transform = 'scale(' + (1 + Math.min(1, left) * 0.55) + ')'; ring.style.opacity = left > 1 ? 0 : 1;
        b.classList.toggle('is-now', left < 0.1);
      })();
      return {
        update: function (nx, step) {
          x = nx;
          var side = x.teams[0].indexOf(c.me) !== -1 ? 0 : 1, mates = x.teams[side].filter(function (n) { return n !== c.me; });
          if (!ready) { ready = true; tag.textContent = 'Equipo ' + TEAMS[side].name + (mates.length ? ' con ' + window.TinkiMg.join(mates) : ''); c.el.style.setProperty('--team', TEAMS[side].color); }
          if (step === 'ready') msg.textContent = 'Toca cuando el aro se cierre';
          b.disabled = step === 'end';
          if (step === 'end') msg.textContent = x.won === null || x.won === -1 ? 'Empate' : x.won === side ? '¡Ganaron!' : '¡Al barro!';
        },
        destroy: function () { clearInterval(timer); cancelAnimationFrame(raf); document.removeEventListener('keydown', key); }
      };
    },

    rows: function (x) {
      return x.teams.reduce(function (all, team, i) { return all.concat(team.map(function (n) { return { name: n, value: 0.5 + (i ? 1 : -1) * x.rope / 2, text: 'Equipo ' + TEAMS[i].name }; })); }, []);
    },

    // Chacra con un charco de barro al medio: el que pierde se va de cara
    arena: function (k) {
      var T = k.THREE, sc = k.scene('#6fb7e8', '#fff0c4', 16), cam = new T.PerspectiveCamera(36, 1, 0.5, 120), who = {}, built = false, i, half = 7, beat = -1;
      var b = k.decor();
      b.box('#6fae52', 90, 0.4, 60, 0, -0.2, 0);
      for (i = 0; i < 60; i++) b.cone(i % 2 ? '#5d9a45' : '#82c063', 0.12, 0.5, (i * 37 % 50) - 25, 0.22, (i * 23 % 24) - 14, null, 4);
      for (i = 0; i < 8; i++) { b.box('#b0713c', 0.24, 1.7, 0.24, i * 5 - 17.5, 0.85, -9.6); } b.box('#c98b57', 38, 0.2, 0.14, 0, 1.3, -9.6); b.box('#c98b57', 38, 0.2, 0.14, 0, 0.7, -9.6);
      for (i = 0; i < 7; i++) b.cone(i % 2 ? '#7d6aa8' : '#9280ba', 12, 14 + (i * 29 % 8), (i - 3) * 15, 3, -50, [0, i, 0], 5);
      [-15, 15].forEach(function (q) { b.box('#f2dfb8', 5, 3.4, 4, q, 1.7, -14); b.cone('#b5432f', 4.3, 2.2, q, 4.5, -14, [0, Math.PI / 4, 0], 4); b.box('#5a3b22', 1.1, 2, 0.1, q, 1, -11.96); });
      b.cyl('#4f3019', 2.5, 2.6, 0.1, 0, 0.04, 0, null, 26); b.cyl('#6b4426', 2.2, 2.2, 0.12, 0, 0.06, 0, null, 26);
      for (i = 0; i < 9; i++) b.ball('#7c5230', 0.3, Math.cos(i * 0.7) * 2.45, 0.1, Math.sin(i * 0.7) * 2.45, [1.3, 0.5, 1]);
      sc.add(k.solid(b.geometry()));
      var rope = new T.Group(), rb = k.decor();
      for (i = 0; i < 64; i++) rb.cyl(i % 2 ? '#e0b878' : '#c79a58', 0.1, 0.1, 0.44, (i - 31.5) * 0.4, 0, 0, [0, 0, Math.PI / 2], 7);
      rb.box('#ffd34d', 0.1, 0.9, 0.7, 0, -0.45, 0.3); rb.ring('#ff4d6d', 0.16, 0.08, 0, 0, 0, [0, Math.PI / 2, 0]);
      rope.add(k.solid(rb.geometry())); rope.position.y = 1.05; sc.add(rope);
      var ring = new T.Mesh(new T.RingGeometry(1.0, 1.16, 48), new T.MeshBasicMaterial({ color: '#fff6e2', transparent: true, depthTest: false })), core = new T.Mesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({ color: '#ffd34d', transparent: true, opacity: 0.9, depthTest: false }));
      ring.renderOrder = 8; core.renderOrder = 7; var pulse = new T.Group(); pulse.add(core); pulse.add(ring); pulse.position.set(0, 5.4, 0); sc.add(pulse);
      var bars = TEAMS.map(function (t, s) { // fuerza de cada equipo
        var m = new T.Mesh(new T.BoxGeometry(1, 0.42, 0.2), new T.MeshBasicMaterial({ color: t.color })); m.geometry.translate(s ? 0.5 : -0.5, 0, 0); m.position.set(s ? 1.6 : -1.6, 5.4, 0); sc.add(m); return m;
      });
      return {
        scene: sc, camera: cam,
        resize: function (w, h) { var a = w / h, z = Math.max(14, (half + 1.6) / Math.tan(18 * Math.PI / 180) / a); cam.position.set(0, z * 0.36, z); cam.lookAt(0, a < 1 ? 1.6 : 2.4, 0); },
        update: function (x, dt, t, players, step) {
          if (!built) {
            built = true;
            half = 3.4 + Math.max(x.teams[0].length, x.teams[1].length) * 1.75;
            x.teams.forEach(function (team, s) {
              team.forEach(function (n, j) {
                var p = players.filter(function (q) { return q.name === n; })[0];
                if (!p) return;
                var g = k.token(p, 1.05), dir = s ? 1 : -1;
                g.home = dir * (3.5 + j * 1.75); g.side = s; g.position.set(g.home, 0, 0.35 * (j % 2 ? 1 : -1)); g.rotation.y = -dir * 0.75;
                g.base.material.color.set(TEAMS[s].color); // la base dice el equipo
                who[n] = g; sc.add(g);
              });
              var banner = k.label('Equipo ' + TEAMS[s].name, { bg: TEAMS[s].color, color: '#1a0f2e', size: 0.95, order: 6 }); banner.position.set((s ? 1 : -1) * (half * 0.55 + 1), 4, 0); sc.add(banner);
            });
            var a = cam.aspect; this.resize(a * 100, 100);
          }
          var over = step === 'end' && x.won !== null && x.won >= 0, goal = over ? (x.won ? 1.35 : -1.35) : x.rope;
          rope.at = (rope.at || 0) + (goal - (rope.at || 0)) * Math.min(1, dt * 4);
          rope.position.x = rope.at * 2.6 + (step === 'play' ? Math.sin(t / 60) * 0.03 : 0);
          var i = 0; while (i < BEATS.length && BEATS[i] < t - 60) i++;
          var left = BEATS[i] === undefined ? 1 : Math.max(0, (BEATS[i] - t) / 850), kick = i !== beat && step === 'play';
          beat = i;
          pulse.visible = step === 'play' && i < BEATS.length;
          if (kick) pulse.pop = 1; pulse.pop = Math.max(0, (pulse.pop || 0) - dt * 5);
          core.scale.setScalar(1 + pulse.pop * 0.25); ring.scale.setScalar(1 + Math.min(1, left) * 1.3); ring.material.opacity = left > 1 ? 0 : 1;
          bars.forEach(function (m, s) { m.visible = step === 'play'; m.w = (m.w || 0.05) + (x.power[s] * 3.6 + 0.05 - (m.w || 0.05)) * Math.min(1, dt * 6); m.scale.x = m.w; });
          Object.keys(who).forEach(function (n) {
            var g = who[n], dir = g.side ? 1 : -1, lose = over && g.side !== x.won;
            var px = g.home + rope.at * 2.6;
            if (lose) { // de cabeza al barro
              g.fall = Math.min(1, (g.fall || 0) + dt * 1.4);
              g.position.x += (dir * (Math.abs(g.home) - 3.5) * 0.45 - g.position.x) * Math.min(1, dt * 4);
              g.rotation.z = dir * g.fall * 1.45; g.position.y = Math.sin(g.fall * Math.PI) * 1.1 - g.fall * 0.15;
              if (g.fall === 1 && !g.mud) { g.mud = true; g.body.material = new T.MeshLambertMaterial({ color: '#6b4426' }); }
              return;
            }
            g.position.x = px;
            g.rotation.z = -dir * (over ? 0 : 0.2 + pulse.pop * 0.14 + (step === 'play' ? x.power[g.side] * 0.08 : 0)); // se echan para atrás
            g.position.y = over ? Math.abs(Math.sin(t / 130 + g.home)) * 0.7 : 0;
            if (over && !g.joy) { g.joy = true; k.burst(g.position, 30); }
          });
        }
      };
    }
  });

  function close(a) {
    var d = a.d, J = window.TinkiMg.join;
    d.won = Math.abs(d.rope) < 0.03 ? -1 : d.rope > 0 ? 1 : 0;
    if (d.won === -1) { a.finish('¡Empate! La soga no se movió y nadie toma.', {}); return; }
    var win = d.teams[d.won], lose = d.teams[1 - d.won];
    a.finish('¡Gana el equipo ' + TEAMS[d.won].name + '! ' + J(win) + (win.length > 1 ? ' ganan' : ' gana') + ' 5 soles. ' + J(lose) + (lose.length > 1 ? ' caen al barro y toman.' : ' cae al barro y toma.'),
      { soles: win.map(function (n) { return [n, 5]; }), drinks: lose.map(function (n) { return [n, 1]; }) });
  }
})();
