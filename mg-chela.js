// ============================================================
// Sirve la chela · Tinki Party
// Mantienes apretado para servir y sueltas justo en la línea.
// El llenado se mide en el celular de cada uno: el internet no afecta.
// ============================================================
(function () {
  'use strict';

  var FULL = 1.06;      // pasado de aquí, se derrama
  var LIMIT_MS = 15000; // quien no sirve a tiempo queda con el vaso vacío

  // Empieza lento y va tomando fuerza
  function level(ms, speed) { var s = ms / 1000; return Math.min(FULL, speed * (s * 0.7 + s * s * 0.28)); }
  function off(fill, line) { return fill >= FULL || fill < 0.02 ? 9 : Math.abs(fill - line); }
  function verdict(f, line) { return f >= FULL ? '¡Se derramó!' : f < 0.02 ? 'No sirvió' : off(f, line) < 0.02 ? '¡Clavado!' : 'A ' + percent(off(f, line)); }
  function percent(n) { return Math.max(1, Math.round(n * 100)) + ' %'; }

  window.TinkiMg.add({
    id: 'chela', name: 'Sirve la chela', level: level, FULL: FULL,
    rules: 'Mantén apretado para servir y suelta justo en la línea. Solo tienes un intento. El más cercano gana 8 soles; el más lejano toma, y si se derrama también.',

    setup: function (a) {
      a.d.line = 0.6 + Math.random() * 0.28;
      a.d.speed = 0.42 + Math.random() * 0.2;
      a.d.fills = {}; a.d.pour = {};
      a.d.turn = a.offline ? a.players[0] : null;
      a.publish();
    },
    start: function (a) {
      if (a.offline) return; // se pasa el celular sin apuro
      a.after(LIMIT_MS * a.hands, function () { a.players.forEach(function (n) { if (!(n in a.d.fills)) a.d.fills[n] = 0; }); close(a); });
    },
    pub: function (d) { return { line: d.line, speed: d.speed, fills: d.fills, pour: d.pour, turn: d.turn }; },
    act: function (a, team, v) {
      var d = a.d;
      if (team in d.fills || (a.offline && team !== d.turn)) return false;
      if (v.pour) { d.pour[team] = Math.round(a.now()); a.publish(); return true; }
      if (!(v.fill >= 0)) return false;
      d.fills[team] = Math.min(FULL, +v.fill);
      var left = a.players.filter(function (n) { return !(n in d.fills); });
      if (a.offline && left.length) a.after(1700, function () { d.turn = left[0]; a.publish(); });
      if (left.length) a.publish(); else close(a);
      return true;
    },

    pad: function (c) {
      var glass = c.el.appendChild(c.make('div', 'chela'));
      var beer = glass.appendChild(c.make('div', 'chela__beer'));
      beer.appendChild(c.make('i'));
      glass.appendChild(c.make('div', 'chela__line'));
      var msg = c.el.appendChild(c.make('p', 'mgx__msg'));
      msg.setAttribute('aria-live', 'polite');
      var b = c.el.appendChild(c.make('button', 'mgx-big', 'Mantén apretado'));
      b.type = 'button';
      var x = null, who = null, from = 0, done = false, raf = 0;
      function show(f) { glass.style.setProperty('--fill', Math.min(1, f)); glass.classList.toggle('is-spill', f >= FULL); }
      function loop() {
        if (!from) return;
        var f = level(performance.now() - from, x.speed);
        show(f);
        if (f >= FULL) end(); else raf = requestAnimationFrame(loop);
      }
      function begin(e) {
        if (e) e.preventDefault();
        if (from || done || !c.playing()) return;
        if (e && e.pointerId !== undefined) try { b.setPointerCapture(e.pointerId); } catch (err) {}
        from = performance.now();
        b.classList.add('is-down');
        b.textContent = '¡Suelta en la línea!';
        c.act({ who: who, pour: 1 });
        loop();
      }
      function end() {
        if (!from) return;
        var f = level(performance.now() - from, x.speed);
        from = 0; done = true;
        cancelAnimationFrame(raf);
        show(f);
        b.classList.remove('is-down');
        b.disabled = true;
        c.buzz(f >= FULL ? [80, 40, 200] : 40);
        msg.textContent = f >= FULL ? '¡Se derramó!' : off(f, x.line) < 0.02 ? '¡Clavado!' : 'Quedaste a ' + percent(off(f, x.line)) + ' de la línea';
        b.textContent = 'Listo';
        c.act({ who: who, fill: f });
        setTimeout(function () { if (done) c.focus(false); }, 700);
      }
      b.addEventListener('pointerdown', begin);
      b.addEventListener('pointerup', end);
      b.addEventListener('pointercancel', end);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      b.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) begin(e); });
      b.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); end(); } });
      return {
        update: function (nx, step) {
          x = nx;
          glass.style.setProperty('--line', x.line);
          var next = c.offline ? x.turn : c.me;
          if (next !== who) {
            who = next; done = who in x.fills; show(done ? x.fills[who] : 0);
            b.textContent = done ? 'Listo' : 'Mantén apretado';
            msg.textContent = c.offline ? 'Le toca a ' + who : '';
          }
          b.disabled = done || step !== 'play';
          if (!done) c.focus(true); else if (step === 'end') c.focus(false);
          if (step === 'play' && !done && !from && !c.offline) msg.textContent = 'Un solo intento';
        },
        destroy: function () { cancelAnimationFrame(raf); }
      };
    },

    rows: function (x, players) {
      return players.map(function (p) {
        var f = x.fills[p.name];
        return { name: p.name, value: f || 0, text: f === undefined ? (x.pour[p.name] !== undefined ? 'Sirviendo…' : 'Falta') : verdict(f, x.line) };
      });
    },

    // Un vaso gigante por jugador sobre la barra de la bodega
    arena: function (k) {
      var T = k.THREE, sc = k.scene('#3a1f66', '#f0a878'), cups = {}, cam = new T.PerspectiveCamera(34, 1, 0.5, 90), span = 6;
      var b = k.decor();
      b.box('#6b3f22', 60, 0.8, 7, 0, -0.4, 0); b.box('#8a5a34', 60, 0.18, 7.3, 0, 0.02, 0);
      b.box('#4a2a63', 60, 16, 0.6, 0, 6, -7);
      for (var s = 0; s < 3; s++) b.box('#6b3f22', 34, 0.3, 1.2, 0, 3 + s * 2.6, -6.2);
      for (var i = 0; i < 48; i++) { // botellas de la repisa
        var bx = (i % 16 - 7.5) * 2.05, by = 3.15 + Math.floor(i / 16) * 2.6, c = ['#2f8f57', '#8a5a24', '#ff4d6d', '#5b8cff', '#f4b93f'][(i * 7) % 5];
        b.cyl(c, 0.3, 0.32, 1.1, bx, by + 0.55, -6.2, null, 10); b.cyl(c, 0.1, 0.14, 0.5, bx, by + 1.35, -6.2, null, 8);
      }
      sc.add(k.solid(b.geometry()));
      var amber = new T.MeshLambertMaterial({ color: '#f5a91f', emissive: '#a85f00', emissiveIntensity: 0.5 });
      var glassMat = new T.MeshLambertMaterial({ color: '#dfeaff', transparent: true, opacity: 0.26, side: T.DoubleSide, depthWrite: false });
      var foamMat = new T.MeshLambertMaterial({ color: '#fffaf0' }), lineMat = new T.MeshBasicMaterial({ color: '#ffd34d' });
      var H = 3;
      function cup(p, i, n) {
        var g = new T.Group(), rows = n > 5 ? 2 : 1, per = Math.ceil(n / rows), row = Math.floor(i / per), inRow = row ? n - per : per;
        g.position.set((i % per - (inRow - 1) / 2) * 3.1, row ? 0 : 0.1, rows > 1 ? (row ? 1.9 : -1.6) : 0);
        span = Math.max(span, per * 3.1);
        var wall = new T.Mesh(new T.CylinderGeometry(1.02, 0.8, H, 28, 1, true), glassMat); wall.position.y = H / 2 + 0.12; wall.renderOrder = 3;
        var foot = new T.Mesh(new T.CylinderGeometry(0.84, 0.84, 0.14, 28), foamMat); foot.position.y = 0.1;
        var beer = new T.Mesh(new T.CylinderGeometry(0.96, 0.76, 1, 28), amber); beer.castShadow = true;
        var foam = new T.Mesh(new T.CylinderGeometry(0.98, 0.96, 0.24, 28), foamMat);
        var line = new T.Mesh(new T.TorusGeometry(1.03, 0.055, 8, 40), lineMat); line.rotation.x = Math.PI / 2;
        var jet = new T.Mesh(new T.CylinderGeometry(0.1, 0.13, 5, 8), amber);
        var puddle = new T.Mesh(new T.CylinderGeometry(1.5, 1.6, 0.05, 28), foamMat); puddle.position.y = 0.13;
        var who = k.token(p, 0.62); who.position.set(0, 0.1, 1.55);
        [wall, foot, beer, foam, line, jet, puddle, who].forEach(function (m) { g.add(m); });
        sc.add(g);
        return { g: g, beer: beer, foam: foam, line: line, jet: jet, puddle: puddle, fill: 0, tag: null };
      }
      return {
        scene: sc, camera: cam,
        resize: function (w, h) {
          var tall = h > w ? 1.25 : 1;
          cam.position.set(0, 5.6, Math.max(12.5, (span / 2 + 1.5) / Math.tan(17 * Math.PI / 180) / (w / h)) * tall); cam.lookAt(0, 1.9, 0);
        },
        update: function (x, dt, t, players, step) {
          players.forEach(function (p, i) {
            var c = cups[p.name] || (cups[p.name] = cup(p, i, players.length));
            var f = x.fills[p.name], pouring = f === undefined && x.pour[p.name] !== undefined;
            var goal = f !== undefined ? f : pouring ? Math.min(FULL - 0.01, level(t - x.pour[p.name], x.speed)) : 0;
            c.fill += (goal - c.fill) * Math.min(1, dt * 14);
            var h = Math.max(0.001, Math.min(1, c.fill) * H * 0.96);
            c.beer.scale.y = h; c.beer.position.y = 0.16 + h / 2; c.beer.visible = c.fill > 0.01;
            c.foam.position.y = 0.2 + h; c.foam.visible = c.fill > 0.03;
            c.line.position.y = 0.16 + x.line * H * 0.96;
            c.jet.visible = pouring; c.jet.position.y = 0.2 + h + 2.5;
            c.puddle.visible = f >= FULL; if (f >= FULL) c.puddle.scale.setScalar(Math.min(1, (c.puddle.scale.x < 1 ? c.puddle.scale.x : 0.2) + dt * 2));
            if (f !== undefined && !c.tag) {
              c.tag = k.label(verdict(f, x.line), { color: off(f, x.line) === 9 ? '#ff9db0' : '#ffd34d', size: 0.72, order: 9 });
              c.tag.position.y = H + 1.1; c.g.add(c.tag);
              if (step === 'play' && off(f, x.line) < 0.02) k.burst(c.g.position, 50);
            }
          });
        }
      };
    }
  });

  function close(a) {
    var d = a.d, names = a.players;
    var gap = function (n) { return off(d.fills[n], d.line); };
    var best = Math.min.apply(null, names.map(gap)), worst = Math.max.apply(null, names.map(gap));
    var spilled = names.filter(function (n) { return d.fills[n] >= FULL; });
    var winners = best === 9 ? [] : names.filter(function (n) { return gap(n) === best; });
    var losers = best === worst && best !== 9 ? [] : names.filter(function (n) { return gap(n) === worst || gap(n) === 9; });
    var J = window.TinkiMg.join;
    var text = (winners.length ? J(winners) + (winners.length > 1 ? ' quedaron' : ' quedó') + ' más cerca de la línea y ' + (winners.length > 1 ? 'ganan' : 'gana') + ' 8 soles. ' : (spilled.length === names.length ? '¡A todos se les derramó! ' : 'Nadie acertó. ')) +
      (losers.length ? J(losers) + (losers.length > 1 ? ' toman' : ' toma') + (spilled.length && winners.length ? (spilled.length === losers.length ? ': se le' + (spilled.length > 1 ? 's' : '') + ' derramó.' : '.') : '.') : '');
    a.finish(text.trim(), { soles: winners.map(function (n) { return [n, 8]; }), drinks: losers.map(function (n) { return [n, 1]; }) });
  }
})();
