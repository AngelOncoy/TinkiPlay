// ============================================================
// Mesa de cartas compartida (tinkuno.js, golpeado.js y blackjack.js)
//
// - Siempre en horizontal: con el celular parado se dibuja girada.
// - La mesa se arma una vez y luego se actualiza por partes: así las
//   cartas del montón se quedan donde cayeron y un toque no se pierde.
// - Rivales arriba, mazo y montón al centro, mi mano en abanico.
// ============================================================
(function () {
  'use strict';

  var HAND_ROW = 20; // cartas por fila en la mano
  var UPRIGHT = window.matchMedia('(orientation: portrait)');
  var CALM = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Naipes: una carta es 'valor-palo-copia', por ejemplo 'K-corazon-1'
  var SUITS = ['corazon', 'trebol', 'oro', 'pica'];
  var SUIT_NAMES = { corazon: 'corazón', oro: 'oro', trebol: 'trébol', pica: 'pica' };
  var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var PLAIN = ['2', 'J', 'Q', '8']; // sin la cinta de efecto (cards/normal/)

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function btn(label, cls, onClick) {
    var b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function cardBack(cls) {
    var img = el('img', cls);
    img.src = '/cards/dorso.svg';
    img.alt = '';
    img.draggable = false;
    return img;
  }
  function baraja(copy) {
    var d = [];
    SUITS.forEach(function (s) { RANKS.forEach(function (r) { d.push(r + '-' + s + '-' + copy); }); });
    return d;
  }
  function naipeName(id) { var p = id.split('-'); return p[0] + ' de ' + SUIT_NAMES[p[1]]; }
  function naipe(tag, id) {
    var c = el(tag, 'tu-card tu-naipe'), p = id.split('-');
    if (tag === 'button') c.type = 'button';
    var img = el('img');
    img.src = '/cards/' + (PLAIN.indexOf(p[0]) !== -1 ? 'normal/' : '') + p[0] + '-' + p[1] + '.svg';
    img.alt = naipeName(id);
    img.draggable = false;
    c.appendChild(img);
    return c;
  }
  // Cada carta cae siempre igual en todos los celulares: sale de su propio id
  function landing(id) {
    var h = 7;
    for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
    return { x: h % 41 - 20, y: h % 19 - 9, r: h % 57 - 28 };
  }

  // Con el celular parado la mesa está girada 90°: el eje X de la mesa es el Y
  // de la pantalla. Convierte un desplazamiento de pantalla a uno de la mesa.
  function toTable(dx, dy) { return UPRIGHT.matches ? { x: dy, y: -dx } : { x: dx / zoom, y: dy / zoom }; }

  // La mesa está pensada para el alto de un celular echado. En una compu o una
  // tele se agranda entera, para que se lea de lejos.
  var DESIGN = { w: 860, h: 430 };
  var zoom = 1;
  function fitScreen() {
    var side = document.getElementById('tv-side');
    var w = window.innerWidth - (side ? side.offsetWidth : 0), h = window.innerHeight;
    zoom = window.innerWidth < 900 || h < 500 ? 1 : Math.max(1, Math.min(w / DESIGN.w, h / DESIGN.h));
    document.documentElement.style.setProperty('--zoom', zoom);
  }
  window.addEventListener('resize', fitScreen);
  document.addEventListener('tinki:screen', fitScreen);
  fitScreen();
  function center(rect) { return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; }
  function between(from, to) {
    var a = center(from), b = center(to);
    return toTable(b.x - a.x, b.y - a.y);
  }

  // Botón que pide un segundo toque: evita botar la ronda sin querer
  function twoTaps(label, onSure) {
    var sure = false;
    var b = btn(label, 'btn btn-secondary', function () {
      if (sure) { sure = false; b.textContent = label; onSure(); return; }
      sure = true;
      b.textContent = '¿Seguro? Toca otra vez';
      setTimeout(function () { sure = false; b.textContent = label; }, 3000);
    });
    return b;
  }

  // Lo que toda mesa tiene. opts: { send, isHost, rules, deckLabel, deckTitle }
  function build(root, opts) {
    var v = root._tu = { game: opts.game, isHost: !!opts.isHost, send: opts.send, seq: null, from: null, keys: {} };
    root.innerHTML = '';
    v.box = el('div', 'tu');
    v.seats = el('div', 'tu-seats');
    v.table = el('div', 'tu-table');
    v.pile = el('div', 'tu-pile');
    v.deck = btn('', 'tu-deck', function () { v.send('draw'); });
    v.deck.setAttribute('aria-label', opts.deckTitle);
    v.deck.appendChild(cardBack('tu-deck__card'));
    v.deck.appendChild(cardBack('tu-deck__card'));
    v.deck.appendChild(el('span', 'tu-deck__label', opts.deckLabel));
    v.toast = el('div', 'tu-toast');
    v.toast.setAttribute('aria-live', 'polite');
    v.rules = el('div', 'tu-rules hidden');
    v.rules.innerHTML = opts.rules;
    var foot = el('div', 'tu-rules__foot');
    foot.appendChild(btn('Entendido', 'btn btn-primary', function () { v.rules.classList.add('hidden'); }));
    foot.appendChild(window.TinkiPlay.sound.button('btn btn-secondary', true));
    if (opts.isHost) foot.appendChild(twoTaps('Repartir de nuevo', function () { v.rules.classList.add('hidden'); v.send('restart'); }));
    v.rules.appendChild(foot);
    v.help = btn('?', 'tu-help', function () { v.rules.classList.remove('hidden'); });
    v.help.setAttribute('aria-label', 'Reglas');
    v.exit = btn('', 'tu-exit', function () { history.back(); }); // navegacion.js avisa si es invitado
    v.exit.innerHTML = window.TinkiPlay.icon('back');
    v.exit.setAttribute('aria-label', 'Salir de la mesa');
    v.invite = btn('', 'tu-invite', function () {}); // lo abre sala.js
    v.invite.innerHTML = window.TinkiPlay.icon('people');
    v.invite.setAttribute('aria-label', 'Sumar gente');
    v.invite.setAttribute('data-sala', '');
    v.table.appendChild(v.pile);
    v.table.appendChild(v.deck);
    v.log = el('p', 'tu-log');
    v.turn = el('p', 'tu-turn');
    v.info = el('div', 'tu-info');
    [v.turn, v.log].forEach(function (n) { v.info.appendChild(n); });
    v.actions = el('div', 'tu-actions');
    v.hand = el('div', 'tu-hand');
    var turnPhone = el('div', 'tu-turnphone', 'Gira tu celular');
    [v.exit, v.help, v.invite, v.seats, v.info, v.table, v.actions, v.hand, v.toast, v.rules, turnPhone]
      .forEach(function (n) { v.box.appendChild(n); });
    root.appendChild(v.box);
    return v;
  }

  // ¿La mesa ya armada en root sirve? No si es de otro juego o cambió quién manda
  function isMine(root, name, opts) {
    var v = root._tu;
    return !!v && v.game === name && v.box.parentNode === root && v.isHost === !!opts.isHost;
  }

  // Ejecuta draw() solo si cambió algo de lo que depende
  function when(v, name, deps, draw) {
    var key = JSON.stringify(deps);
    if (v.keys[name] === key) return;
    v.keys[name] = key;
    draw();
  }

  // Rivales en el orden de la mesa, empezando por el que sigue de mí
  function seatsFor(pub, me) {
    var i = pub.players.map(function (p) { return p.name; }).indexOf(me);
    return i === -1 ? pub.players : pub.players.slice(i + 1).concat(pub.players.slice(0, i));
  }
  function drawSeats(v, pub, me) {
    v.seats.textContent = '';
    seatsFor(pub, me).forEach(function (p) {
      var on = p.name === pub.turn && pub.phase === 'play';
      var seat = el('div', 'tu-seat' + (on ? ' is-turn' : '') + (p.online ? '' : ' is-off'));
      seat._name = p.name;
      var fan = el('div', 'tu-seat__fan');
      var shown = Math.min(p.count, 5);
      for (var k = 0; k < shown; k++) {
        var b = cardBack('');
        b.style.setProperty('--k', k - (shown - 1) / 2);
        fan.appendChild(b);
      }
      fan.appendChild(el('span', 'tu-seat__count', String(p.count)));
      seat.appendChild(fan);
      seat.appendChild(el('span', 'tu-seat__name', p.name === pub.winner ? p.name + ' ganó' : p.online ? p.name : p.name + ' (sin conexión)'));
      if (p.prizes) {
        var prize = el('span', 'tu-seat__prize', String(p.prizes));
        prize.title = 'Premios guardados';
        seat.appendChild(prize);
      }
      v.seats.appendChild(seat);
    });
    v.seats.classList.toggle('tu-seats--many', v.seats.children.length > 6);
  }
  function seatOf(v, name) {
    return Array.prototype.filter.call(v.seats.children, function (s) { return s._name === name; })[0];
  }

  /* ---------------- Montón ---------------- */
  function pilePose(id) {
    var p = landing(id);
    return 'translate(' + p.x + 'px,' + p.y + 'px) rotate(' + p.r + 'deg)';
  }
  function drawPile(v, pub, cardEl) {
    var have = {};
    Array.prototype.slice.call(v.pile.children).forEach(function (n) {
      if (pub.pile.indexOf(n._id) === -1) n.remove(); else have[n._id] = n;
    });
    pub.pile.forEach(function (id) {
      if (have[id]) return;
      var c = cardEl('div', id);
      c._id = id;
      c.style.transform = pilePose(id);
      v.pile.appendChild(c);
    });
    Array.prototype.forEach.call(v.pile.children, function (n) { n.classList.toggle('is-top', n._id === pub.top); });
  }

  /* ---------------- Animaciones ---------------- */
  function throwCard(v, move, me) {
    window.TinkiPlay.sound.play('carta');
    var top = v.pile.lastElementChild;
    var src = v.from && v.from.id === move.card ? v.from.rect
      : move.by === me ? v.hand.getBoundingClientRect()
      : seatOf(v, move.by) && seatOf(v, move.by).getBoundingClientRect();
    v.from = null;
    if (!top || !src || CALM.matches || !top.animate) return;
    var d = between(v.pile.getBoundingClientRect(), src);
    top.animate([
      { transform: 'translate(' + d.x + 'px,' + d.y + 'px) rotate(' + (landing(move.card).r - 140) + 'deg) scale(0.8)' },
      { transform: 'translate(' + d.x * 0.25 + 'px,' + d.y * 0.25 + 'px) rotate(' + (landing(move.card).r - 30) + 'deg) scale(1.18)', offset: 0.65 },
      { transform: pilePose(move.card) }
    ], { duration: 380, easing: 'cubic-bezier(.25,.8,.35,1)' });
  }
  function dealCards(v, move, me) {
    window.TinkiPlay.sound.play('robar');
    var goal = move.to === me ? v.hand : seatOf(v, move.to);
    if (!goal || CALM.matches || !v.deck.animate) return;
    var from = v.deck.firstElementChild.getBoundingClientRect();
    var start = between(v.box.getBoundingClientRect(), from), d = between(from, goal.getBoundingClientRect());
    for (var k = 0; k < move.n; k++) {
      var g = cardBack('tu-ghost');
      g.style.marginLeft = start.x + 'px';
      g.style.marginTop = start.y + 'px';
      v.box.appendChild(g);
      var at = 'translate(-50%,-50%) ';
      var fly = g.animate([
        { transform: at, opacity: 1 },
        { transform: at + 'translate(' + d.x + 'px,' + d.y + 'px) rotate(200deg) scale(0.6)', opacity: 0.2 }
      ], { duration: 420, delay: 120 * k + (move.card ? 300 : 0), easing: 'ease-in', fill: 'both' });
      fly.onfinish = (function (n) { return function () { n.remove(); }; })(g);
      setTimeout((function (n) { return function () { n.remove(); }; })(g), 2500);
    }
  }

  /* ---------------- Mano ---------------- */
  // Se toca o se arrastra hacia la mesa
  function makeThrowable(v, c, drop) {
    c.addEventListener('click', function () { if (!c._dragged) drop(v, c); });
    c.addEventListener('pointerdown', function (e) {
      c._dragged = false;
      if (e.button || !c.classList.contains('is-playable')) return;
      var x = e.clientX, y = e.clientY;
      try { c.setPointerCapture(e.pointerId); } catch (err) {}
      function move(ev) {
        var d = toTable(ev.clientX - x, ev.clientY - y);
        if (!c._dragged && Math.abs(d.x) + Math.abs(d.y) < 10) return;
        c._dragged = true;
        c.classList.add('is-dragging');
        c.style.translate = d.x + 'px ' + d.y + 'px';
      }
      function end(ev) {
        c.removeEventListener('pointermove', move);
        c.removeEventListener('pointerup', end);
        c.removeEventListener('pointercancel', end);
        c.classList.remove('is-dragging');
        if (c._dragged && ev.type === 'pointerup' && toTable(ev.clientX - x, ev.clientY - y).y < -50) drop(v, c);
        c.style.translate = '';
      }
      c.addEventListener('pointermove', move);
      c.addEventListener('pointerup', end);
      c.addEventListener('pointercancel', end);
    });
  }
  // makeCard(id) crea una carta; paint(c, id) marca si se puede jugar.
  // spots (opcional): posición de cada carta, para dejar aire entre grupos.
  function drawHand(v, hand, opts) {
    var have = {};
    Array.prototype.slice.call(v.hand.children).forEach(function (n) {
      if (hand.indexOf(n._id) === -1) n.remove(); else have[n._id] = n;
    });
    var rows = Math.max(1, Math.ceil(hand.length / HAND_ROW));
    var per = Math.ceil(hand.length / rows);
    v.hand.style.setProperty('--rows', rows);
    hand.forEach(function (id, i) {
      var c = have[id];
      if (!c) {
        c = opts.makeCard(id);
        c._id = id;
        makeThrowable(v, c, opts.drop);
        if (v.seq !== null && c.animate && !CALM.matches) {
          c.animate([{ opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1 }], { duration: 260, delay: 260, fill: 'backwards' });
        }
      }
      if (v.hand.children[i] !== c) v.hand.insertBefore(c, v.hand.children[i] || null);
      var row = Math.floor(i / per);
      var inRow = Math.min(per, hand.length - row * per);
      var last = opts.spots ? opts.spots[inRow - 1] : inRow - 1;
      var mid = (opts.spots ? opts.spots[i] : i - row * per) - last / 2;
      c.style.setProperty('--pos', mid);
      c.style.setProperty('--gaps', Math.max(1, last));
      c.style.setProperty('--row', row);
      var side = last > 0 ? mid / (last / 2) : 0; // -1 a la izquierda, 1 a la derecha
      var bend = rows === 1 ? Math.min(12, inRow * 1.4) : 0;
      c.style.setProperty('--turn', side * bend + 'deg');
      c.style.setProperty('--arc', side * side * bend * 1.2 + 'px');
      opts.paint(c, id);
    });
  }

  /* ---------------- Sala ---------------- */
  // Quiénes juegan si hay más gente que sitios: el anfitrión, luego los que
  // se quedaron mirando la ronda anterior y luego los demás.
  function pickPlayers(all, host, before, max) {
    if (all.length <= max) return all;
    function rank(n) { return n === host ? 0 : before && before.indexOf(n) === -1 ? 1 : 2; }
    var chosen = all.slice().sort(function (a, b) { return rank(a) - rank(b) || all.indexOf(a) - all.indexOf(b); }).slice(0, max);
    return all.filter(function (n) { return chosen.indexOf(n) !== -1; });
  }
  function participants() {
    var m = window.TinkiPlay.mp, host = m.myName(), online = m.connected();
    return window.TinkiPlay.state.players.filter(function (n) { return n === host || online.indexOf(n) !== -1; });
  }
  function notice(root, title, text, label) {
    root._tu = null;
    root.innerHTML = '';
    var box = el('div', 'mp-box');
    box.appendChild(el('p', 'mp-box__title', title + ' se juega cada uno desde su celular'));
    box.appendChild(el('p', 'mp-box__text', text));
    box.appendChild(btn(label, 'btn btn-primary', function () { window.TinkiPlay.showScreen('screen-players'); }));
    root.appendChild(box);
  }
  // true si hay sala y gente para empezar; si no, explica qué falta
  function ready(root, title) {
    var m = window.TinkiPlay.mp;
    if (!m || !m.isHost()) {
      notice(root, title, 'Así cada uno ve sus cartas en secreto. Crea una sala y que tus amigos escaneen el QR.', 'Crear sala');
      return false;
    }
    if (participants().length < 2) {
      notice(root, title, 'Se necesitan al menos 2 personas en la sala. Que escaneen el QR, o agrega a alguien sin celular para que juegue en el tuyo.', 'Ver la sala');
      return false;
    }
    return true;
  }
  // Una ronda a medias se retoma si siguen los mismos en la lista
  function sameTable(game) {
    return !!game && game.phase !== 'over' && (window.TinkiPlay.mp.isTv() || game.players.indexOf(window.TinkiPlay.mp.myName()) !== -1) &&
      game.players.every(function (p) { return window.TinkiPlay.state.players.indexOf(p) !== -1; });
  }
  // Los que llegaron y todavía no están en la mesa, hasta donde alcancen los sitios
  function newcomers(game, max) {
    return participants().filter(function (n) { return game.players.indexOf(n) === -1; }).slice(0, Math.max(0, max - game.players.length));
  }
  function joinNames(list) {
    return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' y ' + list[list.length - 1];
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  window.TinkMesa = {
    SUITS: SUITS, RANKS: RANKS, baraja: baraja, naipe: naipe, naipeName: naipeName, cardBack: cardBack, seatsFor: seatsFor,
    CALM: CALM, el: el, btn: btn, twoTaps: twoTaps, build: build, isMine: isMine, when: when,
    drawSeats: drawSeats, seatOf: seatOf, drawPile: drawPile, throwCard: throwCard, dealCards: dealCards,
    drawHand: drawHand, between: between, pickPlayers: pickPlayers, participants: participants,
    ready: ready, newcomers: newcomers, sameTable: sameTable, joinNames: joinNames, shuffle: shuffle
  };
})();
