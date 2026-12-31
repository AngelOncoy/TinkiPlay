// ============================================================
// Carta mayor party (versión online) · se juega con sala
//
// - Cada jugador recibe una carta boca abajo: nadie ve la suya.
// - Puede cambiarla a ciegas hasta 2 veces y luego toca "Listo".
// - Cuando todos están listos: cuenta 3, 2, 1 y se revelan.
// - La carta más baja toma (A es la más baja, K la más alta).
// - Si hay empate en la más baja, los empatados juegan un
//   desempate con las mismas reglas hasta que quede uno.
//
// El anfitrión guarda las cartas y no las publica hasta la
// revelación, así nadie puede verlas antes, ni siquiera él.
// ============================================================
(function () {
  'use strict';

  var SUITS = ['corazon', 'oro', 'trebol', 'pica'];
  var SUIT_NAMES = { corazon: 'corazón', oro: 'oro', trebol: 'trébol', pica: 'pica' };
  var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var SWAPS = 2;
  var COUNT_MS = 900;
  var TIE_PAUSE_MS = 2800;

  var game = null;   // estado completo (solo en el anfitrión)
  var timers = [];

  function T() { return window.TinkiPlay; }
  function mp() { return T() && T().mp; }
  function icon(name) { return T() && T().icon ? T().icon(name) : ''; }

  function rankOf(id) { return id.split('-')[0]; }
  function suitOf(id) { return id.split('-')[1]; }
  function value(id) { return RANKS.indexOf(rankOf(id)); }
  // 2, J, Q y 8 sin la cinta de efecto (cards/normal/)
  var PLAIN = ['2', 'J', 'Q', '8'];
  function cardSrc(id) { return '/cards/' + (PLAIN.indexOf(rankOf(id)) !== -1 ? 'normal/' : '') + id + '.svg'; }
  function cardName(id) { return rankOf(id) + ' de ' + SUIT_NAMES[suitOf(id)]; }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function freshDeck() {
    var d = [];
    SUITS.forEach(function (s) { RANKS.forEach(function (r) { d.push(r + '-' + s); }); });
    return shuffle(d);
  }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

  function joinNames(list) {
    return list.length === 1 ? list[0] : list.slice(0, -1).join(', ') + ' y ' + list[list.length - 1];
  }

  /* ==========================================================================
     MOTOR (anfitrión)
     ========================================================================== */
  function participants() {
    var host = mp().myName();
    var online = mp().connected();
    return T().state.players.filter(function (n) { return n === host || online.indexOf(n) !== -1; });
  }

  function newGame() {
    clearTimers();
    var players = participants();
    game = { players: players, round: 0, loser: null, history: [] };
    startRound(players);
  }

  function startRound(inRound) {
    game.round++;
    game.deck = freshDeck();
    game.inRound = inRound.slice();
    game.cards = {};
    game.swaps = {};
    game.ready = {};
    game.discards = {};
    inRound.forEach(function (p) { game.cards[p] = game.deck.pop(); game.swaps[p] = SWAPS; game.discards[p] = []; });
    game.phase = 'pick';
    game.count = 0;
    game.lowest = [];
    game.log = game.round === 1
      ? 'Todos tienen una carta tapada. Puedes cambiarla hasta 2 veces sin verla.'
      : 'Desempate entre ' + joinNames(inRound) + ': carta nueva para cada uno.';
  }

  function allReady() {
    return game.inRound.every(function (p) { return game.ready[p]; });
  }

  function maybeStartCountdown() {
    if (game.phase !== 'pick' || !allReady()) return;
    var beep = function () { T().sound.play('cuenta'); };
    beep();
    game.phase = 'countdown';
    game.count = 3;
    game.log = '¡Todos listos!';
    changed();
    later(function () { game.count = 2; beep(); changed(); }, COUNT_MS);
    later(function () { game.count = 1; beep(); changed(); }, COUNT_MS * 2);
    later(reveal, COUNT_MS * 3);
  }

  function reveal() {
    game.phase = 'reveal';
    T().sound.play('ya');
    if (window.TinkiPlay.turnTick) window.TinkiPlay.turnTick();
    game.count = 0;
    var min = Math.min.apply(null, game.inRound.map(function (p) { return value(game.cards[p]); }));
    game.lowest = game.inRound.filter(function (p) { return value(game.cards[p]) === min; });
    if (game.lowest.length === 1) {
      game.loser = game.lowest[0];
      game.phase = 'over';
      T().sound.play('toma', 0, 350);
      game.log = game.loser + ' tiene la carta más baja (' + cardName(game.cards[game.loser]) + ') y toma.';
    } else {
      game.log = '¡Empate con ' + RANKS[min] + ' entre ' + joinNames(game.lowest) + '! Viene el desempate.';
      var tied = game.lowest.slice();
      later(function () { startRound(tied); changed(); }, TIE_PAUSE_MS);
    }
    changed();
  }

  function handle(name, action) {
    if (!game) return false;
    var isHost = mp() && mp().isBoss(name);

    if (action === 'restart' && isHost) { newGame(); return changed(); }
    if (game.phase !== 'pick') return false;

    if (action === 'skip' && isHost) {
      // Seguir sin quienes se desconectaron y aún no estaban listos
      var online = mp().connected();
      var gone = game.inRound.filter(function (p) {
        return p !== name && online.indexOf(p) === -1 && !game.ready[p];
      });
      if (!gone.length) return false;
      game.inRound = game.inRound.filter(function (p) { return gone.indexOf(p) === -1; });
      game.log = 'Se sigue sin ' + joinNames(gone) + '.';
      if (game.inRound.length < 2) {
        game.phase = 'over';
        game.loser = null;
        game.log = 'No quedan suficientes jugadores conectados.';
      }
      changed();
      maybeStartCountdown();
      return true;
    }

    if (game.inRound.indexOf(name) === -1 || game.ready[name]) return false;

    if (action === 'swap' && game.swaps[name] > 0) {
      game.discards[name].push(game.cards[name]); // se muestra recién al revelar
      game.cards[name] = game.deck.pop();
      game.swaps[name]--;
      game.log = name + ' cambió su carta.';
      return changed();
    }
    if (action === 'ready') {
      game.ready[name] = true;
      game.log = name + ' está listo.';
      changed();
      maybeStartCountdown();
      return true;
    }
    return false;
  }

  // Quien llega antes de revelar recibe su carta; en un desempate espera
  function admit() {
    if (!game || game.phase !== 'pick' || game.round !== 1) return false;
    var fresh = participants().filter(function (p) { return game.players.indexOf(p) === -1; });
    if (!fresh.length) return false;
    game.players = game.players.concat(fresh);
    fresh.forEach(function (p) { game.inRound.push(p); game.cards[p] = game.deck.pop(); game.swaps[p] = SWAPS; game.discards[p] = []; });
    game.log = joinNames(fresh) + (fresh.length > 1 ? ' se sumaron.' : ' se sumó.');
    return changed();
  }

  function changed() {
    renderHost();
    if (mp()) mp().sync();
    return true;
  }

  // Lo que ven todos. Las cartas solo se publican al revelar.
  function publicState() {
    if (!game) return null;
    var online = mp().connected();
    var host = mp().myName();
    var shown = game.phase === 'reveal' || game.phase === 'over';
    return {
      phase: game.phase,
      round: game.round,
      count: game.count,
      log: game.log,
      loser: game.loser,
      lowest: game.lowest,
      host: host,
      players: game.players.map(function (n) {
        var inRound = game.inRound.indexOf(n) !== -1;
        return {
          name: n,
          online: n === host || online.indexOf(n) !== -1,
          inRound: inRound,
          ready: !!game.ready[n],
          swaps: inRound ? game.swaps[n] : 0,
          card: shown && inRound ? game.cards[n] : null,
          discards: shown && inRound ? game.discards[n].slice() : []
        };
      })
    };
  }

  /* ==========================================================================
     VISTA (compartida)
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
    b.innerHTML = iconName ? icon(iconName) : '';
    b.appendChild(document.createTextNode(label));
    b.addEventListener('click', onClick);
    return b;
  }
  function cardImg(id, cls) {
    var img = el('img', 'cp-card ' + (cls || ''));
    img.src = id ? cardSrc(id) : '/cards/dorso.svg';
    img.alt = id ? cardName(id) : 'Carta tapada';
    img.draggable = false;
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

  function render(root, pub, me, priv, send, opts) {
    opts = opts || {};
    var kept = collectKept(root);
    root.innerHTML = '';
    if (!pub) {
      root.appendChild(el('p', 'status-text', 'Esperando a que empiece la ronda…'));
      return;
    }
    var mine = pub.players.filter(function (p) { return p.name === me; })[0];
    var playing = mine && mine.inRound;
    var inRound = pub.players.filter(function (p) { return p.inRound; });
    var readyCount = inRound.filter(function (p) { return p.ready; }).length;

    // Cabecera
    var head = el('div', 'ol-head');
    head.appendChild(el('p', 'ol-turn', pub.round > 1 ? 'Desempate' : 'Carta mayor party'));
    if (pub.phase === 'pick') head.appendChild(el('span', 'ol-chip', readyCount + ' de ' + inRound.length + ' listos'));
    root.appendChild(head);

    // Cuenta regresiva
    if (pub.phase === 'countdown') {
      var cd = el('div', 'cp-count');
      var num = el('span', 'cp-count__num', String(pub.count));
      num.setAttribute('aria-live', 'assertive');
      cd.appendChild(num);
      root.appendChild(cd);
    }

    root.appendChild(el('div', 'result-box' + (pub.phase === 'over' && pub.loser ? ' result-box--drink' : ''), pub.log));

    // Mis acciones (arriba de la mesa para no tener que bajar con muchos jugadores)
    if (pub.phase === 'pick' && playing) {
      root.appendChild(stable(kept, 'mine:' + [pub.round, mine.ready, mine.swaps].join('|'), function () {
      var box = el('section', 'ol-hand-box cp-mine');
      box.appendChild(el('p', 'ol-hand-title', mine.ready ? 'Ya estás listo. Esperando a los demás.' : 'Tu carta está tapada. ¿Te la quedas o la cambias?'));
      if (!mine.ready) {
        var acts = el('div', 'ol-actions');
        var swap = btn(mine.swaps > 0 ? 'Cambiar carta (' + mine.swaps + ')' : 'Sin cambios', 'btn-secondary', function () { send('swap'); }, 'cw');
        swap.disabled = mine.swaps <= 0;
        acts.appendChild(swap);
        acts.appendChild(btn('Listo', 'btn-primary', function () { send('ready'); }, 'check'));
        box.appendChild(acts);
      }
      return box;
      }));
    } else if (pub.phase === 'pick' && mine && !playing) {
      root.appendChild(el('p', 'hint', 'No estás en este desempate. Mira la mesa.'));
    }

    // Mesa: una carta por jugador
    var table = el('div', 'cp-table' + (pub.players.length > 6 ? ' cp-table--many' : ''));
    pub.players.forEach(function (p) {
      var isLow = pub.lowest.indexOf(p.name) !== -1 && (pub.phase === 'reveal' || pub.phase === 'over');
      var seat = el('div', 'cp-seat' + (p.inRound ? '' : ' is-out') + (isLow ? ' is-low' : '') + (p.ready && pub.phase === 'pick' ? ' is-ready' : ''));
      seat.appendChild(cardImg(p.card, pub.phase === 'countdown' && p.inRound ? 'is-shaking' : ''));
      var name = el('span', 'cp-seat__name', p.name + (p.name === me ? ' (tú)' : ''));
      seat.appendChild(name);
      var state = el('span', 'cp-seat__state');
      if (!p.inRound) state.textContent = 'Fuera';
      else if (isLow && pub.phase === 'over') { state.innerHTML = icon('glass'); state.appendChild(document.createTextNode('Toma')); }
      else if (isLow) state.textContent = 'Empate';
      else if (pub.phase === 'pick') {
        if (p.ready) { state.innerHTML = icon('check'); state.appendChild(document.createTextNode('Listo')); }
        else state.textContent = p.swaps === 1 ? 'Le queda 1 cambio' : 'Le quedan ' + p.swaps + ' cambios';
      }
      if (!p.online) { var off = el('span', 'ol-player__off'); off.innerHTML = icon('alert'); off.title = 'Sin conexión'; state.appendChild(off); }
      seat.appendChild(state);
      // Al revelar: las cartas que soltó al cambiar
      if (p.discards && p.discards.length) {
        var gone = el('div', 'cp-gone');
        gone.appendChild(el('span', 'cp-gone__label', 'Soltó'));
        p.discards.forEach(function (d) { gone.appendChild(cardImg(d, 'cp-card--mini')); });
        seat.appendChild(gone);
      }
      table.appendChild(seat);
    });
    root.appendChild(table);

    // Controles del anfitrión
    if (opts.isHost) {
      if (pub.phase === 'pick') {
        var gone = inRound.filter(function (p) { return !p.online && !p.ready; });
        if (gone.length) root.appendChild(btn('Seguir sin ' + joinNames(gone.map(function (p) { return p.name; })), 'btn-secondary', function () { send('skip'); }));
      }
      if (pub.phase === 'over') root.appendChild(btn('Otra ronda', 'btn-primary btn-large', function () { send('restart'); }, 'cw'));
    } else if (pub.phase === 'over') {
      root.appendChild(el('p', 'hint', 'El anfitrión puede empezar otra ronda.'));
    }
  }

  /* ==========================================================================
     ANFITRIÓN: pantalla y arranque
     ========================================================================== */
  function renderHost() {
    var root = document.getElementById('cp-root');
    if (!root || !game) return;
    mp().play('screen-cmp', root, function (me, pub, send) { render(root, pub, me, null, send, { isHost: true }); });
  }

  function showNotice(text, label) {
    var root = document.getElementById('cp-root');
    root.innerHTML = '';
    var box = el('div', 'mp-box');
    box.appendChild(el('p', 'mp-box__title', 'Carta mayor party se juega cada uno desde su celular'));
    box.appendChild(el('p', 'mp-box__text', text));
    box.appendChild(btn(label, 'btn-primary', function () { T().showScreen('screen-players'); }));
    root.appendChild(box);
  }

  function open() {
    T().showScreen('screen-cmp');
    var m = mp();
    if (!m || !m.isHost()) {
      clearTimers(); game = null;
      showNotice('Así nadie ve las cartas de los demás. Crea una sala en la pantalla de jugadores y que tus amigos escaneen el QR.', 'Crear sala');
      return;
    }
    if (participants().length < 2) {
      clearTimers(); game = null;
      showNotice('Se necesitan al menos 2 personas en la sala. Que escaneen el QR, o agrega a alguien sin celular para que juegue en el tuyo.', 'Ver la sala');
      return;
    }
    newGame();
    changed();
  }

  window.CartaParty = {
    title: 'Carta mayor party',
    open: open,
    handle: handle,
    publicState: publicState,
    privateFor: function () { return null; },
    render: render,
    refresh: renderHost,
    admit: admit,
    needs: function (pub) {
      return pub.phase === 'pick' ? pub.players.filter(function (p) { return p.inRound && !p.ready; }).map(function (p) { return p.name; }) : [];
    },
    isActive: function () { return !!game; }
  };
  window.TinkiOnline = window.TinkiOnline || {};
  window.TinkiOnline['screen-cmp'] = window.CartaParty;
})();
