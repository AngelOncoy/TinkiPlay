// ============================================================
// Que no te chape el huaico · Tinki Party
// Cinco carriles y piedras que avisan con su sombra.
// - Las piedras salen de una semilla: cada pantalla las calcula sola.
// - El celular manda su carril y el momento en que se movió; el
//   anfitrión espera un poco antes de decidir, así la demora de la
//   sala no saca a nadie que sí esquivó.
// ============================================================
(function () {
  'use strict';

  var LANES = 5, LIMIT = 45000, JUDGE_MS = 450, SEND_MS = 110;

  function random(seed) { // azar repetible
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Oleadas: [{ t: cuándo cae, warn: cuánto avisa, lanes: carriles }]
  var memo = {};
  function waves(seed) {
    if (memo.seed === seed) return memo.list;
    var r = random(seed), list = [], t = 2600, safe = 2;
    while (t < LIMIT - 400) {
      var k = t / LIMIT; // 0 al inicio, 1 al final
      safe = Math.max(0, Math.min(LANES - 1, safe + Math.round((r() - 0.5) * 4))); // siempre queda un carril libre y cerca del anterior
      var hits = k < 0.15 ? 2 : k < 0.4 ? 3 : r() < k ? 4 : 3, lanes = [0, 1, 2, 3, 4].filter(function (l) { return l !== safe; });
      while (lanes.length > hits) lanes.splice(Math.floor(r() * lanes.length), 1);
      list.push({ t: Math.round(t), warn: Math.round(1700 - 750 * k), lanes: lanes });
      t += 2100 - 1150 * k;
    }
    memo = { seed: seed, list: list };
    return list;
  }

  // Dónde estaba en ese momento, según lo que mandó su celular
  function laneAt(log, t) {
    var lane = log[0][1];
    log.forEach(function (e) { if (e[0] <= t) lane = e[1]; });
    return lane;
  }
  var mine = { who: null, lane: 0 }; // en este aparato, tu ficha se mueve sin esperar a la sala

  window.TinkiMg.add({
    id: 'huaico', name: 'Que no te chape el huaico', online: true, waves: waves,
    rules: 'Cada uno se mueve con dos botones por 5 carriles. Las piedras avisan con su sombra y cada vez caen más rápido: una te saca. El último en pie gana 8 soles y el segundo 3; el primero en caer toma.',

    setup: function (a) {
      var d = a.d, n = a.players.length;
      d.seed = Math.floor(Math.random() * 1e9); d.log = {}; d.out = {}; d.next = 0;
      a.players.forEach(function (p, i) { d.log[p] = [[0, Math.round((i + 0.5) * LANES / n - 0.5)]]; });
      a.publish();
    },
    start: function (a) {
      var d = a.d, list = waves(d.seed);
      a.every(SEND_MS, function () {
        while (d.next < list.length && a.now() > list[d.next].t + JUDGE_MS) judge(a, list[d.next++]);
        if (!a.over && d.next === list.length) { close(a); return; }
        if (!a.over && d.dirty) { d.dirty = false; a.publish(); }
      });
    },
    pub: function (d) {
      var lanes = {};
      Object.keys(d.log).forEach(function (n) { lanes[n] = d.log[n][d.log[n].length - 1][1]; });
      return { seed: d.seed, lanes: lanes, out: d.out, end: LIMIT };
    },
    act: function (a, team, v) {
      var d = a.d, now = a.now(), lane = v.lane | 0;
      if (team in d.out || lane < 0 || lane >= LANES) return false;
      // la hora la pone su celular, pero nunca más de JUDGE_MS hacia atrás
      var log = d.log[team], at = Math.min(now, Math.max(+v.at || 0, now - JUDGE_MS, log[log.length - 1][0]));
      log.push([at, lane]);
      if (log.length > 12) log.splice(1, 1);
      d.dirty = true;
      return false; // se comparte junto con los demás, no toque por toque
    },

    pad: function (c) {
      var road = c.el.appendChild(c.make('div', 'hua')), lanes = [], i;
      road.setAttribute('aria-hidden', 'true');
      for (i = 0; i < LANES; i++) { var l = road.appendChild(c.make('div', 'hua__lane')); l.appendChild(c.make('i')); lanes.push(l); }
      var me = road.appendChild(c.make('b', 'hua__me')), msg = c.el.appendChild(c.make('p', 'mgx__msg'));
      msg.setAttribute('aria-live', 'polite');
      var keys = c.el.appendChild(c.make('div', 'hua__keys')), x = null, lane = null, sent = null, timer = null, last = 0, out = false, raf = 0;
      function button(dir, text) {
        var b = keys.appendChild(c.make('button', 'mgx-big', dir < 0 ? '◀' : '▶'));
        b.type = 'button'; b.setAttribute('aria-label', text);
        b.addEventListener('pointerdown', function (e) { e.preventDefault(); move(dir); });
        b.addEventListener('click', function (e) { if (e.detail === 0) move(dir); }); // teclado
        b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        return b;
      }
      var buttons = [button(-1, 'Izquierda'), button(1, 'Derecha')];
      function move(dir) {
        if (out || !c.playing()) return;
        var to = Math.max(0, Math.min(LANES - 1, lane + dir));
        if (to === lane) return;
        lane = mine.lane = to; c.buzz(12); place(); flush();
      }
      function place() { me.style.setProperty('--at', lane); }
      function flush() { // varios toques seguidos viajan en un solo aviso
        if (timer || sent === lane) return;
        var at = c.clock();
        timer = setTimeout(function () { timer = null; if (sent === lane) return; sent = lane; last = Date.now(); c.act({ lane: lane, at: Math.round(at) }); }, Math.max(0, last + SEND_MS - Date.now()));
      }
      function key(e) { if (e.key === 'ArrowLeft') move(-1); else if (e.key === 'ArrowRight') move(1); }
      document.addEventListener('keydown', key);
      (function loop() { // las sombras, con el reloj de este celular
        raf = requestAnimationFrame(loop);
        if (!x) return;
        var t = c.playing() ? c.clock() : -1, dark = [0, 0, 0, 0, 0], hit = [0, 0, 0, 0, 0];
        waves(x.seed).forEach(function (w) {
          var k = (t - w.t + w.warn) / w.warn;
          if (k > 0) w.lanes.forEach(function (n) { if (k <= 1) dark[n] = Math.max(dark[n], k); else if (t < w.t + 220) hit[n] = 1; });
        });
        lanes.forEach(function (l, n) { l.style.setProperty('--k', dark[n].toFixed(2)); l.classList.toggle('is-warn', dark[n] > 0); l.classList.toggle('is-hit', !!hit[n]); });
      })();
      return {
        update: function (nx, step) {
          x = nx;
          if (lane === null) { lane = sent = x.lanes[c.me]; var tk = c.token(c.me); if (tk) me.style.setProperty('--tc', window.TinkiParty.tokens[tk.token].color); mine = { who: c.me, lane: lane }; place(); }
          var now = c.me in x.out;
          if (now && !out) { c.buzz([120, 60, 260]); if (timer) clearTimeout(timer); mine.who = null; }
          out = now;
          road.classList.toggle('is-out', out);
          buttons.forEach(function (b) { b.disabled = out || step === 'end'; });
          var alive = Object.keys(x.lanes).length - Object.keys(x.out).length;
          msg.textContent = out ? '¡Te chapó el huaico!' : step === 'ready' ? 'Esquiva las sombras' : step === 'end' ? '¡Te salvaste!' : 'Quedan ' + alive + ' en pie';
        },
        destroy: function () { cancelAnimationFrame(raf); clearTimeout(timer); document.removeEventListener('keydown', key); if (mine.who === c.me) mine = { who: null, lane: 0 }; }
      };
    },

    rows: function (x, players) {
      return players.map(function (p) { var o = x.out[p.name]; return { name: p.name, value: o ? o / LIMIT : 1, text: o ? 'Cayó' : 'Carril ' + (x.lanes[p.name] + 1) }; });
    },

    // Bajan corriendo por la quebrada, hacia la cámara, con el barro detrás
    arena: function (k) {
      var T = k.THREE, sc = k.scene('#5a6f9c', '#e8c9a0', 15), cam = new T.PerspectiveCamera(38, 1, 0.5, 120), W = 2.5, who = {}, i;
      function laneX(l) { return (l - 2) * W; }
      var ground = new T.Group(), LEN = 24;
      for (i = 0; i < 4; i++) { // tramos que se repiten para dar la carrera
        var b = k.decor(), n;
        b.box('#a9794f', W * 5 + 0.6, 0.4, LEN, 0, -0.2, 0);
        for (n = 1; n < 5; n++) for (var d = 0; d < 6; d++) b.box('#c99a69', 0.12, 0.03, 2, (n - 2.5) * W, 0.02, -LEN / 2 + 2 + d * 4);
        [-1, 1].forEach(function (s) {
          b.box('#7d5a3c', 12, 1.2, LEN, s * (W * 2.5 + 6.2), 0.2, 0);
          for (var r = 0; r < 7; r++) b.rock(r % 2 ? '#8f6b49' : '#6f4f35', 0.9 + (r * 37 % 5) * 0.25, s * (W * 2.5 + 1.3 + (r * 53 % 7) * 0.6), 0.9, -LEN / 2 + r * 3.5, null, [r, r * 2, 0]);
          for (r = 0; r < 3; r++) b.cyl('#3f9c5e', 0.32, 0.36, 2.2, s * (W * 2.5 + 4 + r), 1.8, -8 + r * 7, null, 8); // cactus
        });
        var piece = k.solid(b.geometry()); piece.castShadow = false; ground.add(piece);
      }
      sc.add(ground);
      var h = k.decor(); // cerros
      for (i = 0; i < 9; i++) h.cone(i % 2 ? '#8a6a86' : '#77597a', 13, 17 + (i * 31 % 9), (i - 4) * 13, 3, -62, [0, i, 0], 5);
      sc.add(k.solid(h.geometry()));
      var mud = new T.Group(), mudMat = new T.MeshLambertMaterial({ color: '#6b4426' }), ball = new T.IcosahedronGeometry(1, 1), lumps = [];
      for (i = 0; i < 26; i++) { var m = new T.Mesh(ball, mudMat); m.position.set((i % 13 - 6) * 1.25, 0.5 + (i > 12 ? 1.6 : 0), -8.5 - (i > 12 ? 1.6 : 0)); m.scale.setScalar(1.5 + (i * 17 % 7) * 0.12); mud.add(m); lumps.push(m); }
      sc.add(mud);
      var rocks = [], stone = new T.IcosahedronGeometry(0.95, 0), stoneMat = new T.MeshLambertMaterial({ color: '#8d8896', flatShading: true });
      var spot = new T.CircleGeometry(1.05, 28), spotMat = new T.MeshBasicMaterial({ color: '#2a0a12', transparent: true, opacity: 0.6, depthWrite: false });
      var ringGeo = new T.RingGeometry(0.98, 1.14, 32), ringMat = new T.MeshBasicMaterial({ color: '#ff4d6d', transparent: true, depthWrite: false });
      for (i = 0; i < 14; i++) {
        var o = { rock: new T.Mesh(stone, stoneMat), spot: new T.Mesh(spot, spotMat), ring: new T.Mesh(ringGeo, ringMat) };
        o.rock.castShadow = true; o.spot.rotation.x = o.ring.rotation.x = -Math.PI / 2; o.spot.position.y = 0.05; o.ring.position.y = 0.06;
        sc.add(o.rock); sc.add(o.spot); sc.add(o.ring); rocks.push(o);
      }
      return {
        scene: sc, camera: cam,
        resize: function (w, hh) { var a = w / hh, z = Math.max(12.5, 8.6 / Math.tan(19 * Math.PI / 180) / a); cam.position.set(0, z * 0.62, z); cam.lookAt(0, 0.6, -1.5); },
        update: function (x, dt, t, players, step) {
          var run = step === 'play' || step === 'end' ? 9 + 9 * Math.min(1, t / LIMIT) : 0, z0 = (sc.userData.z = (sc.userData.z || 0) + run * dt) % LEN;
          ground.children.forEach(function (g, n) { g.position.z = 18 - n * LEN - z0; });
          lumps.forEach(function (m, n) { m.position.y = 0.5 + (n > 12 ? 1.6 : 0) + Math.sin(t / 170 + n * 1.7) * 0.35; m.rotation.x += dt * 3; });
          mud.position.z = -1.5 + 3 * Math.min(1, t / LIMIT);
          var used = 0;
          waves(x.seed).forEach(function (w) {
            var kk = (t - w.t + w.warn) / w.warn, after = (t - w.t) / 1000;
            if (step === 'ready' || kk <= 0 || after > 0.9) return;
            w.lanes.forEach(function (l) {
              var o = rocks[used++];
              if (!o) return;
              var fall = Math.max(0, 1 - kk); // cae acelerando: se ve venir
              o.rock.position.set(laneX(l), after < 0 ? 0.85 + 15 * (1 - (1 - fall) * (1 - fall)) : 0.85 + Math.abs(Math.sin(after * 7)) * 1.2 * (1 - after), after < 0 ? 0 : -after * run); // después se queda atrás con el suelo
              o.rock.rotation.set(t / 200 + l, t / 260, 0);
              o.rock.visible = true;
              o.spot.visible = o.ring.visible = after < 0;
              o.spot.position.x = o.ring.position.x = laneX(l);
              o.spot.scale.setScalar(Math.max(0.15, kk));
            });
          });
          for (; used < rocks.length; used++) rocks[used].rock.visible = rocks[used].spot.visible = rocks[used].ring.visible = false;
          var groups = {};
          players.forEach(function (p) {
            var g = who[p.name], out = x.out[p.name], lane = p.name === mine.who && !out ? mine.lane : x.lanes[p.name];
            if (!g) { g = who[p.name] = k.token(p, 0.95); g.position.set(laneX(lane), 0, 0); sc.add(g); }
            if (out) { // aplastado: el barro se lo lleva
              g.gone = (g.gone || 0) + dt;
              g.scale.y += (0.12 - g.scale.y) * Math.min(1, dt * 14);
              if (g.gone > 0.5) g.position.z -= run * dt;
              if (g.gone > 0.1 && !g.shown) { g.shown = true; g.tag.visible = false; k.burst(g.position, 20); }
              if (g.position.z < -13) g.visible = false;
              return;
            }
            var spotIn = groups[lane] = (groups[lane] || 0) + 1, side = ((spotIn - 1) % 2 ? 1 : -1) * (spotIn > 1 || players.filter(function (q) { return q.name !== p.name && !x.out[q.name] && x.lanes[q.name] === lane; }).length ? 0.55 : 0);
            g.position.x += (laneX(lane) + side - g.position.x) * Math.min(1, dt * 16);
            g.position.z += (Math.floor((spotIn - 1) / 2) * 1.2 - g.position.z) * Math.min(1, dt * 10);
            g.position.y = run ? Math.abs(Math.sin(t / 95 + p.name.length)) * 0.24 : 0;
            g.rotation.z = (g.position.x - laneX(lane) - side) * 0.18;
          });
        }
      };
    }
  });

  function judge(a, w) {
    var d = a.d, hit = a.players.filter(function (n) { return !(n in d.out) && w.lanes.indexOf(laneAt(d.log[n], w.t + 60)) !== -1; });
    if (!hit.length) return;
    hit.forEach(function (n) { d.out[n] = w.t; });
    d.dirty = true;
    if (a.players.length - Object.keys(d.out).length <= 1) close(a);
  }
  function close(a) {
    var d = a.d, J = window.TinkiMg.join, total = a.players.length;
    var last = function (n) { return n in d.out ? d.out[n] : Infinity; };
    var times = a.players.map(last).filter(function (t, i, all) { return all.indexOf(t) === i; }).sort(function (p, q) { return q - p; });
    var at = function (i) { return a.players.filter(function (n) { return last(n) === times[i]; }); };
    if (times.length === 1) {
      if (times[0] === Infinity) a.finish('¡Nadie cayó! Todos ganan 3 soles.', { soles: a.players.map(function (n) { return [n, 3]; }) });
      else a.finish('El huaico se llevó a todos juntos. ¡Todos toman!', { drinks: a.players.map(function (n) { return [n, 1]; }) });
      return;
    }
    var first = at(0), second = times.length > 2 ? at(1) : [], fell = at(times.length - 1);
    var text = J(first) + (first.length > 1 ? ' aguantaron más y ganan' : ' aguantó más y gana') + ' 8 soles. ' + (second.length ? J(second) + (second.length > 1 ? ' ganan' : ' gana') + ' 3. ' : '') + J(fell) + (fell.length > 1 ? ' cayeron primero y toman.' : total > 2 ? ' cayó primero y toma.' : ' toma.');
    a.finish(text, { soles: first.map(function (n) { return [n, 8]; }).concat(second.map(function (n) { return [n, 3]; })), drinks: fell.map(function (n) { return [n, 1]; }) });
  }
})();
