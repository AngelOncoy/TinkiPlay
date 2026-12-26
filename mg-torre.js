// ============================================================
// Tumba la torre · Tinki Party
// Por turnos: eliges un bloque de la chakana y lo jalas parando la
// aguja en verde. El anfitrión calcula cuánto se inclina: todos ven
// lo mismo. Al que se le cae, pierde.
// ============================================================
(function () {
  'use strict';

  var FLOORS = 6, TURN_MS = 12000, SHOW_MS = 1500;
  // bloque = piso * 3 + lugar (0, 1 y 2). El último piso no se toca
  var PICKABLE = (FLOORS - 1) * 3;
  function floorOf(b) { return Math.floor(b / 3); }
  function mates(gone, b) { var f = floorOf(b) * 3; return [f, f + 1, f + 2].filter(function (q) { return gone.indexOf(q) === -1; }); }
  function holds(gone, b) { return mates(gone, b).length === 1; } // si lo sacas, no queda nada en ese piso
  function zone(q) { return q < 0.2 ? 'verde' : q < 0.55 ? 'amarillo' : 'rojo'; }
  // Cuánto suma sacar ese bloque; q es la distancia de la aguja al centro
  function shake(gone, b, q) {
    if (holds(gone, b)) return 999;
    var side = b % 3 !== 1 ? 2.5 : 0;
    return 4.5 + gone.length * 1.1 + (FLOORS - floorOf(b)) * 0.7 + side + (zone(q) === 'verde' ? 0 : zone(q) === 'amarillo' ? 7 : 16);
  }
  function needle(ms, tilt) { // -1 a 1; más inclinada, más rápido
    return Math.sin(ms / 1000 * (2.6 + tilt * 0.03) + 1.2);
  }

  window.TinkiMg.add({
    id: 'torre', name: 'Tumba la torre', shake: shake, holds: holds, PICKABLE: PICKABLE,
    rules: 'Por turnos, elige un bloque y para la aguja en verde para sacarlo limpio. En rojo, la torre tiembla. Al que se le cae toma 2 sorbos y pierde 5 soles; los demás ganan 3.',

    setup: function (a) {
      var d = a.d; d.gone = []; d.tilt = 0; d.dir = 0.6; d.turn = 0; d.move = null; d.fell = null; d.no = 0;
      a.publish();
    },
    start: function (a) { turn(a); },
    pub: function (d, a) { return { gone: d.gone, tilt: Math.round(d.tilt), dir: +d.dir.toFixed(2), turn: a.players[d.turn], move: d.move, fell: d.fell, hold: d.hold, end: d.move || d.fell ? null : d.until, no: d.no }; },
    act: function (a, team, v) {
      var d = a.d, b = v.b | 0;
      if (team !== a.players[d.turn] || d.move || b < 0 || b >= PICKABLE || d.gone.indexOf(b) !== -1) return false;
      if (v.hold) { d.hold = b; a.publish(); return true; }
      if (!(v.q >= 0)) return false;
      pull(a, b, Math.min(1, +v.q));
      return true;
    },

    pad: function (c) {
      var msg = c.el.appendChild(c.make('p', 'mgx__msg')), tower = c.el.appendChild(c.make('div', 'torre')), gauge = c.el.appendChild(c.make('div', 'torre__gauge')), hand = gauge.appendChild(c.make('i'));
      msg.setAttribute('aria-live', 'polite'); tower.setAttribute('role', 'group'); tower.setAttribute('aria-label', 'Bloques de la torre');
      var stop = c.el.appendChild(c.make('button', 'mgx-big', '¡Para la aguja!'));
      stop.type = 'button';
      var x = null, picked = null, from = 0, sent = -1, raf = 0, blocks = [], f, s;
      for (f = FLOORS - 1; f >= 0; f--) for (s = 0; s < 3; s++) (function (b) {
        var t = tower.appendChild(c.make('button', 'torre__b'));
        t.type = 'button'; t.setAttribute('aria-label', 'Piso ' + (floorOf(b) + 1) + ', bloque ' + (b % 3 + 1));
        t.onclick = function () { if (!my() || picked === b) return; picked = b; from = performance.now(); c.buzz(15); draw(); c.act({ who: who(), b: b, hold: 1 }); };
        blocks[b] = t;
      })(f * 3 + s);
      function who() { return c.offline ? x.turn : c.me; }
      function my() { return x && x.turn === who() && !x.move && !x.fell && c.playing() && sent !== x.no; }
      function spin() {
        raf = requestAnimationFrame(spin);
        if (picked !== null && my()) hand.style.left = (50 + needle(performance.now() - from, x.tilt) * 48) + '%';
      }
      raf = requestAnimationFrame(spin);
      function halt(e) {
        if (e) e.preventDefault();
        if (picked === null || !my()) return;
        var q = Math.abs(needle(performance.now() - from, x.tilt)), b = picked, z = zone(q);
        hand.style.left = (50 + needle(performance.now() - from, x.tilt) * 48) + '%';
        sent = x.no; picked = null;
        c.buzz(z === 'verde' ? 40 : z === 'amarillo' ? [40, 30, 60] : [120, 40, 200]);
        msg.textContent = z === 'verde' ? '¡Limpio!' : z === 'amarillo' ? 'Tembló un poco' : '¡Uy, tembló fuerte!';
        c.act({ who: who(), b: b, q: +q.toFixed(3) });
      }
      stop.addEventListener('pointerdown', halt);
      stop.addEventListener('click', function (e) { if (e.detail === 0) halt(); });
      function draw() {
        var on = my();
        blocks.forEach(function (t, b) {
          var out = x.gone.indexOf(b) !== -1;
          t.disabled = !on || out || b >= PICKABLE;
          t.className = 'torre__b' + (out ? ' is-out' : '') + (b === picked ? ' is-on' : '') + (b >= PICKABLE ? ' is-top' : !out && holds(x.gone, b) ? ' is-key' : '');
        });
        stop.disabled = !on || picked === null;
        gauge.classList.toggle('is-live', on && picked !== null);
        c.el.classList.toggle('is-aim', on && picked !== null);
        c.el.classList.toggle('is-off', !c.offline && x.turn !== c.me);
      }
      return {
        update: function (nx, step) {
          var changed = !x || nx.no !== x.no;
          x = nx;
          if (changed) { picked = null; if (x.turn === who() && step === 'play') c.buzz([60, 40, 60]); }
          if (x.move || x.fell) picked = null;
          draw();
          var name = x.turn === c.me && !c.offline ? null : x.turn;
          if (x.fell) msg.textContent = '¡Se le cayó a ' + (x.fell === c.me ? 'ti' : x.fell) + '!';
          else if (x.move) { if (sent !== x.no) msg.textContent = x.turn + ' sacó un bloque'; }
          else if (sent !== x.no) msg.textContent = name && !c.offline ? 'Le toca a ' + name : (c.offline ? 'Le toca a ' + name + ': ' : '¡Te toca! ') + (picked === null ? 'elige un bloque' : 'para en verde');
        },
        destroy: function () { cancelAnimationFrame(raf); }
      };
    },

    rows: function (x, players) {
      return players.map(function (p) { return { name: p.name, value: x.turn === p.name ? x.tilt / 100 : 0, text: x.fell === p.name ? '¡Se le cayó!' : x.turn === p.name ? 'Su turno' : '' }; });
    },

    arena: function (k) {
      var T = k.THREE, sc = k.scene('#2f3f7a', '#ffb98a', 14), cam = new T.PerspectiveCamera(36, 1, 0.5, 120), who = {}, H = 0.92, W = 1.28, boxes = [], lean = 0, wob = 0, no = -1, fallT = 0, now = null, i;
      var b = k.decor();
      b.cyl('#c9a26b', 26, 26, 0.4, 0, -0.2, 0, null, 40);
      b.cyl('#8d6bbd', 4, 4.3, 0.3, 0, 0.1, 0, null, 8); b.cyl('#a47fd3', 3.3, 3.5, 0.3, 0, 0.34, 0, null, 8);
      for (i = 0; i < 9; i++) { b.cone(i % 2 ? '#6b5a94' : '#5b4c84', 11, 16 + (i * 29 % 9), (i - 4) * 12, 4, -44, [0, i, 0], 5); b.cone('#f6f0e4', 3, 4.4, (i - 4) * 12, 4 + (16 + (i * 29 % 9)) / 2 - 2.1, -44, [0, i, 0], 5); }
      for (i = 0; i < 14; i++) { var an = i * 0.45 + 0.4; b.box('#b08a5a', 2.2, 1.2 + i % 3 * 0.5, 1.4, Math.cos(an) * -15, 0.6, -Math.abs(Math.sin(an)) * 13 - 4, [0, an, 0]); }
      sc.add(k.solid(b.geometry()));
      var tower = new T.Group(); tower.position.y = 0.5; sc.add(tower);
      var tones = ['#7a5aa8', '#e2b15a', '#8d6bbd', '#d99a4a', '#a47fd3', '#f4b93f'];
      for (i = 0; i < FLOORS * 3; i++) {
        var f = floorOf(i), turned = f % 2, m = new T.Mesh(new T.BoxGeometry(W * 3 - 0.06, H - 0.05, W - 0.07), new T.MeshLambertMaterial({ color: tones[f] }));
        var o = (i % 3 - 1) * W; m.home = new T.Vector3(turned ? o : 0, f * H + H / 2, turned ? 0 : o); m.position.copy(m.home); m.rotation.y = turned ? Math.PI / 2 : 0;
        m.castShadow = m.receiveShadow = true; m.slide = 0; tower.add(m); boxes.push(m);
      }
      var top = k.decor(); top.cyl('#ffd34d', 0.9, 1.1, 0.24, 0, 0.12, 0, null, 20); top.box('#ffd34d', 2, 0.3, 0.7, 0, 0.4, 0); top.box('#ffd34d', 0.7, 0.3, 2, 0, 0.402, 0); top.box('#ff4d6d', 1.2, 0.34, 1.2, 0, 0.42, 0);
      var crown = k.solid(top.geometry()); crown.home = new T.Vector3(0, FLOORS * H, 0); crown.position.copy(crown.home); tower.add(crown);
      var all = boxes.concat([crown]);
      var bar = new T.Mesh(new T.BoxGeometry(1, 0.34, 0.1), new T.MeshBasicMaterial({ color: '#38d996' })), back = new T.Mesh(new T.BoxGeometry(6.2, 0.5, 0.08), new T.MeshBasicMaterial({ color: '#1a0f2e' })); bar.geometry.translate(0.5, 0, 0.06);
      var meter = new T.Group(); meter.add(back); meter.add(bar); bar.position.x = -3; meter.position.set(0, 8.4, 0); sc.add(meter);
      return {
        scene: sc, camera: cam,
        resize: function (w, h) { var a = w / h, z = Math.max(18.5, 6.4 / Math.tan(18 * Math.PI / 180) / a); cam.far0 = z; },
        update: function (x, dt, t, players, step) {
          var z = cam.far0 || 19, swing = Math.sin(t / 9000) * 0.35;
          cam.position.set(Math.sin(swing) * z, 7.2, Math.cos(swing) * z); cam.lookAt(0, 3.7, 0); meter.rotation.y = swing;
          if (no !== x.no || now !== x.move) { if (x.move && now !== x.move) wob = zone(x.move.q) === 'verde' ? 0.4 : zone(x.move.q) === 'amarillo' ? 1 : 2.2; no = x.no; now = x.move; }
          wob = Math.max(0, wob - dt * 1.1);
          lean += (x.tilt / 100 * 0.17 - lean) * Math.min(1, dt * 3);
          bar.scale.x += (Math.max(0.05, x.tilt / 100 * 6) - bar.scale.x) * Math.min(1, dt * 4);
          bar.material.color.set(x.tilt < 45 ? '#38d996' : x.tilt < 75 ? '#ffd34d' : '#ff4d6d');
          if (!x.fell) {
            tower.rotation.z = x.dir * lean + Math.sin(t / 70) * wob * 0.022 + Math.sin(t / 700) * lean * 0.12;
            tower.rotation.x = (1 - Math.abs(x.dir)) * lean * 0.6 + Math.cos(t / 83) * wob * 0.014;
          }
          boxes.forEach(function (m, i) {
            if (x.fell && !(x.gone.indexOf(i) !== -1 && m.slide >= 1)) return;
            var out = x.gone.indexOf(i) !== -1, held = !out && x.hold === i && !x.move;
            m.slide += ((out ? 1.2 : held ? 0.16 + Math.sin(t / 90) * 0.02 : 0) - m.slide) * Math.min(1, dt * (out ? 3.5 : 8));
            var d = m.slide * 4.6; // sale por su lado más largo
            m.position.set(m.home.x + (floorOf(i) % 2 ? 0 : d), m.home.y - (m.slide > 0.95 ? (m.slide - 0.95) * 30 : 0), m.home.z + (floorOf(i) % 2 ? d : 0));
            m.visible = m.slide < 1.12;
            m.material.emissive.set(held ? '#ffd34d' : '#000000'); m.material.emissiveIntensity = 0.45;
          });
          if (x.fell) { // se desarma: cada bloque cae por su cuenta
            fallT += dt;
            all.forEach(function (m, i) {
              if (!m.visible) return;
              if (!m.vel) { m.vel = new T.Vector3(x.dir * (2 + m.home.y * 0.9) + Math.sin(i * 7) * 2.4, 1 + (i % 4) * 0.7, Math.cos(i * 5) * 3); m.spin = new T.Vector3(Math.sin(i * 3) * 4, Math.cos(i) * 3, -x.dir * 4); }
              m.vel.y -= 19 * dt; m.position.addScaledVector(m.vel, dt);
              m.rotation.x += m.spin.x * dt; m.rotation.y += m.spin.y * dt; m.rotation.z += m.spin.z * dt;
              if (m.position.y < 0.1) { m.position.y = 0.1; m.vel.y = Math.abs(m.vel.y) * 0.3; m.vel.x *= 0.7; m.vel.z *= 0.7; m.spin.multiplyScalar(0.6); }
            });
          }
          players.forEach(function (p, i) {
            var g = who[p.name];
            if (!g) {
              g = who[p.name] = k.token(p, 1.1); var n = players.length, side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
              var spread = cam.aspect < 1.1 ? 0.62 : 1;
              g.home = new T.Vector3(side * (4.9 + row * 1.7) * spread, 0, 3.4 - row * 0.9); if (n === 1) g.home.x = 5;
              g.position.copy(g.home); sc.add(g);
            }
            var mineNow = x.turn === p.name && !x.fell;
            g.position.y = mineNow ? Math.abs(Math.sin(t / 200)) * 0.5 : 0;
            var big = mineNow ? 1.35 : 1.1; g.scale.setScalar(g.scale.x + (big - g.scale.x) * Math.min(1, dt * 6));
            if (x.fell === p.name) { g.rotation.z += (1.45 - g.rotation.z) * Math.min(1, dt * 5); g.position.y = 0.4; }
            else if (x.fell) { g.position.y = Math.abs(Math.sin(t / 130 + i)) * 0.7; if (!g.joy) { g.joy = true; k.burst(g.position, 24); } }
          });
        }
      };
    }
  });

  function turn(a) {
    var d = a.d, me = a.players[d.turn], no = ++d.no;
    d.move = null; d.hold = null;
    var wait = a.online(me) ? TURN_MS : 1500; // el turno de quien se fue se juega solo
    d.until = Math.round(a.now() + wait);
    a.publish();
    a.after(wait + (a.online(me) ? 500 : 0), function () {
      if (d.no !== no || d.move) return;
      var left = [], b;
      for (b = 0; b < PICKABLE; b++) if (d.gone.indexOf(b) === -1 && !holds(d.gone, b)) left.push(b);
      if (!left.length) for (b = 0; b < PICKABLE; b++) if (d.gone.indexOf(b) === -1) left.push(b);
      if (d.hold !== null && left.indexOf(d.hold) !== -1) left = [d.hold];
      pull(a, left[Math.floor(Math.random() * left.length)], 0.5);
    });
  }
  function pull(a, b, q) {
    var d = a.d;
    d.tilt = Math.min(100, d.tilt + shake(d.gone, b, q));
    d.dir = Math.max(-1, Math.min(1, d.dir + (b % 3 === 1 ? 0 : (b % 3 ? -0.5 : 0.5))));
    if (Math.abs(d.dir) < 0.35) d.dir = d.dir < 0 ? -0.35 : 0.35;
    d.gone.push(b); d.move = { b: b, q: q };
    if (d.tilt >= 100) {
      a.publish();
      a.after(700, function () { d.fell = a.players[d.turn]; close(a); });
      return;
    }
    a.publish();
    a.after(SHOW_MS, function () { d.turn = (d.turn + 1) % a.players.length; turn(a); });
  }
  function close(a) {
    var n = a.d.fell, rest = a.players.filter(function (p) { return p !== n; });
    a.finish('¡A ' + n + ' se le cayó la torre! Toma 2 sorbos y pierde 5 soles. ' + window.TinkiMg.join(rest) + (rest.length > 1 ? ' ganan' : ' gana') + ' 3 soles.',
      { soles: rest.map(function (p) { return [p, 3]; }).concat([[n, -5]]), drinks: [[n, 2]] });
  }
})();
