// ============================================================
// Golpeado · arma tu mano de 7 antes que los demás (con sala)
//
// - El ANFITRIÓN guarda el estado completo y valida cada jugada. Cada
//   INVITADO recibe la mesa + solo SU mano. La mesa es la de mesa.js.
//
// Reglas (versión para la previa: sin golpear por puntos ni codillo):
// - En tu turno jalas del mazo o robas la última carta botada, y botas una.
// - Juegos: 3 o 4 del mismo número, o escalera de 3 o más del mismo palo.
//   El As conecta por los dos lados: Q-K-A, A-2-3 y también K-A-2.
// - Si robas, muestras en la mesa el juego que armaste con esa carta.
// - Ganas cuando no te sobra ninguna: 3 + 4, escalera de 7, o 3 + 3 y una
//   carta que conecte con un juego que otro tenga en la mesa.
// - Los perdedores toman un shot. Quien gana se lleva un premio: lo guarda
//   para salvarse otra ronda o lo gasta para hacer tomar a alguien.
//
// Una carta es 'valor-palo-copia', por ejemplo 'K-corazon-1'.
// ============================================================
(function () {
  'use strict';

  var HAND = 7;
  var MAX_PLAYERS = 6;
  var TWO_DECKS = 5;   // desde cuántos jugadores se usan dos barajas
  var PILE_SHOWN = 10;

  var M = window.TinkMesa, el = M.el, btn = M.btn, cardEl = M.naipe, cardName = M.naipeName;
  var SUITS = M.SUITS, RANKS = M.RANKS;
  var game = null;     // estado completo (solo en el anfitrión)
  var prizes = {};     // premios guardados por nombre: pasan de una ronda a otra

  function T() { return window.TinkiPlay; }
  function mp() { return T() && T().mp; }

  /* ==========================================================================
     CARTAS Y JUEGOS
     ========================================================================== */
  function rankOf(id) { return id.split('-')[0]; }
  function suitOf(id) { return id.split('-')[1]; }
  function num(id) { return RANKS.indexOf(rankOf(id)); }
  function without(list, gone) { return list.filter(function (c) { return gone.indexOf(c) === -1; }); }

  // Devuelve las cartas en orden si forman un juego; si no, null
  function asGroup(cards) {
    if (cards.length < 3) return null;
    if (cards.every(function (c) { return rankOf(c) === rankOf(cards[0]); })) return cards.length <= 4 ? cards.slice() : null;
    if (!cards.every(function (c) { return suitOf(c) === suitOf(cards[0]); })) return null;
    var at = {};
    cards.forEach(function (c) { at[num(c)] = c; });
    if (Object.keys(at).length !== cards.length || cards.length > RANKS.length) return null;
    // Escalera circular: se busca una carta desde la que todas salgan seguidas
    for (var i = 0; i < cards.length; i++) {
      var run = [];
      for (var k = 0; k < cards.length; k++) run.push(at[(num(cards[i]) + k) % RANKS.length]);
      if (run.every(Boolean)) return run;
    }
    return null;
  }

  // Todos los juegos que se arman con card y cartas de pool (sin repetir gemelas)
  function groupsWith(card, pool) {
    var found = [], seen = {};
    for (var mask = 1; mask < (1 << pool.length); mask++) {
      var pickd = pool.filter(function (c, i) { return mask & (1 << i); });
      if (pickd.length < 2) continue;
      var g = asGroup([card].concat(pickd));
      if (!g) continue;
      var key = g.map(function (c) { return rankOf(c) + suitOf(c); }).sort().join();
      if (!seen[key]) { seen[key] = true; found.push(g); }
    }
    return found.sort(function (a, b) { return b.length - a.length; });
  }

  // Engancha las cartas sueltas en juegos de la mesa. En los propios, las que
  // quieras; en los de otros, solo una (la conectora).
  function attach(loose, melds, me, budget) {
    if (!loose.length) return [];
    for (var i = 0; i < loose.length; i++) {
      for (var k = 0; k < melds.length; k++) {
        var cost = melds[k].by === me ? 0 : 1;
        var bigger = cost <= budget && asGroup(melds[k].cards.concat(loose[i]));
        if (!bigger) continue;
        var next = melds.slice();
        next[k] = { id: melds[k].id, by: melds[k].by, cards: bigger };
        var rest = attach(without(loose, [loose[i]]), next, me, budget - cost);
        if (rest) return [{ card: loose[i], meld: melds[k].id }].concat(rest);
      }
    }
    return null;
  }

  // ¿Estas cartas quedan todas en juegos? { groups, links } o null
  function complete(cards, melds, me) {
    function split(rest, groups, loose) {
      if (!rest.length) {
        var links = attach(loose, melds, me, 1);
        return links && { groups: groups, links: links };
      }
      var others = rest.slice(1);
      var options = groupsWith(rest[0], others);
      for (var i = 0; i < options.length; i++) {
        var done = split(without(others, options[i]), groups.concat([options[i]]), loose);
        if (done) return done;
      }
      return split(others, groups, loose.concat(rest[0]));
    }
    return split(cards, [], []);
  }

  // Con 8 cartas: qué botar para ganar
  function winning(cards, melds, me) {
    for (var i = 0; i < cards.length; i++) {
      var done = complete(without(cards, [cards[i]]), melds, me);
      if (done) return { out: cards[i], groups: done.groups, links: done.links };
    }
    return null;
  }

  // Ordena la mano: primero los juegos ya armados y luego las sueltas
  function arrange(cards) {
    function split(rest, groups, loose) {
      if (!rest.length) return { groups: groups, loose: loose };
      var others = rest.slice(1);
      var best = split(others, groups, loose.concat(rest[0]));
      groupsWith(rest[0], others).forEach(function (g) {
        var t = split(without(others, g), groups.concat([g]), loose);
        if (t.loose.length < best.loose.length) best = t;
      });
      return best;
    }
    var a = split(cards.slice().sort(function (x, y) { return num(x) - num(y); }), [], []);
    a.loose.sort(function (x, y) { return SUITS.indexOf(suitOf(x)) - SUITS.indexOf(suitOf(y)) || num(x) - num(y); });
    return a;
  }

  // De qué formas se puede robar la carta de la mesa
  function stealOptions(card, hand, melds, me) {
    if (!card) return [];
    var out = [];
    if (winning(hand.concat(card), melds, me)) out.push({ kind: 'win', cards: [card] });
    groupsWith(card, hand).forEach(function (g) {
      if (g.length <= hand.length) out.push({ kind: 'new', cards: g }); // debe quedar una para botar
    });
    melds.forEach(function (m) {
      var bigger = m.by === me && asGroup(m.cards.concat(card));
      if (bigger) out.push({ kind: 'add', meld: m.id, cards: bigger });
    });
    return out;
  }

  /* ==========================================================================
     MOTOR (anfitrión)
     ========================================================================== */
  function newGame() {
    var players = M.pickPlayers(M.participants(), mp().myName(), game && game.players, MAX_PLAYERS);
    var deck = M.baraja(1);
    if (players.length >= TWO_DECKS) deck = deck.concat(M.baraja(2));
    M.shuffle(deck);
    var hands = {};
    players.forEach(function (p) { hands[p] = deck.splice(0, HAND); });
    var first = game && players.indexOf(game.winner) !== -1 ? players.indexOf(game.winner) : 0;
    game = {
      players: players, hands: hands, deck: deck, discard: [deck.pop()],
      melds: [], nextMeld: 1,    // juegos a la vista: { id, by, cards }
      turn: first, step: 'draw', // 'draw' jala o roba · 'discard' bota
      drawn: null,               // la que acaba de jalar
      phase: 'play', winner: null, reveal: null, shots: {}, saved: [],
      seq: (game ? game.seq : 0) + 1, move: null,
      result: { text: 'Empieza ' + players[first] + '.' }
    };
  }

  // move: { by, card } alguien botó · { to, n } alguien jaló
  function say(result, move) {
    game.result = result;
    game.move = move || null;
    game.seq++;
  }
  function endTurn() {
    game.turn = (game.turn + 1) % game.players.length;
    game.step = 'draw';
    game.drawn = null;
    if (T().turnTick) T().turnTick();
  }
  function takeFromDeck(name) {
    if (!game.deck.length) { // se barajan las botadas, menos la última
      var top = game.discard.pop();
      game.deck = M.shuffle(game.discard);
      game.discard = [top];
    }
    if (!game.deck.length) return false;
    game.drawn = game.deck.pop();
    game.hands[name].push(game.drawn);
    game.step = 'discard';
    return true;
  }
  function throwOut(name, card) {
    game.hands[name] = without(game.hands[name], [card]);
    game.discard.push(card);
  }

  function win(name) {
    var w = winning(game.hands[name], game.melds, name);
    if (!w) return false;
    throwOut(name, w.out);
    game.phase = 'over';
    game.winner = name;
    game.reveal = { groups: w.groups, links: w.links };
    game.players.forEach(function (p) { game.shots[p] = p === name ? 0 : 1; });
    prizes[name] = (prizes[name] || 0) + 1;
    say({ text: 'Ganó ' + name + '.' }, { by: name, card: w.out });
    return true;
  }

  function steal(name, value) {
    var top = game.discard[game.discard.length - 1], hand = game.hands[name];
    var pick = stealOptions(top, hand, game.melds, name).filter(function (o) {
      return o.kind === value.kind && (o.kind === 'win' || (o.kind === 'add' ? o.meld === value.meld
        : Array.isArray(value.cards) && o.cards.slice().sort().join() === value.cards.slice().sort().join()));
    })[0];
    if (!pick) return false;
    game.discard.pop();
    if (pick.kind === 'win') { hand.push(top); return win(name); }
    if (pick.kind === 'new') {
      game.hands[name] = without(hand, pick.cards);
      game.melds.push({ id: game.nextMeld++, by: name, cards: pick.cards });
    } else {
      game.melds.forEach(function (m) { if (m.id === pick.meld) m.cards = pick.cards; });
    }
    game.step = 'discard';
    say({ text: name + ' robó el ' + cardName(top) + ' y mostró ' + pick.cards.map(rankOf).join('-') + '.' }, { stole: name, card: top });
    return true;
  }

  function usePrize(name, value) {
    if (game.phase !== 'over' || !prizes[name] || !value) return false;
    if (value.use === 'save') {
      if (!game.shots[name]) return false;
      game.shots[name]--;
      game.saved.push(name);
      say({ text: name + ' usó un premio y se salvó.' });
    } else {
      var to = value.to;
      if (to === name || to === game.winner || game.players.indexOf(to) === -1) return false;
      game.shots[to]++;
      say({ who: to, what: 'toma un shot más', note: 'Lo mandó ' + name, drink: true });
    }
    prizes[name]--;
    return true;
  }

  function act(name, action, value) {
    var isHost = mp().isBoss(name);
    if (action === 'restart') {
      if (!isHost || M.participants().length < 2) return false;
      newGame();
      return true;
    }
    if (!game.hands[name]) return false;
    if (action === 'prize') return usePrize(name, value);
    if (game.phase !== 'play') return false;
    var current = game.players[game.turn];

    if (action === 'skip') {
      if (!isHost || current === name || mp().connected().indexOf(current) !== -1) return false;
      if (game.step === 'discard') throwOut(current, game.drawn || game.hands[current][0]);
      say({ text: 'Se saltó a ' + current + ', que está sin conexión.' });
      endTurn();
      return true;
    }
    if (name !== current) return false;
    if (action === 'draw' && game.step === 'draw') {
      if (!takeFromDeck(name)) return false;
      say({ text: name + ' jaló del mazo.' }, { to: name, n: 1 });
      return true;
    }
    if (action === 'steal' && game.step === 'draw') return !!value && steal(name, value);
    if (action === 'win' && game.step === 'discard') return win(name);
    if (action === 'discard' && game.step === 'discard') {
      if (!value || game.hands[name].indexOf(value.card) === -1) return false;
      throwOut(name, value.card);
      say({ text: name + ' botó el ' + cardName(value.card) + '.' }, { by: name, card: value.card });
      endTurn();
      return true;
    }
    return false;
  }

  function handle(name, action, value) {
    if (!game || !act(name, action, value)) return false;
    changed();
    return true;
  }
  // Llegó gente a media ronda: entra al final del orden con su mano
  function admit() {
    if (!game || game.phase !== 'play') return false;
    var fresh = M.newcomers(game, MAX_PLAYERS)
      // si no alcanzan las cartas, esperan a la siguiente ronda
      .slice(0, Math.max(0, Math.floor((game.deck.length - 8) / HAND)));
    if (!fresh.length) return false;
    fresh.forEach(function (n) {
      game.players.push(n);
      game.hands[n] = [];
      game.hands[n] = game.deck.splice(0, HAND);
    });
    say({ text: M.joinNames(fresh) + (fresh.length > 1 ? ' entraron' : ' entró') + ' a la ronda.' }, { to: fresh[0], n: HAND });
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
      phase: game.phase, step: game.step, seq: game.seq, result: game.result, move: game.move,
      players: game.players.map(function (n) {
        return { name: n, count: game.hands[n].length, online: n === host || online.indexOf(n) !== -1, prizes: prizes[n] || 0 };
      }),
      waiting: M.participants().filter(function (n) { return game.players.indexOf(n) === -1; }).length,
      turn: game.players[game.turn], melds: game.melds,
      top: game.discard[game.discard.length - 1] || null, pile: game.discard.slice(-PILE_SHOWN),
      winner: game.winner, reveal: game.reveal, shots: game.shots, saved: game.saved
    };
  }
  function handOf(name) { return game && game.hands[name] ? game.hands[name].slice() : null; }

  /* ==========================================================================
     VISTA (compartida por anfitrión e invitados)
     ========================================================================== */
  var RULES = '<ul>' +
    '<li><b>Gana</b> el primero que arma sus 7 cartas sin que le sobre ninguna.</li>' +
    '<li><b>Juegos:</b> 3 o 4 del mismo número, o escalera de 3 o más del mismo palo. El As va con el 2 y con la K.</li>' +
    '<li>En tu turno <b>jalas</b> del mazo o <b>robas</b> la última carta de la mesa. Después botas una.</li>' +
    '<li>Si robas, <b>muestras</b> en la mesa el juego que armaste.</li>' +
    '<li>Si tienes dos juegos de 3, tu séptima carta puede <b>conectar</b> con un juego de la mesa.</li>' +
    '<li>Los que pierden toman <b>un shot</b>.</li>' +
    '<li>El ganador se lleva un <b>premio</b>: lo guarda para salvarse otra ronda, o lo gasta y manda un shot.</li></ul>';

  function cardRow(cards, cls) {
    var row = el('span', 'gp-row' + (cls ? ' ' + cls : ''));
    cards.forEach(function (id) { row.appendChild(cardEl('span', id)); });
    return row;
  }

  function build(root, send, isHost) {
    var v = M.build(root, { game: 'golpeado', send: send, isHost: isHost, rules: RULES, deckLabel: 'Jalar', deckTitle: 'Jalar del mazo' });
    v.box.classList.add('gp');
    v.picked = null;
    v.stealing = false;
    v.giving = false;
    v.steal = btn('Robar', 'gp-steal', function () { v.stealing = true; v.redraw(); });
    v.table.appendChild(v.steal);
    v.melds = el('div', 'gp-melds');
    v.box.insertBefore(v.melds, v.actions);
    v.prize = el('p', 'gp-prize');
    v.info.appendChild(v.prize);
    v.info.appendChild(v.actions);
    v.picker = el('div', 'tu-picker gp-picker hidden');
    v.over = el('div', 'gp-over hidden');
    v.box.appendChild(v.picker);
    v.box.appendChild(v.over);
    return v;
  }

  function drawMelds(v, pub, me, links) {
    v.melds.textContent = '';
    if (!pub.melds.length) v.melds.appendChild(el('p', 'gp-melds__empty', 'Aquí salen los juegos que arman al robar'));
    pub.melds.forEach(function (m) {
      var box = el('div', 'gp-meld' + (links[m.id] ? ' is-link' : ''));
      box._id = m.id;
      box.appendChild(cardRow(m.cards));
      box.appendChild(el('span', 'gp-meld__by', links[m.id] ? 'Conecta tu ' + rankOf(links[m.id]) : m.by === me ? 'Tuyo' : m.by));
      v.melds.appendChild(box);
    });
  }
  // Qué suelta mía conecta con cada juego ajeno
  function linksFor(pub, me, loose) {
    var links = {};
    pub.melds.forEach(function (m) {
      if (m.by === me) return;
      loose.forEach(function (c) { if (!links[m.id] && asGroup(m.cards.concat(c))) links[m.id] = c; });
    });
    return links;
  }

  function drawPicker(v, options) {
    v.picker.textContent = '';
    v.picker.appendChild(el('p', 'tu-picker__title', options.length > 1 ? '¿Qué juego muestras en la mesa?' : 'Muestras este juego en la mesa'));
    var list = el('div', 'gp-options');
    options.forEach(function (o) {
      var b = btn('', 'gp-option', function () {
        v.stealing = false;
        v.picker.classList.add('hidden');
        v.send('steal', o.kind === 'new' ? { kind: 'new', cards: o.cards } : { kind: o.kind, meld: o.meld });
      });
      b.appendChild(cardRow(o.cards));
      b.appendChild(el('span', '', o.kind === 'win' ? '¡Con esta ganas!' : o.kind === 'add' ? 'Agrandar el tuyo' : 'Mostrar'));
      list.appendChild(b);
    });
    v.picker.appendChild(list);
    v.picker.appendChild(btn('Mejor no', 'tu-picker__cancel', function () { v.stealing = false; v.redraw(); }));
  }

  // Un toque la levanta y el segundo la bota; arrastrarla a la mesa la bota de una
  function drop(v, c) {
    if (!c.classList.contains('is-playable')) return;
    if (!c._dragged && v.picked !== c._id) { v.picked = c._id; v.redraw(); return; }
    v.from = { id: c._id, rect: c.getBoundingClientRect() };
    v.picked = null;
    v.send('discard', { card: c._id });
  }
  function drawHand(v, hand, sorted, canDrop) {
    var ids = [], spots = [], at = 0, grouped = {};
    sorted.groups.concat(sorted.loose.length ? [sorted.loose] : []).forEach(function (g, i) {
      if (i) at += 0.35;
      g.forEach(function (id) { ids.push(id); spots.push(at++); if (g !== sorted.loose) grouped[id] = true; });
    });
    M.drawHand(v, ids, {
      spots: spots,
      makeCard: function (id) { return cardEl('button', id); },
      drop: drop,
      paint: function (c, id) {
        c.classList.toggle('is-playable', canDrop);
        c.classList.toggle('is-grouped', !!grouped[id]);
        c.classList.toggle('is-picked', v.picked === id);
        c.setAttribute('aria-disabled', canDrop ? 'false' : 'true');
      }
    });
  }

  function drawActions(v, pub, me, canWin, isHost) {
    v.actions.textContent = '';
    if (pub.phase !== 'play') return;
    if (canWin) v.actions.appendChild(btn('¡Gané!', 'btn btn-primary tu-shout', function () { v.send('win'); }));
    else if (v.picked) {
      v.actions.appendChild(btn('Botar ' + cardName(v.picked), 'btn btn-secondary', function () {
        var card = v.picked;
        v.picked = null;
        v.send('discard', { card: card });
      }));
    }
    var cur = pub.players.filter(function (p) { return p.name === pub.turn; })[0];
    if (isHost && pub.turn !== me && !cur.online) v.actions.appendChild(btn('Saltar a ' + cur.name, 'btn btn-secondary', function () { v.send('skip'); }));
    if (isHost && pub.waiting && pub.players.length < MAX_PLAYERS) {
      v.actions.appendChild(M.twoTaps('Repartir con ' + (pub.waiting === 1 ? 'el que llegó' : 'los ' + pub.waiting + ' que llegaron'), function () { v.send('restart'); }));
    }
  }

  function shotText(n) { return n === 1 ? 'un shot' : n + ' shots'; }
  function drawOver(v, pub, me, isHost) {
    v.over.textContent = '';
    if (pub.phase !== 'over') return;
    var won = pub.winner === me, mine = pub.shots[me], my = pub.players.filter(function (p) { return p.name === me; })[0];
    v.over.appendChild(el('p', 'gp-over__title', won ? '¡Ganaste!' : 'Ganó ' + pub.winner));

    // La mano ganadora: lo que ya estaba en la mesa, lo que tenía y la conectora
    var show = el('div', 'gp-over__hand');
    pub.melds.forEach(function (m) { if (m.by === pub.winner) show.appendChild(cardRow(m.cards)); });
    pub.reveal.groups.forEach(function (g) { show.appendChild(cardRow(g)); });
    pub.reveal.links.forEach(function (l) {
      var m = pub.melds.filter(function (x) { return x.id === l.meld; })[0];
      var box = el('span', 'gp-over__link');
      box.appendChild(cardRow([l.card]));
      box.appendChild(el('small', '', m.by === pub.winner ? 'a su juego' : 'conecta con ' + m.by));
      show.appendChild(box);
    });
    v.over.appendChild(show);

    var line = el('p', 'gp-over__me' + (mine ? ' is-drink' : ''));
    line.textContent = mine ? '¡Tú tomas ' + shotText(mine) + '!' : won ? 'Tú no tomas. Te llevas un premio.' : my ? 'Te salvaste: no tomas.' : '';
    v.over.appendChild(line);
    var others = pub.players.filter(function (p) { return p.name !== me && pub.shots[p.name]; });
    if (others.length) {
      v.over.appendChild(el('p', 'gp-over__rest', (mine ? 'También toman: ' : 'Toman: ') +
        others.map(function (p) { return p.name + (pub.shots[p.name] > 1 ? ' (' + pub.shots[p.name] + ')' : ''); }).join(', ') + '.'));
    }

    var foot = el('div', 'gp-over__foot');
    if (v.giving) {
      foot.appendChild(el('span', 'gp-over__ask', '¿A quién?'));
      pub.players.forEach(function (p) {
        if (p.name === me || p.name === pub.winner) return;
        foot.appendChild(btn(p.name, 'chip', function () { v.giving = false; v.send('prize', { use: 'give', to: p.name }); }));
      });
      foot.appendChild(btn('Guardarlo', 'link-btn', function () { v.giving = false; v.redraw(); }));
    } else {
      if (my && my.prizes) {
        var have = my.prizes > 1 ? ' (tienes ' + my.prizes + ')' : '';
        if (mine) foot.appendChild(btn('Usar premio y salvarme' + have, 'btn btn-primary', function () { v.send('prize', { use: 'save' }); }));
        if (pub.players.some(function (p) { return p.name !== me && p.name !== pub.winner; })) {
          foot.appendChild(btn('Hacer tomar a alguien' + (mine ? '' : have), 'btn btn-secondary', function () { v.giving = true; v.redraw(); }));
        }
      }
      if (isHost) foot.appendChild(btn('Otra ronda', won || !my || !my.prizes ? 'btn btn-primary' : 'btn btn-secondary', function () { v.send('restart'); }));
      else foot.appendChild(el('span', 'gp-over__ask', 'El anfitrión reparte la siguiente.'));
    }
    v.over.appendChild(foot);
  }

  // La carta robada viaja del montón al juego que se mostró
  function flyToMeld(v) {
    var box = v.melds.lastElementChild;
    if (!box || !box.animate || M.CALM.matches) return;
    var d = M.between(box.getBoundingClientRect(), v.pile.getBoundingClientRect());
    box.animate([{ transform: 'translate(' + d.x + 'px,' + d.y + 'px) scale(1.5)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.25,.8,.35,1)' });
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
    if (!M.isMine(root, 'golpeado', opts)) v = build(root, send, opts.isHost);
    v.send = send;
    v.redraw = function () { render(root, pub, me, hand, send, opts); };
    var isNew = v.seq !== null && v.seq !== pub.seq;
    var hadTurn = v.myTurn;
    var playing = pub.phase === 'play';
    v.myTurn = !!hand && playing && pub.turn === me;
    var canDraw = v.myTurn && pub.step === 'draw', canDrop = v.myTurn && pub.step === 'discard';
    if (!canDrop || hand.indexOf(v.picked) === -1) v.picked = null;
    if (!canDraw) v.stealing = false;
    if (playing) v.giving = false;

    M.when(v, 'seats', [pub.players, pub.turn, pub.phase, me], function () { M.drawSeats(v, pub, me); });
    M.when(v, 'pile', pub.pile, function () { M.drawPile(v, pub, cardEl); });
    // Lo caro de calcular solo se repite si cambian la mano o la mesa
    M.when(v, 'think', [hand, pub.melds, pub.top, canDraw, canDrop], function () {
      v.sorted = arrange(hand || []);
      v.links = hand ? linksFor(pub, me, v.sorted.loose) : {};
      v.options = canDraw ? stealOptions(pub.top, hand, pub.melds, me) : [];
      v.canWin = canDrop && !!winning(hand, pub.melds, me);
    });
    M.when(v, 'melds', [pub.melds, v.links], function () { drawMelds(v, pub, me, v.links); });
    v.deck.disabled = !canDraw;
    v.steal.disabled = !v.options.length;
    v.steal.classList.toggle('hidden', !canDraw);
    v.steal.textContent = v.options.length ? 'Robar' : 'No te sirve';
    v.turn.textContent = !playing ? 'Fin de la ronda' : !hand && !opts.tv ? 'Juegas en la siguiente ronda'
      : canDraw ? (v.options.length ? 'Jala o roba' : 'Te toca jalar') : canDrop ? 'Bota una carta' : 'Turno de ' + pub.turn;
    v.box.classList.toggle('is-mine', v.myTurn);
    M.when(v, 'picker', [v.stealing, v.options], function () { if (v.stealing) drawPicker(v, v.options); });
    v.picker.classList.toggle('hidden', !v.stealing);
    var cur = pub.players.filter(function (p) { return p.name === pub.turn; })[0];
    M.when(v, 'actions', [pub.phase, pub.turn, pub.waiting, cur.online, v.canWin, v.picked], function () { drawActions(v, pub, me, v.canWin, opts.isHost); });
    M.when(v, 'hand', [hand, canDrop, v.picked], function () { drawHand(v, hand || [], v.sorted, canDrop); });
    M.when(v, 'over', [pub.phase, pub.shots, pub.players, v.giving], function () { drawOver(v, pub, me, opts.isHost); });
    v.over.classList.toggle('hidden', playing);
    var saved = pub.players.filter(function (p) { return p.name === me; }).map(function (p) { return p.prizes; })[0];
    v.prize.textContent = saved ? 'Tienes ' + saved + (saved === 1 ? ' premio' : ' premios') : '';

    if (v.seq !== pub.seq) {
      var res = pub.result;
      v.log.textContent = res.who ? res.who + ' ' + res.what + '. ' + res.note + '.' : res.text;
      if (isNew && pub.move) {
        if (pub.move.by) M.throwCard(v, pub.move, me);
        if (pub.move.to) M.dealCards(v, pub.move, me);
        if (pub.move.stole) flyToMeld(v);
      }
      var drinksNow = (pub.shots[me] || 0) > (v.shots || 0);
      if (isNew && drinksNow) T().buzzDrink(true);
      else if (isNew && v.myTurn && !hadTurn) { T().sound.turn(); if (navigator.vibrate) navigator.vibrate(60); }
      if (isNew && pub.phase === 'over') T().sound.play('vaso', 0, 850);
      v.shots = pub.shots[me] || 0;
      v.seq = pub.seq;
    }
  }

  /* ==========================================================================
     ANFITRIÓN: pantalla y arranque
     ========================================================================== */
  function renderHost() {
    if (!game) return;
    var root = document.getElementById('gp-root');
    mp().play('screen-golpeado', root, function (me, pub, send) {
      render(root, pub, me, handOf(me), send, { isHost: true, tv: mp().isTv() });
    });
  }

  function open() {
    T().showScreen('screen-golpeado');
    if (!M.ready(document.getElementById('gp-root'), 'Golpeado')) { game = null; return; }
    if (M.sameTable(game)) { if (!admit()) changed(); return; } // volver al menú sin querer no borra la ronda
    newGame();
    changed();
  }

  window.Golpeado = {
    title: 'Golpeado',
    open: open,
    handle: handle,
    publicState: publicState,
    privateFor: handOf,
    render: render,
    refresh: renderHost,
    admit: admit,
    needs: function (pub) { return pub.phase === 'play' ? [pub.turn] : []; },
    secret: function (pub) { return pub.phase === 'play'; },
    isActive: function () { return !!game; },
    // Reglas puras, para probarlas
    rules: { asGroup: asGroup, complete: complete, winning: winning, arrange: arrange, stealOptions: stealOptions }
  };
  window.TinkiOnline = window.TinkiOnline || {};
  window.TinkiOnline['screen-golpeado'] = window.Golpeado;
})();
