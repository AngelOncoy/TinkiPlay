// ============================================================
// ¿Cuánto cuesta? · Tinki Party
// Tres productos peruanos: cada uno pone su precio en secreto y gana
// quien queda más cerca. La lista está en precios.js.
// ============================================================
(function () {
  'use strict';

  var ITEMS = 3, ASK_MS = 22000, SHOW_MS = 5200, EXACT = 0.05;
  var used = []; // no se repiten hasta que salgan todos

  function money(n) { return 'S/ ' + (n % 1 ? n.toFixed(2) : String(n)); }
  // Qué tan lejos quedó, en proporción: 0 exacto, 1 o más es el doble o no respondió
  function miss(guess, price) { return guess === null || guess === undefined ? 1 : Math.min(1, Math.abs(guess - price) / price); }
  function draw() {
    var all = window.PRECIOS || [];
    if (all.length - used.length < ITEMS) used = [];
    var out = [];
    while (out.length < ITEMS) {
      var i = Math.floor(Math.random() * all.length);
      if (used.indexOf(i) === -1) { used.push(i); out.push(all[i]); }
    }
    return out;
  }

  function ask(a) {
    var d = a.d;
    d.phase = 'ask';
    d.guess = {};
    d.end = a.offline ? null : a.now() + ASK_MS * a.hands;
    d.turn = a.offline ? a.players[0] : null;
    a.publish();
    var n = d.i;
    if (!a.offline) a.after(ASK_MS * a.hands + 700, function () { if (d.i === n && d.phase === 'ask') show(a); });
  }
  function show(a) {
    var d = a.d, price = d.items[d.i][1];
    d.phase = 'show'; d.end = null; d.turn = null;
    a.players.forEach(function (p) {
      var m = miss(d.guess[p], price);
      d.miss[p] += m;
      if (m <= EXACT / 5) d.exact[p]++;
    });
    a.publish();
    a.after(SHOW_MS, function () { d.i++; if (d.i < ITEMS) ask(a); else { d.i--; close(a); } });
  }
  function close(a) {
    var d = a.d, J = window.TinkiMg.join, names = a.players;
    var v = names.map(function (n) { return d.miss[n]; }), lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    var win = lo >= ITEMS ? [] : names.filter(function (n) { return d.miss[n] === lo; });
    var lose = lo === hi && win.length ? [] : names.filter(function (n) { return d.miss[n] === hi; });
    var hits = names.filter(function (n) { return d.exact[n]; });
    var soles = win.map(function (n) { return [n, 8]; }).concat(hits.map(function (n) { return [n, 5 * d.exact[n]]; }));
    a.finish((win.length ? J(win) + (win.length > 1 ? ' son los más caseros' : ' es el más casero') + ' y ' + (win.length > 1 ? 'ganan' : 'gana') + ' 8 soles. ' : 'Nadie sabe cuánto cuesta nada. ') +
      (hits.length ? J(hits) + (hits.length > 1 ? ' dieron' : ' dio') + ' en el precio exacto: 5 soles más. ' : '') +
      (lose.length ? J(lose) + (lose.length > 1 ? ' toman' : ' toma') + ' por no ir al mercado.' : ''), { soles: soles, drinks: lose.map(function (n) { return [n, 1]; }) });
  }

  window.TinkiMg.add({
    id: 'cuesta', name: '¿Cuánto cuesta?', miss: miss,
    rules: 'Salen 3 productos. Pon tu precio en secreto antes de que acabe el tiempo. Quien queda más cerca en total gana 8 soles, y cada precio exacto da 5 más. El más lejano toma.',

    setup: function (a) {
      a.d.items = draw(); a.d.i = 0; a.d.phase = 'ask'; a.d.guess = {}; a.d.miss = {}; a.d.exact = {};
      a.players.forEach(function (n) { a.d.miss[n] = 0; a.d.exact[n] = 0; });
      a.publish();
    },
    start: function (a) { ask(a); },
    // El precio y lo que puso cada uno recién salen al mostrar
    pub: function (d) {
      var open = d.phase === 'show';
      return { i: d.i, item: d.items[d.i][0], pic: d.items[d.i][2], phase: d.phase, end: d.end, turn: d.turn, done: Object.keys(d.guess), guess: open ? d.guess : null, price: open ? d.items[d.i][1] : null, miss: open ? d.miss : null, year: window.PRECIOS_ANIO };
    },
    act: function (a, team, v) {
      var d = a.d, n = Math.round(+v.price * 100) / 100;
      if (d.phase !== 'ask' || team in d.guess || (a.offline && team !== d.turn) || !(n >= 0 && n < 10000)) return false;
      d.guess[team] = n;
      var left = a.players.filter(function (p) { return !(p in d.guess) && (a.offline || a.online(p)); });
      if (!left.length) show(a);
      else { if (a.offline) d.turn = left[0]; a.publish(); }
      return true;
    },

    pad: function (c) {
      var title = c.el.appendChild(c.make('p', 'cuesta__item'));
      var out = c.el.appendChild(c.make('output', 'cuesta__price', 'S/ 0'));
      var msg = c.el.appendChild(c.make('p', 'mgx__msg'));
      msg.setAttribute('aria-live', 'polite');
      var keys = c.el.appendChild(c.make('div', 'cuesta__keys'));
      var text = '', x = null, sent = null;
      function who() { return c.offline ? x.turn : c.me; }
      function paint() {
        var open = c.playing() && x.phase === 'ask' && x.done.indexOf(who()) === -1 && sent !== x.i + who();
        out.textContent = 'S/ ' + (text || '0');
        keys.querySelectorAll('button').forEach(function (b) { b.disabled = !open || (b === ok && !(+text > 0)); });
        keys.classList.toggle('hidden', x.phase === 'show');
      }
      function press(k) {
        if (k === 'x') text = text.slice(0, -1);
        else if (k === '.') { if (text.indexOf('.') === -1) text = (text || '0') + '.'; }
        else if (/\.\d\d$/.test(text) || text.replace(/\..*/, '').length >= 4 && text.indexOf('.') === -1) return;
        else text = (text === '0' ? '' : text) + k;
        c.buzz(12);
        paint();
      }
      '123456789.0x'.split('').forEach(function (k) {
        var b = keys.appendChild(c.make('button', '', k === 'x' ? '⌫' : k));
        b.type = 'button';
        if (k === 'x') b.setAttribute('aria-label', 'Borrar');
        b.addEventListener('click', function () { press(k); });
      });
      var ok = keys.appendChild(c.make('button', 'cuesta__ok', 'Poner precio'));
      ok.type = 'button';
      ok.addEventListener('click', function () {
        if (!(+text > 0)) return;
        var bid = { who: who(), price: +text };
        sent = x.i + bid.who;
        if (!c.offline) msg.textContent = 'Listo. Esperando a los demás.';
        paint();
        c.act(bid); // al final: si este celular manda, responde al instante
      });
      var turn = null;
      return {
        update: function (nx, step) {
          var fresh = !x || x.i !== nx.i || (x.phase !== nx.phase && nx.phase === 'ask') || turn !== nx.turn;
          x = nx; turn = nx.turn;
          title.textContent = x.item;
          if (fresh && x.phase === 'ask') { text = ''; msg.textContent = c.offline && x.turn ? 'Le toca a ' + x.turn + '. Que nadie mire.' : 'Producto ' + (x.i + 1) + ' de ' + ITEMS; }
          if (x.phase === 'show') {
            var g = c.offline ? null : x.guess[c.me];
            out.textContent = money(x.price);
            msg.textContent = c.offline ? 'Precio referencial de ' + x.year : g === undefined ? 'No pusiste precio' : miss(g, x.price) <= EXACT / 5 ? '¡Exacto!' : 'Tú pusiste ' + money(g);
          }
          c.focus(x.phase === 'ask' && step !== 'end');
          paint();
          if (x.phase === 'show') out.textContent = money(x.price);
        }
      };
    },

    rows: function (x, players) {
      return players.map(function (p) {
        var g = x.guess && x.guess[p.name], has = x.done.indexOf(p.name) !== -1;
        return { name: p.name, value: x.guess ? 1 - miss(g, x.price) : has ? 1 : 0, text: x.guess ? (g === undefined ? 'Nada' : money(g)) : has ? 'Listo' : 'Pensando' };
      });
    },

    // Puesto de mercado: el producto gira al centro y cada ficha tiene su cartel
    arena: function (k) {
      var T = k.THREE, sc = k.scene('#ff9e6d', '#ffe0a8'), cam = new T.PerspectiveCamera(34, 1, 0.5, 90), seats = {}, count = 0, shown = {};
      var b = k.decor(), i;
      b.box('#c98b57', 60, 0.6, 40, 0, -0.3, 0);
      for (i = -9; i <= 9; i++) b.box(i % 2 ? '#ba7c49' : '#d79a64', 3, 0.02, 40, i * 3, 0.02, 0);
      b.box('#7a4b26', 17, 2.4, 2.6, 0, 1.2, -6.4); b.box('#f6f0e4', 17.6, 0.24, 3.2, 0, 2.5, -6.4);
      [-8.4, 8.4].forEach(function (x) { b.box('#7a4b26', 0.36, 9, 0.36, x, 4.5, -7.4); });
      for (i = 0; i < 12; i++) b.box(i % 2 ? '#f6f0e4' : '#ff4d6d', 1.5, 0.16, 4.4, (i - 5.5) * 1.5, 8.2, -5.8, [0.32, 0, 0]);
      for (i = 0; i < 6; i++) { // cajones con fruta
        var fx = (i - 2.5) * 2.7;
        if (Math.abs(fx) < 2.4) continue;
        b.box('#a86a34', 2.2, 0.5, 1.7, fx, 2.9, -6.1);
        for (var q = 0; q < 9; q++) b.ball(['#38b877', '#ff9f43', '#ffd34d', '#ff4d6d'][i % 4], 0.33, fx - 0.7 + (q % 3) * 0.7, 3.3, -6.6 + Math.floor(q / 3) * 0.5);
      }
      sc.add(k.solid(b.geometry()));
      var SHAPES = {
        plato: function (d) { d.cyl('#f6f0e4', 1.5, 1.0, 0.24, 0, 0, 0, null, 28); d.ball('#b5651d', 0.72, -0.2, 0.45, 0, [1.2, 0.8, 1]); d.ball('#c97a2b', 0.34, 0.55, 0.4, 0.3); for (var n = 0; n < 8; n++) d.box('#ffd34d', 0.14, 0.14, 0.8, -0.9 + n * 0.17, 0.25, 0.75, [0, n * 0.7, 0]); d.ball('#38b877', 0.3, 0.8, 0.3, -0.4, [1.2, 0.6, 1]); },
        botella: function (d) { d.cyl('#7a4b16', 0.62, 0.62, 1.7, 0, 0.1, 0, null, 20); d.cyl('#7a4b16', 0.24, 0.6, 0.6, 0, 1.2, 0, null, 20); d.cyl('#7a4b16', 0.22, 0.24, 0.6, 0, 1.75, 0, null, 16); d.cyl('#f4b93f', 0.27, 0.27, 0.16, 0, 2.1, 0, null, 16); d.cyl('#f6f0e4', 0.64, 0.64, 0.8, 0, 0.1, 0, null, 20); d.cyl('#ff4d6d', 0.65, 0.65, 0.22, 0, 0.1, 0, null, 20); },
        vaso: function (d) { d.cyl('#8b5cf6', 0.8, 0.6, 1.7, 0, 0.4, 0, null, 22); d.cyl('#fffaf0', 0.82, 0.8, 0.2, 0, 1.3, 0, null, 22); d.cyl('#ff4d6d', 0.07, 0.07, 1.5, 0.3, 1.8, 0, [0, 0, -0.25], 8); d.cyl('#38b877', 0.42, 0.42, 0.1, -0.6, 1.5, 0.2, [1.2, 0, 0.4], 18); },
        gas: function (d) { d.cyl('#5b8cff', 0.86, 0.86, 1.3, 0, 0.4, 0, null, 24); d.ball('#5b8cff', 0.86, 0, 1.05, 0, [1, 0.45, 1]); d.ball('#5b8cff', 0.86, 0, -0.25, 0, [1, 0.35, 1]); d.ring('#3f63c9', 0.42, 0.08, 0, 1.65, 0, [Math.PI / 2, 0, 0]); d.cyl('#f4b93f', 0.12, 0.16, 0.5, 0, 1.5, 0, null, 10); d.cyl('#f6f0e4', 0.87, 0.87, 0.3, 0, 0.4, 0, null, 24); },
        saco: function (d) { d.ball('#f0dfba', 0.95, 0, 0.35, 0, [1, 1.1, 0.75]); d.cyl('#f0dfba', 0.5, 0.36, 0.5, 0, 1.45, 0, null, 14); d.cyl('#ff4d6d', 0.4, 0.4, 0.14, 0, 1.25, 0, null, 14); d.box('#38b877', 0.9, 0.7, 0.1, 0, 0.35, 0.7); },
        fruta: function (d) { d.ball('#38b877', 0.55, -0.55, 0.05, 0.1); d.ball('#7fd13b', 0.55, 0.5, 0.05, 0.25); d.ball('#ffd34d', 0.55, 0, 0.1, -0.5); d.ball('#38b877', 0.55, 0, 0.85, 0); d.add(d.leaf(0.7, 0.2), '#249a5c', 0, 1.4, 0, [0, 0.4, 0.5]); },
        caja: function (d) { d.box('#f4b93f', 1.5, 1.7, 0.9, 0, 0.45, 0); d.box('#f6f0e4', 1.52, 0.5, 0.92, 0, 0.5, 0); d.box('#ff4d6d', 1.53, 0.16, 0.93, 0, 1.1, 0); d.box('#241a3d', 0.5, 0.08, 0.94, 0, 0.5, 0); },
        pan: function (d) { d.ball('#c97a2b', 0.95, 0, 0.75, 0, [1.15, 0.6, 1]); d.cyl('#38b877', 1.05, 1.05, 0.1, 0, 0.42, 0, null, 18); d.cyl('#8c3a24', 1.0, 1.0, 0.24, 0, 0.24, 0, null, 18); d.cyl('#d9944a', 1.05, 0.95, 0.34, 0, -0.06, 0, null, 18); for (var n = 0; n < 7; n++) d.ball('#fff3d6', 0.05, Math.cos(n * 2) * 0.55, 1.22 - Math.abs(Math.cos(n * 2)) * 0.12, Math.sin(n * 2.4) * 0.4); }
      };
      var prop = new T.Group(), tag = null, name = null, item = null;
      prop.position.set(0, 3.4, -4.6);
      sc.add(prop);
      function setItem(x) {
        while (prop.children.length) { prop.children[0].geometry.dispose(); prop.remove(prop.children[0]); }
        if (x.pic === 'combi') { var o = k.solid(k.ficha('combi')); o.scale.setScalar(1.7); prop.add(o); }
        else { var d = k.decor(); (SHAPES[x.pic] || SHAPES.caja)(d); prop.add(k.solid(d.geometry())); }
        if (name) sc.remove(name);
        name = k.label(x.item, { bg: '#241a3d', color: '#fff6e2', size: 0.95, order: 8 }); name.position.set(0, 7.1, -3.6); sc.add(name);
        fitName();
      }
      function fitName() { if (name) { var w = name.scale.x, max = cam.aspect < 1.2 ? 7.4 : 12; if (w > max) name.scale.multiplyScalar(max / w); } }
      return {
        scene: sc, camera: cam,
        resize: function (w, h) { var a = w / h; cam.position.set(0, 6.2, Math.max(16, 11 / a + Math.max(0, count - 4) * 1.2 / a + 8)); cam.lookAt(0, 2.9, -2); fitName(); },
        update: function (x, dt, t, players) {
          if (item !== x.i) { item = x.i; setItem(x); Object.keys(shown).forEach(function (n) { if (shown[n].sprite) seats[n].remove(shown[n].sprite); }); shown = {}; if (tag) { sc.remove(tag); tag = null; } prop.scale.setScalar(0.1); }
          prop.scale.setScalar(Math.min(1, prop.scale.x + dt * 3));
          prop.rotation.y += dt * 0.9;
          count = players.length;
          players.forEach(function (p, i) {
            var g = seats[p.name];
            if (!g) { g = seats[p.name] = k.token(p, 1.05); var gap = Math.min(2.7, 14 / count); g.position.set((i - (count - 1) / 2) * gap, 0, 2.2 + (i % 2 && count > 5 ? -1.2 : 0)); sc.add(g); }
            var state = x.guess ? 'g' : x.done.indexOf(p.name) !== -1 ? 'ok' : '';
            var cur = shown[p.name] || (shown[p.name] = { state: '' });
            if (cur.state !== state) {
              cur.state = state;
              if (cur.sprite) g.remove(cur.sprite);
              cur.sprite = null;
              if (state) {
                var v = x.guess && x.guess[p.name], close = x.guess && miss(v, x.price) < 0.12;
                cur.sprite = k.label(state === 'ok' ? 'Listo' : v === undefined ? 'Nada' : money(v), { bg: state === 'ok' ? '#38d996' : close ? '#ffd34d' : '#fff6e2', color: '#1a0f2e', size: 0.62, order: 7 });
                cur.sprite.position.y = 3; g.add(cur.sprite);
                if (close) k.burst(g.position, 24);
              }
            }
            g.position.y = x.turn === p.name ? Math.abs(Math.sin(t / 220)) * 0.2 : 0;
          });
          if (x.price !== null && !tag) { tag = k.label(money(x.price), { color: '#ffd34d', size: 2, order: 10 }); tag.position.set(0, 4.7, -2.2); sc.add(tag); }
        }
      };
    }
  });
})();
