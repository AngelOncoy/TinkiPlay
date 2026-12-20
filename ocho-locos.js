// ============================================================
// Ocho Locos (versión para tomar) · se juega con sala multijugador
//
// - El ANFITRIÓN guarda el estado completo (mazo, manos, turno) y
//   valida cada jugada. Su pantalla es la mesa; su propia mano va
//   oculta detrás de un botón.
// - Cada INVITADO recibe la mesa pública + solo SU mano.
// - render() dibuja la misma vista para anfitrión e invitados.
//
// Reglas: mismo palo o mismo número. 8 = comodín (cambia el palo y
// quien lo juega elige a alguien que toma 1 sorbo). 2 = el siguiente
// roba 2 o toma 2 sorbos (se acumula con otro 2; J y Q no lo cortan).
// J salta al siguiente. Q cambia el sentido. Si no puedes jugar,
// robas 1 y tomas 1 sorbo. Con 1 carta hay que tocar "¡Ocho!"; si
// alguien te pilla antes, robas 2 y tomas 1 sorbo. El último en
// quedarse con cartas toma.
// ============================================================
(function () {
  'use strict';

  var SUITS = ['corazon', 'oro', 'trebol', 'pica'];
  var SUIT_NAMES = { corazon: 'Corazón', oro: 'Oro', trebol: 'Trébol', pica: 'Pica' };
  var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var SPECIAL_START = ['8', '2', 'J', 'Q'];

  var game = null;       // estado completo (solo en el anfitrión)
  var ui = {};           // estado local de la vista (8 elegido, mano visible)

  function T() { return window.TinkiPlay; }
  function mp() { return T() && T().mp; }

  /* ---------------- Cartas ---------------- */
  function rankOf(id) { return id.split('-')[0]; }
  function suitOf(id) { return id.split('-')[1]; }
  function cardSrc(id) { return rankOf(id) === '8' ? '/cards/8-comodin.svg' : '/cards/' + id + '.svg'; }
  function cardName(id) {
    return rankOf(id) === '8' ? 'un 8 comodín' : rankOf(id) + ' de ' + SUIT_NAMES[suitOf(id)];
  }

  function canPlay(id, pub) {
    if (!pub || !pub.top) return false;
    if (pub.pending > 0) return rankOf(id) === '2';
    if (rankOf(id) === '8') return true;
    return suitOf(id) === pub.suit || rankOf(id) === rankOf(pub.top);
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ==========================================================================
     MOTOR DEL JUEGO (anfitrión)
     ========================================================================== */
  function participants() {
    var m = mp();
    var host = m && m.myName();
    var online = (m && m.connected()) || [];
    return T().state.players.filter(function (n) { return n === host || online.indexOf(n) !== -1; });
  }

  // Una baraja completa barajada
  function freshDeck() {
    var d = [];
    SUITS.forEach(function (s) { RANKS.forEach(function (r) { d.push(r + '-' + s); }); });
    return shuffle(d);
  }

  function newGame() {
    var players = participants();
    var n = players.length;
    var per = n <= 4 ? 7 : 5;

    // Mazo "infinito": se juntan las barajas necesarias para repartir y que
    // sobren al menos 20; si luego se acaba, drawCards agrega otra.
    var deck = [];
    while (deck.length < n * per + 21) deck = deck.concat(freshDeck());
    shuffle(deck);
    var hands = {};
    players.forEach(function (p) { hands[p] = deck.splice(0, per); });

    var idx = deck.findIndex(function (c) { return SPECIAL_START.indexOf(rankOf(c)) === -1; });
    var top = deck.splice(idx, 1)[0];

    game = {
      players: players,
      hands: hands,
      deck: deck,
      discard: [top],
      top: top,
      suit: suitOf(top),
      dir: 1,
      turn: 0,
      pending: 0,
      hasDrawn: false,
      phase: 'play',          // 'play' | 'over'
      called: {},             // quién cantó "¡Ocho!"
      vulnerable: null,       // quién quedó con 1 carta sin cantar
      done: [],               // orden en que se quedaron sin cartas
      loser: null,
      log: 'Empieza ' + players[0] + '. En la mesa: ' + cardName(top) + '.'
    };
  }

  function active(name) { return game.done.indexOf(name) === -1; }

  function nextIndex(from, steps) {
    var i = from, n = game.players.length, moved = 0;
    var guard = 0;
    while (moved < steps && guard++ < n * 4) {
      i = (i + game.dir + n) % n;
      if (active(game.players[i])) moved++;
    }
    return i;
  }

  function drawCards(name, count) {
    var got = 0;
    for (var k = 0; k < count; k++) {
      if (!game.deck.length) {
        // Primero se rebarajan las jugadas (menos la de la mesa)…
        var keep = game.discard.pop();
        game.deck = shuffle(game.discard);
        game.discard = [keep];
      }
      // …y si aún no alcanza, entra una baraja nueva: el mazo nunca se acaba
      if (!game.deck.length) game.deck = freshDeck();
      game.hands[name].push(game.deck.pop());
      got++;
    }
    if (game.hands[name].length > 2) delete game.called[name];
    return got;
  }

  function endTurn(steps) {
    game.turn = nextIndex(game.turn, steps || 1);
    game.hasDrawn = false;
    if (window.TinkiPlay.turnTick) window.TinkiPlay.turnTick();
  }

  function finishIfNeeded(name) {
    if (game.hands[name].length) return false;
    game.done.push(name);
    var left = game.players.filter(active);
    if (left.length <= 1) {
      game.phase = 'over';
      game.loser = left[0] || null;
      game.log = name + ' se quedó sin cartas. ' +
        (game.loser ? '¡' + game.loser + ' es el último y toma!' : '¡Fin de la ronda!');
      return true;
    }
    game.log += ' ' + name + ' se quedó sin cartas.';
    return false;
  }

  // Acción de un jugador (anfitrión o invitado). Devuelve true si cambió algo.
  function handle(name, action, value) {
    if (!game) return false;
    var isHost = mp() && mp().myName() === name;

    if (action === 'restart' && isHost) { newGame(); return changed(); }
    if (game.phase !== 'play') return false;

    var current = game.players[game.turn];
    var hand = game.hands[name];

    if (action === 'ocho') {
      if (!hand || hand.length > 2) return false;
      game.called[name] = true;
      if (game.vulnerable === name) game.vulnerable = null;
      game.log = '¡' + name + ' cantó "Ocho"!';
      return changed();
    }

    if (action === 'catch') {
      var v = game.vulnerable;
      if (!v || v === name || game.called[v]) return false;
      drawCards(v, 2);
      game.vulnerable = null;
      game.log = '¡' + name + ' pilló a ' + v + ' sin cantar "Ocho"! ' + v + ' roba 2 y toma 1 sorbo.';
      return changed();
    }

    if (action === 'skip' && isHost) {
      var online = mp().connected();
      if (current === name || online.indexOf(current) !== -1) return false;
      game.log = 'Se saltó el turno de ' + current + ' (desconectado).';
      game.vulnerable = null;
      endTurn(1);
      return changed();
    }

    if (name !== current) return false;

    // Cualquier acción del jugador en turno cierra la ventana para pillar al anterior
    if (game.vulnerable && game.vulnerable !== name) game.vulnerable = null;

    if (action === 'play') {
      var id = value && value.card;
      var pos = hand.indexOf(id);
      if (pos === -1 || !canPlay(id, publicState())) return false;
      var r = rankOf(id);
      var drinker = null, suit = suitOf(id);
      if (r === '8') {
        suit = value.suit;
        drinker = value.drinker;
        if (SUITS.indexOf(suit) === -1 || game.players.indexOf(drinker) === -1) return false;
      }

      hand.splice(pos, 1);
      game.top = id;
      game.discard.push(id);
      game.suit = suit;

      var msg = name + ' jugó ' + cardName(id) + '.';
      var steps = 1;
      if (r === '8') msg = name + ' jugó un 8: cambia a ' + SUIT_NAMES[suit] + ' y ' + (drinker === name ? 'se hace tomar 1 sorbo a sí mismo.' : drinker + ' toma 1 sorbo.');
      else if (r === '2') { game.pending += 2; msg += ' El siguiente roba ' + game.pending + ' o toma ' + game.pending + ' sorbos.'; }
      else if (r === 'J') { steps = 2; msg += ' ¡Salta al siguiente!'; }
      else if (r === 'Q') { game.dir *= -1; msg += ' ¡Cambia el sentido!'; }
      game.log = msg;

      if (hand.length === 1 && !game.called[name]) game.vulnerable = name;
      if (finishIfNeeded(name)) return changed();
      endTurn(steps);
      return changed();
    }

    if (action === 'take-cards' && game.pending > 0) {
      var n = game.pending;
      drawCards(name, n);
      game.pending = 0;
      game.log = name + ' robó ' + n + ' cartas.';
      endTurn(1);
      return changed();
    }

    if (action === 'drink' && game.pending > 0) {
      game.log = name + ' prefirió tomar ' + game.pending + ' sorbos.';
      game.pending = 0;
      endTurn(1);
      return changed();
    }

    if (action === 'draw' && game.pending === 0 && !game.hasDrawn) {
      drawCards(name, 1);
      game.hasDrawn = true;
      game.log = name + ' no pudo jugar: roba 1 y toma 1 sorbo.';
      return changed();
    }

    if (action === 'pass' && game.hasDrawn) {
      game.log = name + ' pasa.';
      endTurn(1);
      return changed();
    }
    return false;
  }

  function changed() {
    renderHost();
    if (mp()) mp().sync();
    return true;
  }

  function publicState() {
    if (!game) return null;
    var online = (mp() && mp().connected()) || [];
    var host = mp() && mp().myName();
    return {
      phase: game.phase,
      players: game.players.map(function (n) {
        return {
          name: n,
          count: game.hands[n].length,
          online: n === host || online.indexOf(n) !== -1,
          place: game.done.indexOf(n) === -1 ? 0 : game.done.indexOf(n) + 1,
          called: !!game.called[n]
        };
      }),
      turn: game.players[game.turn],
      top: game.top,
      suit: game.suit,
      dir: game.dir,
      pending: game.pending,
      hasDrawn: game.hasDrawn,
      vulnerable: game.vulnerable,
      loser: game.loser,
      deck: game.deck.length,
      log: game.log,
      host: host
    };
  }

  function handOf(name) { return game && game.hands[name] ? game.hands[name].slice() : null; }

  /* ==========================================================================
     VISTA (compartida por anfitrión e invitados)
     ========================================================================== */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function icon(name) { return T() && T().icon ? T().icon(name) : ''; }
  function btn(label, cls, onClick, iconName) {
    var b = el('button', 'btn ' + cls);
    b.innerHTML = iconName ? icon(iconName) : '';
    b.appendChild(document.createTextNode(label));
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function cardImg(id, cls) {
    var img = el('img', 'ol-card ' + (cls || ''));
    img.src = id ? cardSrc(id) : '/cards/dorso.svg';
    img.alt = id ? cardName(id) : 'Mazo';
    img.draggable = false;
    return img;
  }
  function suitIcon(s) {
    var img = el('img', 'ol-suit-icon');
    img.src = '/cards/palos/palo-' + s + '.svg';
    img.alt = '';
    return img;
  }


  // Secciones estables: si su clave no cambió, se reutiliza el mismo nodo.
  // Así un toque no se pierde cuando otro jugador hace algo al mismo tiempo.
  function collectKept(root) {
    var kept = {};
    Array.prototype.forEach.call(root.querySelectorAll('[data-keep]'), function (n) { kept[n.getAttribute('data-keep')] = n; });
    return kept;
  }
  function stable(kept, key, build) {
    var n = kept[key];
    if (n) return n;
    n = build();
    n.setAttribute('data-keep', key);
    return n;
  }

  function render(root, pub, me, hand, send, opts) {
    opts = opts || {};
    var kept = collectKept(root);
    root.innerHTML = '';
    if (!pub) {
      root.appendChild(el('p', 'status-text', 'Esperando a que empiece la partida…'));
      return;
    }
    var key = root.id;
    var st = ui[key] = ui[key] || { pick8: null, suit: null, drinker: null, showHand: !opts.hideHand };
    var myTurn = pub.turn === me && pub.phase === 'play';
    var inGame = !!hand;

    // --- Cabecera de turno ---
    var head = el('div', 'ol-head');
    var turn = el('p', 'ol-turn' + (myTurn ? ' ol-turn--me' : ''),
      pub.phase === 'over' ? 'Fin de la ronda' : myTurn ? '¡Te toca!' : 'Turno de ' + pub.turn);
    head.appendChild(turn);
    var chips = el('div', 'ol-head__chips');
    var dir = el('span', 'ol-chip');
    dir.innerHTML = icon(pub.dir === 1 ? 'cw' : 'ccw');
    dir.appendChild(document.createTextNode(pub.dir === 1 ? 'Horario' : 'Antihorario'));
    chips.appendChild(dir);
    if (pub.pending > 0) chips.appendChild(el('span', 'ol-chip ol-chip--hot', '+' + pub.pending));
    head.appendChild(chips);
    root.appendChild(head);

    // --- Mesa ---
    var table = el('div', 'ol-table');
    var pile = el('div', 'ol-pile');
    pile.appendChild(cardImg(null, 'ol-card--deck'));
    pile.appendChild(el('span', 'ol-pile__label', pub.deck + ' en el mazo'));
    table.appendChild(pile);
    table.appendChild(cardImg(pub.top, 'ol-card--top'));
    var suit = el('div', 'ol-active-suit');
    suit.appendChild(suitIcon(pub.suit));
    suit.appendChild(el('span', '', SUIT_NAMES[pub.suit]));
    table.appendChild(suit);
    root.appendChild(table);

    root.appendChild(el('div', 'result-box' + (/toma|roba|Toma/.test(pub.log) ? ' result-box--drink' : ''), pub.log));

    // --- Jugadores ---
    var list = el('div', 'ol-players');
    pub.players.forEach(function (p) {
      var chip = el('span', 'ol-player' + (p.name === pub.turn && pub.phase === 'play' ? ' ol-player--turn' : '') + (p.place ? ' ol-player--done' : ''));
      if (p.place) chip.innerHTML = icon('medal');
      chip.appendChild(document.createTextNode((p.place ? p.place + '.º ' : '') + p.name + (p.name === me ? ' (tú)' : '')));
      if (!p.place) chip.appendChild(el('span', 'ol-player__count', String(p.count)));
      if (!p.online) { var w = el('span', 'ol-player__off'); w.innerHTML = icon('alert'); w.title = 'Sin conexión'; chip.appendChild(w); }
      list.appendChild(chip);
    });
    root.appendChild(list);

    // --- Pillar a quien no cantó ---
    if (pub.phase === 'play' && pub.vulnerable && pub.vulnerable !== me) {
      root.appendChild(stable(kept, 'catch:' + pub.vulnerable, function () {
        return btn('¡Te pillé, ' + pub.vulnerable + '!', 'btn-danger btn-large ol-catch', function () { send('catch'); });
      }));
    }

    // --- Fin de la ronda ---
    if (pub.phase === 'over') {
      if (opts.isHost) root.appendChild(btn('Otra ronda', 'btn-primary btn-large', function () { send('restart'); }, 'cw'));
      else root.appendChild(el('p', 'hint', 'El anfitrión puede empezar otra ronda.'));
    }

    // --- Saltar a alguien desconectado (solo anfitrión) ---
    if (opts.isHost && pub.phase === 'play' && pub.turn !== me) {
      var cur = pub.players.filter(function (p) { return p.name === pub.turn; })[0];
      if (cur && !cur.online) root.appendChild(btn('Saltar turno de ' + cur.name, 'btn-secondary', function () { send('skip'); }));
    }

    // --- Mi mano ---
    if (!inGame) {
      root.appendChild(el('p', 'hint', 'No estás en esta ronda. Mira la mesa.'));
      return;
    }
    var mine = pub.players.filter(function (p) { return p.name === me; })[0];
    var handKey = 'hand:' + JSON.stringify([hand, myTurn, pub.phase, pub.pending, pub.hasDrawn, pub.top, pub.suit,
      st.pick8, st.suit, st.drinker, st.showHand, mine && mine.called, pub.players.map(function (p) { return p.name; })]);
    root.appendChild(stable(kept, handKey, function () {
      var handBox = el('section', 'ol-hand-box');
      var handHead = el('div', 'ol-hand-head');
      handHead.appendChild(el('p', 'ol-hand-title', 'Tu mano: ' + hand.length + (hand.length === 1 ? ' carta' : ' cartas')));
      if (opts.hideHand) {
        handHead.appendChild(btn(st.showHand ? 'Ocultar' : 'Ver mi mano', 'btn-secondary ol-small', function () {
          st.showHand = !st.showHand; render(root, pub, me, hand, send, opts);
        }, st.showHand ? 'eye-off' : 'eye'));
      }
      handBox.appendChild(handHead);

      if (st.showHand) {
        var fan = el('div', 'ol-hand');
        hand.forEach(function (id) {
          var playable = myTurn && canPlay(id, pub);
          var c = cardImg(id, (playable ? 'is-playable' : myTurn ? 'is-dim' : '') + (st.pick8 === id ? ' is-picked' : ''));
          if (playable) {
            c.setAttribute('role', 'button');
            c.addEventListener('click', function () {
              if (rankOf(id) === '8') {
                st.pick8 = st.pick8 === id ? null : id; st.suit = null; st.drinker = null;
                render(root, pub, me, hand, send, opts);
              } else {
                st.pick8 = null;
                send('play', { card: id });
              }
            });
          }
          fan.appendChild(c);
        });
        handBox.appendChild(fan);

        // Panel del 8: elegir palo y quién toma
        if (st.pick8 && myTurn) {
          var panel = el('div', 'ol-pick8');
          panel.appendChild(el('p', 'mp-live__label', 'Elige el palo:'));
          var suits = el('div', 'choose-drinker');
          SUITS.forEach(function (s) {
            var b = el('button', 'chip ol-suit-chip' + (st.suit === s ? ' chip--selected' : ''));
            b.type = 'button';
            b.appendChild(suitIcon(s));
            b.appendChild(document.createTextNode(SUIT_NAMES[s]));
            b.addEventListener('click', function () { st.suit = s; render(root, pub, me, hand, send, opts); });
            suits.appendChild(b);
          });
          panel.appendChild(suits);
          panel.appendChild(el('p', 'mp-live__label', '¿Quién toma 1 sorbo?'));
          var who = el('div', 'choose-drinker');
          pub.players.forEach(function (p) {
            var b = el('button', 'chip' + (st.drinker === p.name ? ' chip--selected' : ''), p.name);
            b.type = 'button';
            b.addEventListener('click', function () { st.drinker = p.name; render(root, pub, me, hand, send, opts); });
            who.appendChild(b);
          });
          panel.appendChild(who);
          var ok = btn('Jugar el 8', 'btn-primary', function () {
            send('play', { card: st.pick8, suit: st.suit, drinker: st.drinker });
            st.pick8 = null; st.suit = null; st.drinker = null;
          });
          ok.disabled = !(st.suit && st.drinker);
          panel.appendChild(ok);
          handBox.appendChild(panel);
        }
      }

      // Acciones del turno
      var actions = el('div', 'ol-actions');
      if (myTurn) {
        if (pub.pending > 0) {
          actions.appendChild(btn('Robar ' + pub.pending, 'btn-secondary', function () { send('take-cards'); }, 'draw'));
          actions.appendChild(btn('Tomar ' + pub.pending + ' sorbos', 'btn-primary', function () { send('drink'); }, 'glass'));
        } else if (!pub.hasDrawn) {
          actions.appendChild(btn('Robar 1 y tomar 1 sorbo', 'btn-secondary', function () { send('draw'); }, 'draw'));
        } else {
          actions.appendChild(btn('Pasar', 'btn-secondary', function () { send('pass'); }));
        }
      }
      if (pub.phase === 'play' && hand.length && hand.length <= 2 && mine && !mine.called) {
        actions.appendChild(btn('¡Ocho!', 'btn-danger ol-ocho', function () { send('ocho'); }));
      }
      if (actions.childNodes.length) handBox.appendChild(actions);
      return handBox;
    }));
  }

  /* ==========================================================================
     ANFITRIÓN: pantalla y arranque
     ========================================================================== */
  function renderHost() {
    var root = document.getElementById('ocho-root');
    if (!root || !game) return;
    var me = mp().myName();
    render(root, publicState(), me, handOf(me), function (a, v) { handle(me, a, v); },
      { isHost: true, hideHand: true });
  }

  function showNotice(text, action) {
    var root = document.getElementById('ocho-root');
    root.innerHTML = '';
    var box = el('div', 'mp-box');
    box.appendChild(el('p', 'mp-box__title', 'Ocho Locos se juega cada uno desde su celular'));
    box.appendChild(el('p', 'mp-box__text', text));
    if (action) box.appendChild(btn(action.label, 'btn-primary', action.run));
    root.appendChild(box);
  }

  function open() {
    T().showScreen('screen-ocho');
    var m = mp();
    if (!m || !m.isHost()) {
      game = null;
      showNotice('Así cada uno ve sus cartas en secreto. Crea una sala en la pantalla de jugadores y que tus amigos escaneen el QR.',
        { label: 'Crear sala', run: function () { T().showScreen('screen-players'); } });
      return;
    }
    var players = participants();
    if (players.length < 2) {
      game = null;
      showNotice('Se necesitan al menos 2 personas conectadas a la sala. Que escaneen el QR y vuelve a entrar.',
        { label: 'Ver la sala', run: function () { T().showScreen('screen-players'); } });
      return;
    }
    newGame();
    var left = T().state.players.filter(function (n) { return players.indexOf(n) === -1; });
    if (left.length) game.log += ' Sin celular, no juegan: ' + left.join(', ') + '.';
    changed();
  }

  window.OchoLocos = {
    title: 'Ocho Locos',
    privateFor: handOf,
    open: open,
    handle: handle,
    publicState: publicState,
    handOf: handOf,
    render: render,
    isActive: function () { return !!game; },
    refresh: renderHost
  };
  window.TinkiOnline = window.TinkiOnline || {};
  window.TinkiOnline['screen-ocho'] = window.OchoLocos;
})();
