// ============================================================
// Última Carta · descarte por color y número, para tomar (con sala)
//
// - El ANFITRIÓN guarda el estado completo (mazo, manos, turno) y
//   valida cada jugada. Cada INVITADO recibe la mesa + solo SU mano.
// - render() dibuja la misma vista para anfitrión e invitados.
//
// Reglas: mismo color, número o símbolo. Salta: el siguiente pierde
// el turno y toma 1. +2: roba 2, toma 2 y pierde el turno. +4: elige
// color; el siguiente roba 4, toma 4 y pierde el turno. Con una carta
// hay que tocar "¡Última!" antes de que otro te pille (robas 2 y tomas
// 1). Gana quien se queda sin cartas; el que tiene más toma un shot.
//
// Una carta es 'color:valor:copia', por ejemplo 'sol:7:1' o 'x:+4:3'.
// ============================================================
(function () {
  'use strict';

  var COLORS = ['sol', 'aji', 'hoja', 'agua'];
  var COLOR_NAMES = { sol: 'Sol', aji: 'Ají', hoja: 'Hoja', agua: 'Agua' };
  var COLOR_HINTS = { sol: 'amarillo', aji: 'rojo', hoja: 'verde', agua: 'celeste' };
  // Cada color lleva su símbolo: se distingue también sin ver el color
  var SYMBOLS = {
    sol: '<circle cx="12" cy="12" r="5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    aji: '<path d="M17.5 6.5c2.6 3.6 1 9.4-3.6 12.4-3.300 2.200-7.400 2.700-11.400 1.600 4.200-1.300 6.300-3.700 7.300-7.200.9-3.300 2.200-6.100 4.700-7.100 1.100-.4 2.300-.3 3 .3z"/><path d="M16 6c.2-2 1.200-3.400 3.500-4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    hoja: '<path d="M21 3C10 2.500 3.500 7 4 14.500c.2 2.300 1.700 4.300 4.200 4.700C16 20.300 21.500 13.500 21 3z"/><path d="M3 21.500c1.500-3.500 3.500-6 6-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    agua: '<path d="M12 1.800c4 5 7.200 8.700 7.200 13a7.200 7.200 0 0 1-14.400 0c0-4.300 3.200-8 7.200-13z"/>'
  };
  var MAX_SEVEN = 10; // hasta cuántos jugadores se reparten 7 cartas

  var game = null; // estado completo (solo en el anfitrión)
  var ui = {};     // estado local de cada vista

  function T() { return window.TinkiPlay; }
  function mp() { return T() && T().mp; }

  /* ---------------- Cartas ---------------- */
  function colorOf(id) { return id.split(':')[0]; }
  function valueOf(id) { return id.split(':')[1]; }
  function isWild(id) { return colorOf(id) === 'x'; }
  function cardName(id) {
    var v = valueOf(id);
    if (v === 'color') return 'Cambia color';
    if (v === '+4') return '+4';
    var name = v === 'salta' ? 'Salta' : v === 'reversa' ? 'Reversa' : v;
    return name + ' de ' + COLOR_NAMES[colorOf(id)];
  }
  function canPlay(id, pub) {
    return isWild(id) || colorOf(id) === pub.color || valueOf(id) === valueOf(pub.top);
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // 104 cartas: por color, dos de cada número y acción; más 4 cambia color y 4 +4
  var copies = 0;
  function freshDeck() {
    var d = [];
    function add(color, value, times) { while (times--) d.push(color + ':' + value + ':' + (++copies)); }
    COLORS.forEach(function (c) {
      for (var n = 1; n <= 9; n++) add(c, n, 2);
      ['salta', 'reversa', '+2'].forEach(function (v) { add(c, v, 2); });
    });
    add('x', 'color', 4);
    add('x', '+4', 4);
    return shuffle(d);
  }

  // Mano ordenada por color y valor, comodines al final
  function sorted(hand) {
    var order = COLORS.concat('x');
    return hand.slice().sort(function (a, b) {
      return order.indexOf(colorOf(a)) - order.indexOf(colorOf(b)) ||
        valueOf(a).localeCompare(valueOf(b)) || (a < b ? -1 : 1);
    });
  }

  /* ==========================================================================
     MOTOR (anfitrión)
     ========================================================================== */
  function participants() {
    var m = mp(), host = m.myName(), online = m.connected();
    return T().state.players.filter(function (n) { return n === host || online.indexOf(n) !== -1; });
  }

  function newGame() {
    var players = participants();
    var per = players.length <= MAX_SEVEN ? 7 : 5;
    var deck = freshDeck();
    while (deck.length < players.length * per + 25) deck = shuffle(deck.concat(freshDeck()));
    var hands = {};
    players.forEach(function (p) { hands[p] = deck.splice(0, per); });
    // La primera carta de la mesa siempre es un número
    var top = deck.splice(deck.findIndex(function (c) { return /^\d$/.test(valueOf(c)); }), 1)[0];
    var first = game && players.indexOf(game.winner) !== -1 ? players.indexOf(game.winner) : 0;
    game = {
      players: players, hands: hands, deck: deck, discard: [top],
      top: top, color: colorOf(top), dir: 1, turn: first,
      drawn: false,      // ya robó en este turno
      last: null,        // quién tiene 1 carta y todavía no dijo "¡Última!"
      phase: 'play', winner: null,
      seq: (game ? game.seq : 0) + 1,
      result: { text: 'Empieza ' + players[first] + '.' }
    };
  }

  function say(result) { game.result = result; game.seq++; }

  function nextIndex(steps) {
    var n = game.players.length;
    return (((game.turn + game.dir * steps) % n) + n) % n;
  }

  function drawCards(name, count) {
    while (count--) {
      if (!game.deck.length) { // se rebarajan las jugadas, menos la de la mesa
        var top = game.discard.pop();
        game.deck = game.discard.length ? shuffle(game.discard) : freshDeck();
        game.discard = [top];
      }
      game.hands[name].push(game.deck.pop());
    }
    if (game.last === name) game.last = null;
  }

  function endTurn(steps) {
    game.turn = nextIndex(steps);
    game.drawn = false;
    if (T().turnTick) T().turnTick();
  }

  function joinNames(list) {
    return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' y ' + list[list.length - 1];
  }

  function finish(winner) {
    var rest = game.players.filter(function (p) { return p !== winner; });
    var most = Math.max.apply(null, rest.map(function (p) { return game.hands[p].length; }));
    var losers = rest.filter(function (p) { return game.hands[p].length === most; });
    game.phase = 'over';
    game.winner = winner;
    game.last = null;
    say({
      who: joinNames(losers), what: (losers.length > 1 ? 'toman' : 'toma') + ' un shot', drink: true,
      note: most + (most === 1 ? ' carta' : ' cartas') + ' en la mano. Ganó ' + winner
    });
  }

  function play(name, id, color) {
    var hand = game.hands[name], pos = hand.indexOf(id);
    if (pos === -1 || !canPlay(id, game)) return false;
    if (isWild(id) && COLORS.indexOf(color) === -1) return false;

    hand.splice(pos, 1);
    game.top = id;
    game.discard.push(id);
    game.color = isWild(id) ? color : colorOf(id);

    var value = valueOf(id), steps = 1;
    var next = game.players[nextIndex(1)];
    var changes = isWild(id) ? ' y cambia a ' + COLOR_NAMES[color] : '';
    if (value === '+2' || value === '+4') {
      var n = +value.slice(1);
      drawCards(next, n);
      steps = 2;
      say({ who: next, what: 'toma ' + n + ' sorbos', note: name + ' le tiró +' + n + changes + ': roba ' + n + ' y pierde el turno', drink: true });
    } else if (value === 'salta') {
      steps = 2;
      say({ who: next, what: 'toma 1 sorbo', note: name + ' le saltó el turno', drink: true });
    } else if (value === 'reversa') {
      game.dir *= -1;
      if (game.players.length === 2) steps = 2; // entre dos, vuelve a jugar
      say({ text: name + (steps === 2 ? ' tiró reversa y vuelve a jugar.' : ' cambió el sentido.') });
    } else if (value === 'color') {
      say({ text: name + ' cambió a ' + COLOR_NAMES[color] + '.' });
    } else {
      say({ text: name + ' jugó ' + cardName(id) + '.' });
    }

    if (!hand.length) { finish(name); return true; }
    game.last = hand.length === 1 ? name : null;
    endTurn(steps);
    return true;
  }

  function act(name, action, value) {
    var isHost = mp().myName() === name;
    if (action === 'restart') {
      if (!isHost || game.phase !== 'over' || participants().length < 2) return false;
      newGame();
      return true;
    }
    if (game.phase !== 'play' || !game.hands[name]) return false;
    var current = game.players[game.turn];

    if (action === 'last') {
      if (game.last !== name) return false;
      game.last = null;
      say({ text: '¡' + name + ' está en su última carta!' });
      return true;
    }
    if (action === 'catch') {
      var v = game.last;
      if (!v || v === name) return false;
      drawCards(v, 2);
      say({ who: v, what: 'toma 1 sorbo', note: name + ' lo pilló sin decir "¡Última!": roba 2', drink: true });
      return true;
    }
    if (action === 'skip') {
      if (!isHost || current === name || mp().connected().indexOf(current) !== -1) return false;
      say({ text: 'Se saltó a ' + current + ', que está sin conexión.' });
      endTurn(1);
      return true;
    }

    if (name !== current) return false;
    if (action === 'play') return !!value && typeof value.card === 'string' && play(name, value.card, value.color);
    if (action === 'draw' && !game.drawn) {
      if (game.last && game.last !== name) game.last = null; // ya nadie lo pilló a tiempo
      drawCards(name, 1);
      var got = game.hands[name][game.hands[name].length - 1];
      if (canPlay(got, game)) {
        game.drawn = true;
        say({ text: name + ' robó una carta.' });
      } else {
        say({ text: name + ' robó y pasa.' });
        endTurn(1);
      }
      return true;
    }
    if (action === 'pass' && game.drawn) {
      say({ text: name + ' pasa.' });
      endTurn(1);
      return true;
    }
    return false;
  }

  // Acción de un jugador (anfitrión o invitado). Devuelve true si cambió algo.
  function handle(name, action, value) {
    if (!game || !act(name, action, value)) return false;
    changed();
    return true;
  }

  function changed() {
    renderHost();
    if (mp()) mp().sync();
  }

  function publicState() {
    if (!game) return null;
    var online = mp().connected(), host = mp().myName();
    return {
      phase: game.phase, seq: game.seq, result: game.result,
      players: game.players.map(function (n) {
        return { name: n, count: game.hands[n].length, online: n === host || online.indexOf(n) !== -1 };
      }),
      turn: game.players[game.turn], top: game.top, color: game.color, dir: game.dir,
      drawn: game.drawn, last: game.last, winner: game.winner
    };
  }
  function handOf(name) { return game && game.hands[name] ? sorted(game.hands[name]) : null; }

  /* ==========================================================================
     VISTA (compartida por anfitrión e invitados)
     ========================================================================== */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function btn(label, cls, onClick, iconName) {
    var b = el('button', 'btn ' + cls);
    b.type = 'button';
    b.innerHTML = iconName ? T().icon(iconName) : '';
    b.appendChild(document.createTextNode(label));
    b.addEventListener('click', onClick);
    return b;
  }
  function symbol(color) {
    var s = el('span', 'uc-symbol');
    s.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + SYMBOLS[color] + '</svg>';
    return s;
  }
  // tag: 'button' en la mano, 'div' en la mesa
  function cardEl(tag, id, chosen) {
    var color = isWild(id) ? chosen : colorOf(id), v = valueOf(id);
    var c = el(tag, 'uc-card uc-card--' + (color || 'x'));
    if (tag === 'button') c.type = 'button'; else c.setAttribute('role', 'img');
    c.setAttribute('aria-label', cardName(id) + (isWild(id) && chosen ? ', ahora ' + COLOR_NAMES[chosen] : ''));
    if (v === 'salta' || v === 'reversa') {
      c.appendChild(el('span', 'uc-card__word', v === 'salta' ? 'Salta' : 'Reversa'));
    } else if (v !== 'color') c.appendChild(el('span', 'uc-card__value', v));
    if (color) c.appendChild(symbol(color));
    else {
      var four = el('span', 'uc-card__four');
      COLORS.forEach(function (k) { var s = symbol(k); s.classList.add('uc-ink--' + k); four.appendChild(s); });
      c.appendChild(four);
    }
    return c;
  }

  // Un nodo cuya clave no cambió se reutiliza: así un toque no se pierde
  // si otro jugador hace algo en ese mismo instante.
  function keeper(root) {
    var kept = {};
    root.querySelectorAll('[data-keep]').forEach(function (n) { kept[n.getAttribute('data-keep')] = n; });
    return function (key, build) {
      var k = JSON.stringify(key), n = kept[k] || build();
      n.setAttribute('data-keep', k);
      return n;
    };
  }

  function renderPlayers(pub, me) {
    var list = el('div', 'ol-players');
    pub.players.forEach(function (p) {
      var chip = el('span', 'ol-player' + (p.name === pub.turn && pub.phase === 'play' ? ' ol-player--turn' : ''));
      if (p.name === pub.winner) chip.innerHTML = T().icon('medal');
      chip.appendChild(document.createTextNode(p.name === me ? 'Tú' : p.name));
      chip.appendChild(el('span', 'ol-player__count', String(p.count)));
      if (!p.online) {
        var off = el('span', 'ol-player__off');
        off.innerHTML = T().icon('alert');
        off.title = 'Sin conexión';
        chip.appendChild(off);
      }
      list.appendChild(chip);
    });
    return list;
  }

  function renderTable(pub) {
    var table = el('div', 'uc-table uc-table--' + pub.color);
    table.appendChild(cardEl('div', pub.top, pub.color));
    var info = el('div', 'uc-table__info');
    info.appendChild(el('span', 'uc-table__label', 'Color en juego'));
    var now = el('span', 'uc-table__color uc-ink--' + pub.color);
    now.appendChild(symbol(pub.color));
    now.appendChild(document.createTextNode(COLOR_NAMES[pub.color]));
    info.appendChild(now);
    var dir = el('span', 'ol-chip');
    dir.innerHTML = T().icon(pub.dir === 1 ? 'cw' : 'ccw');
    dir.appendChild(document.createTextNode(pub.dir === 1 ? 'Horario' : 'Antihorario'));
    info.appendChild(dir);
    table.appendChild(info);
    return table;
  }

  // Los botones van siempre en el mismo lugar, encima de la mano
  function fillActions(box, pub, me, st, send, redraw, isHost) {
    var myTurn = pub.turn === me && pub.phase === 'play';
    if (pub.phase === 'over') {
      if (isHost) box.appendChild(btn('Otra ronda', 'btn-primary', function () { send('restart'); }, 'cw'));
      else box.appendChild(el('p', 'hint', 'El anfitrión puede empezar otra ronda.'));
      return;
    }
    if (st.wild) {
      COLORS.forEach(function (c) {
        var b = el('button', 'uc-pick uc-card--' + c);
        b.type = 'button';
        b.setAttribute('aria-label', 'Cambiar a ' + COLOR_NAMES[c] + ', ' + COLOR_HINTS[c]);
        b.appendChild(symbol(c));
        b.appendChild(document.createTextNode(COLOR_NAMES[c]));
        b.addEventListener('click', function () {
          var id = st.wild;
          st.wild = null;
          send('play', { card: id, color: c });
        });
        box.appendChild(b);
      });
      return;
    }
    if (pub.last === me) box.appendChild(btn('¡Última!', 'btn-danger', function () { send('last'); }));
    else if (pub.last) box.appendChild(btn('¡Te pillé, ' + pub.last + '!', 'btn-danger', function () { send('catch'); }));
    if (myTurn) {
      if (pub.drawn) box.appendChild(btn('Pasar', 'btn-secondary', function () { send('pass'); }));
      else box.appendChild(btn('Robar 1', 'btn-secondary', function () { send('draw'); }, 'draw'));
    }
    var cur = pub.players.filter(function (p) { return p.name === pub.turn; })[0];
    if (isHost && !myTurn && cur && !cur.online) {
      box.appendChild(btn('Saltar a ' + cur.name, 'btn-secondary', function () { send('skip'); }));
    }
  }

  function renderHand(pub, me, hand, st, send, redraw, canHide) {
    var myTurn = pub.turn === me && pub.phase === 'play';
    var box = el('section', 'ol-hand-box');
    var head = el('div', 'ol-hand-head');
    head.appendChild(el('p', 'ol-hand-title', 'Tu mano: ' + hand.length + (hand.length === 1 ? ' carta' : ' cartas')));
    if (canHide) {
      head.appendChild(btn(st.show ? 'Ocultar' : 'Ver mi mano', 'btn-secondary ol-small', function () {
        st.show = !st.show; redraw();
      }, st.show ? 'eye-off' : 'eye'));
    }
    box.appendChild(head);
    if (!st.show) return box;
    var grid = el('div', 'uc-hand');
    hand.forEach(function (id) {
      var ok = myTurn && canPlay(id, pub);
      var c = cardEl('button', id);
      c.disabled = !ok;
      c.classList.toggle('is-playable', ok);
      c.classList.toggle('is-dim', myTurn && !ok);
      c.classList.toggle('is-picked', st.wild === id);
      c.addEventListener('click', function () {
        if (isWild(id)) { st.wild = st.wild === id ? null : id; redraw(); return; }
        st.wild = null;
        send('play', { card: id });
      });
      grid.appendChild(c);
    });
    box.appendChild(grid);
    return box;
  }

  function render(root, pub, me, hand, send, opts) {
    opts = opts || {};
    var keep = keeper(root);
    root.innerHTML = '';
    if (!pub) {
      root.appendChild(el('p', 'status-text', 'Esperando a que empiece la partida…'));
      return;
    }
    var st = ui[root.id] = ui[root.id] || { wild: null, show: !opts.hideHand, seq: null };
    var myTurn = pub.turn === me && pub.phase === 'play';
    if (st.wild && (!myTurn || !hand || hand.indexOf(st.wild) === -1)) st.wild = null;
    function redraw() { render(root, pub, me, hand, send, opts); }

    root.appendChild(el('p', 'ol-turn' + (myTurn ? ' ol-turn--me' : ''),
      pub.phase === 'over' ? 'Fin de la ronda' : myTurn ? '¡Te toca!' : 'Turno de ' + pub.turn));
    root.appendChild(renderPlayers(pub, me));
    root.appendChild(renderTable(pub));

    // La clave evita repetir la animación cada vez que se redibuja
    root.appendChild(keep(['result', pub.seq], function () {
      var res = el('div', 'result-box');
      res.setAttribute('aria-live', 'polite');
      T().paintResult(res, pub.result, me);
      return res;
    }));
    if (st.seq !== null && st.seq !== pub.seq && pub.result.drink) T().buzzDrink(pub.result.who === me);
    st.seq = pub.seq;

    if (!hand) {
      root.appendChild(el('p', 'hint', 'Entraste a media ronda. Juegas en la siguiente.'));
      return;
    }
    var cur = pub.players.filter(function (p) { return p.name === pub.turn; })[0];
    root.appendChild(keep(['actions', pub.phase, myTurn, pub.turn, cur && cur.online, pub.last, pub.drawn, st.wild], function () {
      var box = el('div', 'uc-actions');
      fillActions(box, pub, me, st, send, redraw, opts.isHost);
      return box;
    }));
    root.appendChild(keep(['hand', hand, myTurn, pub.top, pub.color, st.wild, st.show], function () {
      return renderHand(pub, me, hand, st, send, redraw, opts.hideHand);
    }));
  }

  /* ==========================================================================
     ANFITRIÓN: pantalla y arranque
     ========================================================================== */
  function renderHost() {
    var root = document.getElementById('uc-root');
    if (!game) return;
    var me = mp().myName();
    render(root, publicState(), me, handOf(me), function (a, v) { handle(me, a, v); }, { isHost: true, hideHand: true });
  }

  function showNotice(text, label) {
    var root = document.getElementById('uc-root');
    root.innerHTML = '';
    var box = el('div', 'mp-box');
    box.appendChild(el('p', 'mp-box__title', 'Última Carta se juega cada uno desde su celular'));
    box.appendChild(el('p', 'mp-box__text', text));
    box.appendChild(btn(label, 'btn-primary', function () { T().showScreen('screen-players'); }));
    root.appendChild(box);
  }

  function open() {
    T().showScreen('screen-ultima');
    var m = mp();
    if (!m || !m.isHost()) {
      game = null;
      showNotice('Así cada uno ve sus cartas en secreto. Crea una sala y que tus amigos escaneen el QR.', 'Crear sala');
      return;
    }
    // Volver al menú sin querer no borra la ronda
    if (game && game.phase === 'play' && game.players.indexOf(m.myName()) !== -1 &&
        game.players.every(function (p) { return T().state.players.indexOf(p) !== -1; })) {
      changed();
      return;
    }
    if (participants().length < 2) {
      game = null;
      showNotice('Se necesitan al menos 2 personas conectadas a la sala. Que escaneen el QR y vuelve a entrar.', 'Ver la sala');
      return;
    }
    newGame();
    changed();
  }

  window.UltimaCarta = {
    title: 'Última Carta',
    open: open,
    handle: handle,
    publicState: publicState,
    privateFor: handOf,
    render: render,
    refresh: renderHost,
    isActive: function () { return !!game; }
  };
  window.TinkiOnline = window.TinkiOnline || {};
  window.TinkiOnline['screen-ultima'] = window.UltimaCarta;
})();
