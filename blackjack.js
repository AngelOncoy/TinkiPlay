// ============================================================
// 21 · Blackjack para tomar, todos contra la banca (con sala)
//
// - El ANFITRIÓN guarda el estado, valida cada jugada y mueve la banca.
//   Las cartas están a la vista; lo único secreto es la carta tapada de la
//   banca, que no sale del anfitrión hasta que termina la ronda.
// - La mesa y los naipes son los de mesa.js.
//
// Reglas:
// - Se apuestan 1, 2 o 3 sorbos antes de ver las cartas.
// - En tu turno pides, te plantas o doblas (apuesta doble y una sola carta).
// - La banca pide hasta llegar a 17. Si abre con 21, la ronda acaba ahí.
// - Pierdes: tomas tu apuesta. Ganas: la repartes. Empatas: nadie toma.
// - 21 con las dos primeras cartas: repartes el doble.
// ============================================================
(function () {
  'use strict';

  var MAX_BET = 3;
  var MAX_PLAYERS = 8;
  var DEALER_STANDS = 17;
  var REVEAL_MS = 650; // por cada carta que destapa la banca al final

  var M = window.TinkMesa, el = M.el, btn = M.btn;
  var game = null; // estado completo (solo en el anfitrión)

  function T() { return window.TinkiPlay; }
  function mp() { return T() && T().mp; }

  function total(cards) {
    var sum = 0, aces = 0;
    cards.forEach(function (id) {
      var r = id.split('-')[0];
      if (r === 'A') aces++;
      sum += r === 'A' ? 1 : r === 'J' || r === 'Q' || r === 'K' ? 10 : Number(r);
    });
    return aces && sum + 10 <= 21 ? sum + 10 : sum; // un As vale 11 si no te pasa
  }
  function isNatural(cards) { return cards.length === 2 && total(cards) === 21; }
  function sips(n) { return n === 1 ? 'un sorbo' : n + ' sorbos'; }

  /* ==========================================================================
     MOTOR (anfitrión)
     ========================================================================== */
  function newRound() {
    var players = M.pickPlayers(M.participants(), mp().myName(), game && game.players, MAX_PLAYERS);
    game = {
      players: players, first: game ? game.first + 1 : 0, // cada ronda abre otro
      phase: 'bet',             // 'bet' apuestan · 'play' por turnos · 'over'
      bets: {}, hands: {}, dealer: [], deck: M.shuffle(M.baraja(1)),
      turn: -1, outcome: {}, shots: {}, give: {}, from: {},
      seq: (game ? game.seq : 0) + 1, move: null, result: 'Cada uno elige su apuesta.'
    };
  }
  function say(text, move) {
    game.result = text;
    game.move = move || null;
    game.seq++;
  }

  function deal() {
    // La mesa gira: el primero en jugar cambia en cada ronda
    var at = game.first % game.players.length;
    game.order = game.players.slice(at).concat(game.players.slice(0, at));
    game.players.forEach(function (p) {
      game.bets[p] = game.bets[p] || 1;
      game.hands[p] = game.deck.splice(0, 2);
    });
    game.dealer = game.deck.splice(0, 2);
    game.phase = 'play';
    say('La banca muestra ' + M.naipeName(game.dealer[0]) + '.');
    if (isNatural(game.dealer)) finish();
    else nextTurn();
  }
  // Pasa al siguiente que todavía puede pedir; si no queda nadie, juega la banca
  function nextTurn() {
    do { game.turn++; } while (game.turn < game.order.length && isNatural(game.hands[game.order[game.turn]]));
    if (game.turn >= game.order.length) finish();
    if (T().turnTick) T().turnTick();
  }

  function finish() {
    var rivals = game.players.some(function (p) { return total(game.hands[p]) <= 21 && !isNatural(game.hands[p]); });
    while (rivals && total(game.dealer) < DEALER_STANDS) game.dealer.push(game.deck.pop());
    var bank = total(game.dealer), bankNatural = isNatural(game.dealer);
    game.players.forEach(function (p) {
      var mine = total(game.hands[p]), natural = isNatural(game.hands[p]);
      var out = mine > 21 ? 'bust'
        : natural ? (bankNatural ? 'push' : 'natural')
        : bankNatural ? 'lose'
        : bank > 21 || mine > bank ? 'win' : mine === bank ? 'push' : 'lose';
      game.outcome[p] = out;
      game.shots[p] = out === 'bust' || out === 'lose' ? game.bets[p] : 0;
      game.give[p] = out === 'win' ? game.bets[p] : out === 'natural' ? game.bets[p] * 2 : 0;
      game.from[p] = {};
    });
    game.phase = 'over';
    say(bankNatural ? 'La banca abrió con 21.' : bank > 21 ? 'La banca se pasó con ' + bank + '.' : 'La banca se quedó con ' + bank + '.');
  }

  function bet(name, n) {
    if (game.phase !== 'bet' || [1, 2, 3].indexOf(n) === -1) return false;
    game.bets[name] = n;
    if (game.players.every(function (p) { return game.bets[p]; })) deal();
    else say(name + ' apostó ' + sips(n) + '.');
    return true;
  }
  function takeCard(name) {
    var card = game.deck.pop();
    game.hands[name].push(card);
    return M.naipeName(card);
  }
  function giveSip(name, to) {
    if (game.phase !== 'over' || !game.give[name] || to === name || game.players.indexOf(to) === -1) return false;
    game.give[name]--;
    game.shots[to]++;
    game.from[to][name] = (game.from[to][name] || 0) + 1;
    say(name + ' le mandó un sorbo a ' + to + '.');
    return true;
  }

  function act(name, action, value) {
    var isHost = mp().isBoss(name);
    if (action === 'restart') {
      if (!isHost || M.participants().length < 2) return false;
      newRound();
      return true;
    }
    if (game.players.indexOf(name) === -1) return false;
    if (action === 'bet') return bet(name, value && value.n);
    if (action === 'give') return giveSip(name, value && value.to);
    if (action === 'deal') { // el anfitrión no espera más: los que faltan van con 1
      if (!isHost || game.phase !== 'bet' || (!game.bets[name] && !mp().isTv())) return false;
      deal();
      return true;
    }
    if (game.phase !== 'play') return false;
    var current = game.order[game.turn];
    if (action === 'skip') {
      if (!isHost || current === name || mp().connected().indexOf(current) !== -1) return false;
      say(current + ' se planta: está sin conexión.');
      nextTurn();
      return true;
    }
    if (name !== current) return false;
    var hand = game.hands[name];
    if (action === 'stand') {
      say(name + ' se plantó con ' + total(hand) + '.');
      nextTurn();
      return true;
    }
    if (action !== 'draw' && !(action === 'double' && hand.length === 2)) return false;
    if (action === 'double') game.bets[name] *= 2;
    var got = takeCard(name), now = total(hand);
    say(name + (action === 'double' ? ' dobló y sacó ' : ' pidió y sacó ') + got + (now > 21 ? '. ¡Se pasó con ' + now + '!' : '.'), { to: name, n: 1 });
    if (action === 'double' || now >= 21) nextTurn();
    return true;
  }

  function handle(name, action, value) {
    if (!game || !act(name, action, value)) return false;
    changed();
    return true;
  }
  // Quien llega mientras apuestan entra ahí mismo; si ya se repartió, en la siguiente
  function admit() {
    if (!game || game.phase !== 'bet') return false;
    var fresh = M.newcomers(game, MAX_PLAYERS);
    if (!fresh.length) return false;
    game.players = game.players.concat(fresh);
    say(M.joinNames(fresh) + (fresh.length > 1 ? ' se sumaron.' : ' se sumó.'));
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
      phase: game.phase, seq: game.seq, result: game.result, move: game.move,
      turn: game.phase === 'play' ? game.order[game.turn] : null,
      dealer: game.phase === 'play' ? [game.dealer[0], null] : game.dealer.slice(), // null: la tapada
      players: game.players.map(function (n) {
        return {
          name: n, online: n === host || online.indexOf(n) !== -1, bet: game.bets[n] || 0, cards: game.hands[n] || [],
          outcome: game.outcome[n] || null, shots: game.shots[n] || 0, give: game.give[n] || 0, from: game.from[n] || {}
        };
      })
    };
  }

  /* ==========================================================================
     VISTA (compartida por anfitrión e invitados)
     ========================================================================== */
  var RULES = '<ul>' +
    '<li>Todos contra <b>la banca</b>. Gana quien se acerca más a 21 sin pasarse.</li>' +
    '<li>Antes de ver tus cartas apuestas <b>1, 2 o 3 sorbos</b>.</li>' +
    '<li>J, Q y K valen 10. El As vale 1 u 11, lo que más te convenga.</li>' +
    '<li><b>Pedir:</b> una carta más. <b>Plantarte:</b> te quedas así.</li>' +
    '<li><b>Doblar:</b> duplicas tu apuesta y recibes solo una carta más.</li>' +
    '<li>La banca pide hasta llegar a 17.</li>' +
    '<li><b>Pierdes</b> o te pasas: tomas tu apuesta. <b>Empatas:</b> no tomas.</li>' +
    '<li><b>Ganas:</b> repartes tu apuesta. Con 21 de entrada, repartes el doble.</li></ul>';
  var HEAD = { bust: 'Te pasaste', lose: 'Perdiste', push: 'Empataste', win: '¡Ganaste!', natural: '¡21 de entrada!' };

  function build(root, send, isHost) {
    var v = M.build(root, { game: 'blackjack', send: send, isHost: isHost, rules: RULES, deckLabel: 'Pedir', deckTitle: 'Pedir una carta' });
    v.box.classList.add('bj');
    v.dealer = el('div', 'bj-dealer');
    v.table.appendChild(v.dealer);
    v.bets = el('div', 'bj-bets');
    v.total = el('div', 'bj-total');
    v.box.insertBefore(v.bets, v.hand);
    v.box.appendChild(v.total);
    v.revealUntil = 0;
    v.drunk = 0;
    return v;
  }

  // Qué dice debajo de cada rival: { text, cls }
  function statusOf(p, pub, hidden) {
    if (pub.phase === 'bet') return p.bet ? { text: 'Apostó ' + p.bet, cls: 'is-ok' } : { text: 'Eligiendo', cls: '' };
    if (pub.phase === 'play' || hidden) return total(p.cards) > 21 ? { text: 'Se pasó', cls: 'is-drink' } : { text: 'Apostó ' + p.bet, cls: '' };
    if (p.shots) return { text: 'Toma ' + p.shots, cls: 'is-drink' };
    if (p.give) return { text: 'Reparte ' + p.give, cls: 'is-ok' };
    return { text: p.outcome === 'push' ? 'Empató' : 'Ganó', cls: 'is-ok' };
  }
  function drawSeats(v, pub, me, canGive, hidden) {
    v.seats.textContent = '';
    M.seatsFor(pub, me).forEach(function (p) {
      var cls = 'tu-seat bj-seat' + (p.name === pub.turn ? ' is-turn' : '') + (p.online ? '' : ' is-off') + (canGive ? ' is-target' : '');
      var seat = canGive ? btn('', cls, function () { v.send('give', { to: p.name }); }) : el('div', cls);
      if (canGive) seat.setAttribute('aria-label', 'Mandar un sorbo a ' + p.name);
      seat._name = p.name;
      var fan = el('span', 'bj-seat__cards');
      p.cards.forEach(function (id) { fan.appendChild(M.naipe('span', id)); });
      if (p.cards.length) fan.appendChild(el('b', 'bj-seat__total', String(total(p.cards))));
      seat.appendChild(fan);
      seat.appendChild(el('span', 'tu-seat__name', p.name));
      var st = statusOf(p, pub, hidden);
      seat.appendChild(el('span', 'bj-seat__state ' + (p.online ? st.cls : ''), p.online ? st.text : 'Sin señal'));
      v.seats.appendChild(seat);
    });
  }

  function drawDealer(v, pub, hidden) {
    var fresh = pub.phase === 'over' && hidden;
    v.dealer.textContent = '';
    if (!pub.dealer.length) return;
    var row = el('div', 'bj-dealer__cards');
    row.style.setProperty('--n', pub.dealer.length);
    pub.dealer.forEach(function (id, i) {
      var c = id ? M.naipe('span', id) : el('span', 'tu-card tu-naipe');
      if (!id) c.appendChild(M.cardBack(''));
      if (fresh && i && c.animate) { // se destapan de a una
        c.animate([{ opacity: 0, transform: 'translateX(-60px) rotateY(90deg)' }, { opacity: 1, transform: 'none' }],
          { duration: 350, delay: (i - 1) * REVEAL_MS + 250, fill: 'backwards', easing: 'ease-out' });
      }
      row.appendChild(c);
    });
    v.dealer.appendChild(row);
    var open = pub.dealer.filter(Boolean);
    v.dealer.appendChild(el('span', 'bj-dealer__total', 'Banca' + (hidden ? '' : ': ' + total(open))));
  }

  function drawBets(v, mine) {
    v.bets.textContent = '';
    if (!mine) return;
    v.bets.appendChild(el('p', 'bj-bets__title', mine.bet ? 'Vas con ' + sips(mine.bet) : '¿Cuántos sorbos apuestas?'));
    for (var n = 1; n <= MAX_BET; n++) {
      var b = btn('', 'bj-bet' + (mine.bet === n ? ' is-on' : ''), (function (k) { return function () { v.send('bet', { n: k }); }; })(n));
      b.appendChild(el('b', '', String(n)));
      b.appendChild(el('span', '', n === 1 ? 'sorbo' : 'sorbos'));
      b.setAttribute('aria-pressed', mine.bet === n ? 'true' : 'false');
      v.bets.appendChild(b);
    }
  }

  function drawActions(v, pub, mine, myTurn, hidden, isHost) {
    v.actions.textContent = '';
    if (hidden) return;
    function add(label, cls, action) { v.actions.appendChild(btn(label, 'btn ' + cls, function () { v.send(action); })); }
    if (pub.phase === 'bet') {
      var missing = pub.players.filter(function (p) { return !p.bet; }).length;
      if (isHost && (!mine || mine.bet) && missing && missing < pub.players.length) {
        add('Repartir ya', 'btn-secondary', 'deal');
        v.actions.appendChild(el('p', 'bj-note', (missing === 1 ? 'El que falta va' : 'Los ' + missing + ' que faltan van') + ' con 1 sorbo.'));
      }
      return;
    }
    if (pub.phase === 'play') {
      if (myTurn) {
        add('Pedir', 'btn-primary', 'draw');
        add('Plantarme', 'btn-secondary', 'stand');
        if (mine.cards.length === 2) add('Doblar a ' + mine.bet * 2, 'btn-secondary', 'double');
      }
      var cur = pub.players.filter(function (p) { return p.name === pub.turn; })[0];
      if (isHost && cur && !cur.online) add('Saltar a ' + cur.name, 'btn-secondary', 'skip');
      return;
    }
    if (mine && mine.shots) {
      var who = Object.keys(mine.from);
      v.actions.appendChild(el('p', 'bj-drink', '¡Tomas ' + sips(mine.shots) + '!'));
      if (who.length) v.actions.appendChild(el('p', 'bj-note', 'Te ' + (who.length > 1 ? 'mandaron ' : 'mandó ') + M.joinNames(who) + '.'));
    }
    if (mine && mine.give) {
      v.actions.appendChild(el('p', 'bj-give', 'Reparte ' + sips(mine.give)));
      v.actions.appendChild(el('p', 'bj-note', 'Toca arriba a quién: un toque, un sorbo.'));
    }
    if (isHost) {
      var slow = pub.players.filter(function (p) { return p.give && (!mine || p.name !== mine.name); }).map(function (p) { return p.name; });
      if (slow.length) v.actions.appendChild(el('p', 'bj-note', 'Falta que ' + (slow.length > 1 ? 'repartan ' : 'reparta ') + M.joinNames(slow) + '.'));
      add('Otra ronda', slow.length || (mine && mine.give) ? 'btn-secondary' : 'btn-primary', 'restart');
    }
  }

  function headline(pub, mine, myTurn, hidden, tv) {
    if (tv) return pub.phase === 'bet' ? 'Hagan sus apuestas' : hidden ? 'Juega la banca' : pub.phase === 'over' ? 'Así quedó' : 'Turno de ' + pub.turn;
    if (pub.phase === 'bet') return mine ? (mine.bet ? 'Esperando apuestas' : 'Haz tu apuesta') : 'Apuestas';
    if (!mine) return 'Juegas en la siguiente ronda';
    if (hidden) return 'Juega la banca';
    if (pub.phase === 'over') return HEAD[mine.outcome];
    if (myTurn) return '¡Te toca!';
    return total(mine.cards) > 21 ? 'Te pasaste' : 'Turno de ' + pub.turn;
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
    if (!M.isMine(root, 'blackjack', opts)) v = build(root, send, opts.isHost);
    v.send = send;
    v.redraw = function () { render(root, pub, me, hand, send, opts); };
    var isNew = v.seq !== null && v.seq !== pub.seq;
    // Al terminar, primero se ve jugar a la banca y después el resultado
    if (isNew && pub.phase === 'over' && v.phase !== 'over' && !M.CALM.matches) {
      var wait = (pub.dealer.length - 1) * REVEAL_MS + 500;
      v.revealUntil = Date.now() + wait;
      setTimeout(function () { if (root._tu === v) v.redraw(); }, wait + 20); // salvo que ya estén en otro juego
    }
    if (pub.phase !== 'over') { v.revealUntil = 0; v.drunk = 0; }
    var hidden = Date.now() < v.revealUntil;
    var mine = pub.players.filter(function (p) { return p.name === me; })[0] || null;
    var hadTurn = v.myTurn;
    v.myTurn = !!mine && pub.turn === me;
    var canGive = !hidden && !!mine && mine.give > 0;

    M.when(v, 'seats', [pub.players, pub.turn, pub.phase, me, hidden], function () { drawSeats(v, pub, me, canGive, hidden); });
    M.when(v, 'dealer', [pub.dealer, hidden && pub.phase], function () {
      // Al acabar la espera solo cambia el total: las cartas ya están en su sitio
      drawDealer(v, pub, hidden);
    });
    M.when(v, 'bets', [pub.phase, mine && mine.bet], function () { drawBets(v, pub.phase === 'bet' ? mine : null); });
    v.box.classList.toggle('is-betting', pub.phase === 'bet');
    v.box.classList.toggle('is-mine', v.myTurn || (pub.phase === 'bet' && !!mine && !mine.bet) || canGive);
    v.deck.disabled = !v.myTurn;
    v.turn.textContent = headline(pub, mine, v.myTurn, hidden, opts.tv);
    v.log.textContent = hidden ? '' : pub.result;
    M.when(v, 'actions', [pub.players, pub.phase, pub.turn, hidden], function () { drawActions(v, pub, mine, v.myTurn, hidden, opts.isHost); });

    var cards = mine ? mine.cards : [];
    M.when(v, 'hand', cards, function () {
      M.drawHand(v, cards, { makeCard: function (id) { return M.naipe('div', id); }, drop: function () {}, paint: function () {} });
      v.box.style.setProperty('--mine', cards.length);
      v.total.textContent = cards.length ? total(cards) : '';
      v.total.classList.toggle('is-bust', total(cards) > 21);
      v.total.classList.toggle('is-21', total(cards) === 21);
    });

    if (isNew && pub.move && !hidden) M.dealCards(v, pub.move, me);
    if (isNew && v.myTurn && !hadTurn) { T().sound.turn(); if (navigator.vibrate) navigator.vibrate(60); }
    var toDrink = mine && !hidden ? mine.shots : 0;
    if (toDrink > v.drunk) {
      if (v.seq !== null) T().buzzDrink(true);
      v.drunk = toDrink;
    }
    v.phase = pub.phase;
    v.seq = pub.seq;
  }

  /* ==========================================================================
     ANFITRIÓN: pantalla y arranque
     ========================================================================== */
  function renderHost() {
    if (!game) return;
    var root = document.getElementById('bj-root');
    mp().play('screen-blackjack', root, function (me, pub, send) {
      render(root, pub, me, null, send, { isHost: true, tv: mp().isTv() });
    });
  }

  function open() {
    T().showScreen('screen-blackjack');
    if (!M.ready(document.getElementById('bj-root'), '21')) { game = null; return; }
    if (M.sameTable(game)) { if (!admit()) changed(); return; } // volver al menú sin querer no borra la ronda
    newRound();
    changed();
  }

  window.Blackjack = {
    title: '21',
    open: open,
    handle: handle,
    publicState: publicState,
    privateFor: function () { return null; },
    render: render,
    refresh: renderHost,
    admit: admit,
    needs: function (pub) {
      if (pub.phase === 'play') return [pub.turn];
      return pub.players.filter(function (p) { return pub.phase === 'bet' ? !p.bet : p.give > 0; }).map(function (p) { return p.name; });
    },
    linger: function (pub) { return pub.phase === 'over' ? 6000 : 0; }, // primero se ve jugar a la banca
    isActive: function () { return !!game; },
    // Reglas puras, para probarlas
    rules: { total: total, isNatural: isNatural }
  };
  window.TinkiOnline = window.TinkiOnline || {};
  window.TinkiOnline['screen-blackjack'] = window.Blackjack;
})();
