// ============================================================
// TinkUNO · descarte por color y número, para tomar (con sala)
//
// - El ANFITRIÓN guarda el estado completo (mazo, manos, turno) y
//   valida cada jugada. Cada INVITADO recibe la mesa + solo SU mano.
// - render() dibuja la misma mesa en todos los celulares: rivales
//   arriba, montón al centro y tu mano abajo. Siempre en horizontal:
//   con el celular parado, la mesa se dibuja girada.
//
// Reglas: mismo color, número o símbolo; si no tienes, robas 1.
// Salta: el siguiente pierde el turno y toma 1. Reversa: cambia el
// sentido. +2: roba 2, toma 2 y pierde el turno. Color: eliges color.
// +4: eliges color; roba 4, toma 4 y pierde el turno. Con una carta hay que tocar
// "¡Uno!" antes de que otro te pille (robas 2 y tomas 1). Gana quien
// se queda sin cartas; el que tiene más toma un shot.
//
// Una carta es 'color:valor:copia', por ejemplo 'rojo:7:1' o 'x:+4:3'.
// ============================================================
(function () {
  'use strict';

  var COLORS = ['amarillo', 'rojo', 'verde', 'azul'];
  var COLOR_NAMES = { amarillo: 'Amarillo', rojo: 'Rojo', verde: 'Verde', azul: 'Azul' };
  // Los vasos dicen cuántos sorbos toma el siguiente; sin vasos, nadie toma
  var SPECIALS = {
    salta: { name: 'Salta', glasses: 1 },
    reversa: { name: 'Reversa', glasses: 0 },
    '+2': { name: '+2', glasses: 2 },
    color: { name: 'Color', glasses: 0 },
    '+4': { name: '+4', glasses: 4 }
  };
  var PILE_SHOWN = 16;  // cartas del montón que se ven en la mesa
  var ROW_MAX = 20;     // cartas por fila en la mano
  var MAX_PLAYERS = 10; // por mesa; con más, los demás miran y entran en la siguiente
  var HAND = 7;

  var game = null; // estado completo (solo en el anfitrión)

  function T() { return window.TinkiPlay; }
  function mp() { return T() && T().mp; }

  /* ---------------- Cartas ---------------- */
  function colorOf(id) { return id.split(':')[0]; }
  function valueOf(id) { return id.split(':')[1]; }
  function isWild(id) { return colorOf(id) === 'x'; }
  function cardName(id) {
    var v = valueOf(id);
    if (v === 'color') return 'Cambia color';
    if (v === '+4') return '+4 y cambia color';
    return (SPECIALS[v] ? SPECIALS[v].name : v) + ' ' + COLOR_NAMES[colorOf(id)].toLowerCase();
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

  // 108 cartas: por color, un 0, dos de cada número y acción; más 4 cambia color y 4 +4
  var copies = 0;
  function freshDeck() {
    var d = [];
    function add(color, value, times) { while (times--) d.push(color + ':' + value + ':' + (++copies)); }
    COLORS.forEach(function (c) {
      add(c, 0, 1);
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

  // Con más de 10 van rotando: primero el anfitrión y los que se quedaron mirando
  function pickPlayers() {
    var all = participants(), host = mp().myName();
    if (all.length <= MAX_PLAYERS) return all;
    function rank(n) { return n === host ? 0 : game && game.players.indexOf(n) === -1 ? 1 : 2; }
    var chosen = all.slice().sort(function (a, b) { return rank(a) - rank(b) || all.indexOf(a) - all.indexOf(b); }).slice(0, MAX_PLAYERS);
    return all.filter(function (n) { return chosen.indexOf(n) !== -1; });
  }
  // Conectados que no están en esta ronda
  function waiting() {
    return participants().filter(function (n) { return game.players.indexOf(n) === -1; }).length;
  }

  function newGame() {
    var players = pickPlayers();
    var deck = freshDeck();
    while (deck.length < players.length * HAND + 25) deck = shuffle(deck.concat(freshDeck()));
    var hands = {};
    players.forEach(function (p) { hands[p] = deck.splice(0, HAND); });
    // La primera carta de la mesa siempre es un número
    var top = deck.splice(deck.findIndex(function (c) { return /^\d$/.test(valueOf(c)); }), 1)[0];
    var first = game && players.indexOf(game.winner) !== -1 ? players.indexOf(game.winner) : 0;
    game = {
      players: players, hands: hands, deck: deck, discard: [top],
      top: top, color: colorOf(top), dir: 1, turn: first,
      drawn: false,      // ya robó en este turno
      last: null,        // quién tiene 1 carta y todavía no dijo "¡Uno!"
      phase: 'play', winner: null,
      seq: (game ? game.seq : 0) + 1, move: null,
      result: { text: 'Empieza ' + players[first] + '.' }
    };
  }

  // move: qué cartas se movieron, para animarlas en cada celular
  //   { by, card } alguien jugó   { to, n } alguien robó
  function say(result, move) {
    game.result = result;
    game.move = move || null;
    game.seq++;
  }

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
    }, game.move);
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
    var move = { by: name, card: id };
    var changes = isWild(id) ? ' y cambia a ' + COLOR_NAMES[color].toLowerCase() : '';
    if (value === '+2' || value === '+4') {
      var n = +value.slice(1);
      drawCards(next, n);
      steps = 2;
      move.to = next; move.n = n;
      say({ who: next, what: 'toma ' + n + ' sorbos', note: name + ' le tiró +' + n + changes + ': roba ' + n + ' y pierde el turno', drink: true }, move);
    } else if (value === 'salta') {
      steps = 2;
      say({ who: next, what: 'toma 1 sorbo', note: name + ' le saltó el turno', drink: true }, move);
    } else if (value === 'reversa') {
      game.dir *= -1;
      if (game.players.length === 2) steps = 2; // entre dos, vuelve a jugar
      say({ text: name + (steps === 2 ? ' tiró reversa y vuelve a jugar.' : ' cambió el sentido.') }, move);
    } else if (value === 'color') {
      say({ text: name + ' cambió a ' + COLOR_NAMES[color].toLowerCase() + '.' }, move);
    } else {
      say({ text: name + ' tiró ' + cardName(id) + '.' }, move);
    }

    if (!hand.length) { finish(name); return true; }
    game.last = hand.length === 1 ? name : null;
    endTurn(steps);
    return true;
  }

  function act(name, action, value) {
    var isHost = mp().myName() === name;
    if (action === 'restart') {
      if (!isHost || participants().length < 2) return false;
      newGame();
      return true;
    }
    if (game.phase !== 'play' || !game.hands[name]) return false;
    var current = game.players[game.turn];

    if (action === 'uno') {
      if (game.last !== name) return false;
      game.last = null;
      say({ text: name + ': ¡Uno!' });
      return true;
    }
    if (action === 'catch') {
      var v = game.last;
      if (!v || v === name) return false;
      drawCards(v, 2);
      say({ who: v, what: 'toma 1 sorbo', note: name + ' lo pilló sin decir "¡Uno!": roba 2', drink: true }, { to: v, n: 2 });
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
        say({ text: name + ' robó una carta.' }, { to: name, n: 1 });
      } else {
        say({ text: name + ' robó y pasa.' }, { to: name, n: 1 });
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
      drawn: game.drawn, last: game.last, winner: game.winner,
      waiting: waiting(), pile: game.discard.slice(-PILE_SHOWN), move: game.move
    };
  }
  function handOf(name) { return game && game.hands[name] ? sorted(game.hands[name]) : null; }

  /* ==========================================================================
     VISTA (compartida por anfitrión e invitados)
     La mesa se arma una vez y luego se actualiza por partes: así las cartas
     del montón se quedan donde cayeron y un toque no se pierde.
     ========================================================================== */
  var UPRIGHT = window.matchMedia('(orientation: portrait)');
  var CALM = window.matchMedia('(prefers-reduced-motion: reduce)');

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
  var GLASS = '<svg viewBox="0 0 60 76" aria-hidden="true"><path d="M7 14h46l-6 50a8 8 0 0 1-8 7H21a8 8 0 0 1-8-7z" fill="#fff" stroke="#1a0f2e" stroke-width="6" stroke-linejoin="round"/>' +
    '<path d="M12.500 28h35l-4.300 34.500a4.500 4.500 0 0 1-4.500 4H21.300a4.500 4.500 0 0 1-4.500-4z" fill="#ffb21a"/>' +
    '<path d="M22 37l2 21" stroke="#ffe3a1" stroke-width="5" stroke-linecap="round"/>' +
    '<path d="M4 20c0-8 7-11 12-9 2-6 11-8 16-4 5-4 13-2 14 4 6-1 11 4 10 10-1 5-6 7-10 5-4 5-11 5-15 1-5 4-12 3-15-2-5 3-12 1-12-5z" fill="#fff" stroke="#1a0f2e" stroke-width="5" stroke-linejoin="round"/></svg>';
  var ARROW = 'M22 62V42a22 22 0 0 1 22-22h20M52 6l14 14-14 14';
  var TURN_BACK = '<svg viewBox="0 0 88 100" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    ['#1a0f2e" stroke-width="19', '#fff" stroke-width="9'].map(function (ink) {
      return '<g stroke="' + ink + '"><path d="' + ARROW + '"/><path d="' + ARROW + '" transform="rotate(180 44 50)"/></g>';
    }).join('') + '</svg>';

  function cardEl(tag, id) {
    var v = valueOf(id), sp = SPECIALS[v];
    var c = el(tag, 'tu-card tu-card--' + colorOf(id) + (sp ? ' tu-card--special' : ''));
    if (tag === 'button') c.type = 'button'; else c.setAttribute('role', 'img');
    c.setAttribute('aria-label', cardName(id));
    if (!sp) {
      c.appendChild(el('span', 'tu-card__corner', v));
      c.appendChild(el('span', 'tu-card__big', v));
      return c;
    }
    c.appendChild(el('span', v.charAt(0) === '+' ? 'tu-card__corner tu-card__plus' : 'tu-card__name', sp.name));
    if (v === 'color') return c; // los rayos de colores ya lo dicen
    var art = el('span', 'tu-card__art tu-card__art--' + sp.glasses);
    art.innerHTML = sp.glasses ? new Array(sp.glasses + 1).join(GLASS) : TURN_BACK;
    c.appendChild(art);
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
  function toTable(dx, dy) { return UPRIGHT.matches ? { x: dy, y: -dx } : { x: dx, y: dy }; }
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

  function build(root, send, isHost) {
    var v = root._tu = { send: send, seq: null, wild: null, from: null, keys: {} };
    root.innerHTML = '';
    v.box = el('div', 'tu');
    v.seats = el('div', 'tu-seats');
    v.table = el('div', 'tu-table');
    v.ring = el('div', 'tu-ring');
    v.ring.innerHTML = '<svg viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M30 60A80 80 0 0 1 170 60M170 140A80 80 0 0 1 30 140"/><path d="M174 40l-3 21-20-6M26 160l3-21 20 6"/></svg>';
    v.pile = el('div', 'tu-pile');
    v.deck = btn('', 'tu-deck', function () { v.send('draw'); });
    v.deck.setAttribute('aria-label', 'Robar una carta');
    v.deck.appendChild(cardBack('tu-deck__card'));
    v.deck.appendChild(cardBack('tu-deck__card'));
    v.deck.appendChild(el('span', 'tu-deck__label', 'Robar'));
    v.color = el('p', 'tu-color');
    v.toast = el('div', 'tu-toast');
    v.toast.setAttribute('aria-live', 'polite');
    v.picker = el('div', 'tu-picker hidden');
    v.picker.appendChild(el('p', 'tu-picker__title', '¿A qué color?'));
    COLORS.forEach(function (c) {
      v.picker.appendChild(btn(COLOR_NAMES[c], 'tu-pick tu-card--' + c, function () {
        var id = v.wild;
        v.wild = null;
        v.picker.classList.add('hidden');
        if (id) v.send('play', { card: id, color: c });
      }));
    });
    v.picker.appendChild(btn('Cancelar', 'tu-picker__cancel', function () { v.wild = null; v.redraw(); }));
    v.rules = el('div', 'tu-rules hidden');
    v.rules.innerHTML = '<ul>' +
      '<li>Tira una carta del <b>mismo color o número</b> que la última. Si no tienes, robas 1.</li>' +
      '<li>Los <b>vasos</b> de la carta son los sorbos que toma el siguiente.</li>' +
      '<li><b>Salta:</b> pierde el turno y toma 1.</li>' +
      '<li><b>+2:</b> roba 2, toma 2 y pierde el turno.</li>' +
      '<li><b>+4:</b> eliges el color; roba 4, toma 4 y pierde el turno.</li>' +
      '<li><b>Reversa</b> cambia el sentido y <b>Color</b> elige el color. Nadie toma.</li>' +
      '<li>Con una carta grita <b>¡Uno!</b> Si te pillan antes, robas 2 y tomas 1.</li>' +
      '<li>Gana el primero sin cartas. El que tiene más toma un shot.</li></ul>';
    var foot = el('div', 'tu-rules__foot');
    foot.appendChild(btn('Entendido', 'btn btn-primary', function () { v.rules.classList.add('hidden'); }));
    if (isHost) foot.appendChild(twoTaps('Repartir de nuevo', function () { v.rules.classList.add('hidden'); v.send('restart'); }));
    v.rules.appendChild(foot);
    v.help = btn('?', 'tu-help', function () { v.rules.classList.remove('hidden'); });
    v.help.setAttribute('aria-label', 'Reglas');
    v.exit = btn('', 'tu-exit', function () { history.back(); }); // navegacion.js avisa si es invitado
    v.exit.innerHTML = T().icon('back');
    v.exit.setAttribute('aria-label', 'Salir de la mesa');
    [v.ring, v.pile, v.deck].forEach(function (n) { v.table.appendChild(n); });
    v.log = el('p', 'tu-log');
    v.turn = el('p', 'tu-turn');
    v.info = el('div', 'tu-info');
    [v.turn, v.log].forEach(function (n) { v.info.appendChild(n); });
    v.actions = el('div', 'tu-actions');
    v.hand = el('div', 'tu-hand');
    var turnPhone = el('div', 'tu-turnphone', 'Gira tu celular');
    [v.exit, v.help, v.seats, v.color, v.info, v.table, v.actions, v.hand, v.toast, v.picker, v.rules, turnPhone]
      .forEach(function (n) { v.box.appendChild(n); });
    root.appendChild(v.box);
    return v;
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
  function drawPile(v, pub) {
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

  /* ---------------- Mi mano ---------------- */
  function drop(v, c) {
    if (!c.classList.contains('is-playable')) {
      if (v.myTurn && c.animate && !CALM.matches) {
        c.animate([{ translate: '0' }, { translate: '-6px' }, { translate: '6px' }, { translate: '0' }], { duration: 200 });
      }
      return;
    }
    v.from = { id: c._id, rect: c.getBoundingClientRect() };
    if (isWild(c._id)) { v.wild = v.wild === c._id ? null : c._id; v.redraw(); return; }
    v.wild = null;
    v.send('play', { card: c._id });
  }
  // Se toca o se arrastra hacia la mesa
  function makeThrowable(v, c) {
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
  function drawHand(v, pub, hand) {
    var have = {};
    Array.prototype.slice.call(v.hand.children).forEach(function (n) {
      if (hand.indexOf(n._id) === -1) n.remove(); else have[n._id] = n;
    });
    var rows = Math.max(1, Math.ceil(hand.length / ROW_MAX));
    var per = Math.ceil(hand.length / rows);
    v.hand.style.setProperty('--rows', rows);
    hand.forEach(function (id, i) {
      var c = have[id];
      if (!c) {
        c = cardEl('button', id);
        c._id = id;
        makeThrowable(v, c);
        if (v.seq !== null && c.animate && !CALM.matches) {
          c.animate([{ opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1 }], { duration: 260, delay: 260, fill: 'backwards' });
        }
      }
      if (v.hand.children[i] !== c) v.hand.insertBefore(c, v.hand.children[i] || null);
      var row = Math.floor(i / per);
      var inRow = Math.min(per, hand.length - row * per);
      var mid = i - row * per - (inRow - 1) / 2;
      c.style.setProperty('--pos', mid);
      c.style.setProperty('--gaps', Math.max(1, inRow - 1));
      c.style.setProperty('--row', row);
      var side = inRow > 1 ? mid / ((inRow - 1) / 2) : 0; // -1 a la izquierda, 1 a la derecha
      var bend = rows === 1 ? Math.min(12, inRow * 1.4) : 0;
      c.style.setProperty('--turn', side * bend + 'deg');
      c.style.setProperty('--arc', side * side * bend * 1.2 + 'px');
      var ok = v.myTurn && canPlay(id, pub);
      c.classList.toggle('is-playable', ok);
      c.classList.toggle('is-dim', v.myTurn && !ok);
      c.classList.toggle('is-picked', v.wild === id);
      c.setAttribute('aria-disabled', ok ? 'false' : 'true');
    });
  }

  function drawActions(v, pub, me, hand, isHost) {
    v.actions.textContent = '';
    function add(label, cls, action) {
      v.actions.appendChild(btn(label, 'btn ' + cls, function () { v.send(action); }));
    }
    if (pub.phase === 'over') {
      if (isHost) add('Otra ronda', 'btn-primary', 'restart');
      return;
    }
    if (hand && pub.last === me) add('¡Uno!', 'btn-danger tu-shout', 'uno');
    else if (hand && pub.last) add('¡Te pillé, ' + pub.last + '!', 'btn-danger tu-shout', 'catch');
    if (v.myTurn && pub.drawn) add('Pasar', 'btn-secondary', 'pass');
    var cur = pub.players.filter(function (p) { return p.name === pub.turn; })[0];
    if (isHost && !v.myTurn && cur && !cur.online) add('Saltar a ' + cur.name, 'btn-secondary', 'skip');
    if (isHost && pub.waiting && pub.players.length < MAX_PLAYERS) {
      v.actions.appendChild(twoTaps('Repartir con ' + (pub.waiting === 1 ? 'el que llegó' : 'los ' + pub.waiting + ' que llegaron'), function () { v.send('restart'); }));
    }
  }

  function render(root, pub, me, hand, send, opts) {
    opts = opts || {};
    if (!pub) {
      root._tu = null;
      root.textContent = '';
      root.appendChild(el('p', 'status-text', 'Esperando a que empiece la partida…'));
      return;
    }
    var v = root._tu;
    if (!v || v.box.parentNode !== root) v = build(root, send, opts.isHost);
    v.send = send;
    v.redraw = function () { render(root, pub, me, hand, send, opts); };
    var isNew = v.seq !== null && v.seq !== pub.seq;
    var hadTurn = v.myTurn;
    v.myTurn = !!hand && pub.turn === me && pub.phase === 'play';
    if (v.wild && (!v.myTurn || hand.indexOf(v.wild) === -1)) v.wild = null;

    when(v, 'seats', [pub.players, pub.turn, pub.phase, me], function () { drawSeats(v, pub, me); });
    when(v, 'pile', pub.pile, function () { drawPile(v, pub); });
    v.box.setAttribute('data-color', pub.color);
    v.ring.classList.toggle('is-ccw', pub.dir !== 1);
    v.color.textContent = COLOR_NAMES[pub.color];
    v.deck.disabled = !(v.myTurn && !pub.drawn);
    v.deck.classList.toggle('is-needed', v.myTurn && !pub.drawn && !hand.some(function (id) { return canPlay(id, pub); }));
    v.turn.textContent = pub.phase === 'over' ? 'Fin de la ronda' : !hand ? 'Juegas en la siguiente ronda' : v.myTurn ? '¡Te toca!' : 'Turno de ' + pub.turn;
    v.box.classList.toggle('is-mine', v.myTurn);
    v.picker.classList.toggle('hidden', !v.wild);
    var cur = pub.players.filter(function (p) { return p.name === pub.turn; })[0];
    when(v, 'actions', [pub.phase, pub.last, pub.turn, pub.drawn, pub.waiting, cur && cur.online, !!hand], function () { drawActions(v, pub, me, hand, opts.isHost); });
    when(v, 'hand', [hand, v.myTurn, pub.top, pub.color, v.wild], function () { drawHand(v, pub, hand || []); });

    if (v.seq !== pub.seq) {
      var res = pub.result;
      v.log.textContent = !res.who ? res.text : (res.who === me ? 'Tú ' + res.what.replace(/^toma\b/, 'tomas') : res.who + ' ' + res.what) + '. ' + res.note + '.';
      v.log.classList.toggle('is-drink', !!res.drink);
      v.toast.textContent = '';
      if (res.drink && (isNew || pub.phase === 'over')) {
        var box = el('div', 'result-box');
        T().paintResult(box, res, me);
        box.classList.toggle('is-me', res.who === me); // al que toma le dura más
        v.toast.appendChild(box);
      }
      v.toast.classList.toggle('is-final', pub.phase === 'over');
      if (isNew && pub.move) {
        if (pub.move.card) throwCard(v, pub.move, me);
        if (pub.move.to) dealCards(v, pub.move, me);
      }
      if (isNew && res.drink) T().buzzDrink(res.who === me);
      else if (isNew && v.myTurn && !hadTurn && navigator.vibrate) navigator.vibrate(60);
      v.seq = pub.seq;
    }
  }

  /* ==========================================================================
     ANFITRIÓN: pantalla y arranque
     ========================================================================== */
  function renderHost() {
    var root = document.getElementById('tu-root');
    if (!game) return;
    var me = mp().myName();
    render(root, publicState(), me, handOf(me), function (a, v) { handle(me, a, v); }, { isHost: true });
  }

  function showNotice(text, label) {
    var root = document.getElementById('tu-root');
    root._tu = null;
    root.innerHTML = '';
    var box = el('div', 'mp-box');
    box.appendChild(el('p', 'mp-box__title', 'TinkUNO se juega cada uno desde su celular'));
    box.appendChild(el('p', 'mp-box__text', text));
    box.appendChild(btn(label, 'btn btn-primary', function () { T().showScreen('screen-players'); }));
    root.appendChild(box);
  }

  function open() {
    T().showScreen('screen-tinkuno');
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

  window.TinkUno = {
    title: 'TinkUNO',
    open: open,
    handle: handle,
    publicState: publicState,
    privateFor: handOf,
    render: render,
    refresh: renderHost,
    isActive: function () { return !!game; }
  };
  window.TinkiOnline = window.TinkiOnline || {};
  window.TinkiOnline['screen-tinkuno'] = window.TinkUno;
})();
