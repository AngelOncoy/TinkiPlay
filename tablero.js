// ============================================================
// Tinki Party · el modo tablero de TinkiPlay (fase 1)
//
// Un tablero tipo Mario Party: cada uno tira el dado, avanza
// por la Ruta Tinki y la casilla donde cae decide qué pasa.
// Se juntan soles para comprar el vaso (20 soles); gana quien
// tenga más vasos al terminar la última ronda.
//
// - Con sala: el anfitrión guarda el estado y cada uno tira
//   desde su celular. Si alguien se desconecta, el anfitrión
//   puede jugar su turno.
// - Sin sala: un solo celular que se pasa de mano en mano.
//
// Las posiciones de las casillas vienen de tablero-data.js.
// ============================================================
(function () {
  'use strict';

  var BOARD = window.TINKI_BOARD;
  var TOKENS = [
    { id: 'huaco-erotico', name: 'Huaco erótico', color: '#f4b93f' },
    { id: 'cabeza-clava', name: 'Cabeza clava', color: '#38d996' },
    { id: 'mototaxi', name: 'Mototaxi', color: '#ff4d6d' },
    { id: 'combi', name: 'Combi', color: '#5b8cff' },
    { id: 'llama', name: 'Llama', color: '#b18cff' },
    { id: 'carretilla', name: 'Carretilla', color: '#ff9f43' },
    { id: 'rata-con-terno', name: 'Rata con terno', color: '#ff7ac6' },
    { id: 'cuy-con-chullo', name: 'Cuy con chullo', color: '#f6f0e4' }
  ];
  var MAX_PLAYERS = 8;
  var START_SOLES = 10;
  var VASO_PRICE = 20;
  var SHORTCUT_PRICE = 5;
  var STEP_MS = 280;
  var ROLL_MS = 750;
  var ROUND_BONUS = 5; // hasta que lleguen los minijuegos de fin de ronda

  var TYPE_NAMES = {
    salida: 'la salida', azul: 'una casilla azul', roja: 'una casilla roja', evento: 'un evento',
    mision: 'una misión', duelo: 'un duelo', tienda: 'la bodega', rata: 'la casilla de la rata', ruleta: 'la ruleta loca'
  };

  var game = null;      // estado completo (en el celular que manda)
  var timers = [];

  function T() { return window.TinkiPlay; }
  function mp() { return T() && T().mp; }
  function icon(name) { return T() && T().icon ? T().icon(name) : ''; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function rand(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rand(a.length)]; }
  function joinNames(list) {
    return list.length === 1 ? list[0] : list.slice(0, -1).join(', ') + ' y ' + list[list.length - 1];
  }
  function soles(n) { return n === 1 ? '1 sol' : n + ' soles'; }
  function sorbos(n) { return n === 1 ? '1 sorbo' : n + ' sorbos'; }

  /* ==========================================================================
     TABLERO: nodos y movimiento
     'L5' = casilla 5 del circuito; 'S0-1' = atajo 0, casilla 1.
     ========================================================================== */
  function nodeType(node) {
    if (node.charAt(0) === 'L') return BOARD.loop[+node.slice(1)].t;
    var p = node.slice(1).split('-');
    return BOARD.shortcuts[+p[0]].cells[+p[1]].t;
  }
  function nodePos(node) {
    if (node.charAt(0) === 'L') return BOARD.loop[+node.slice(1)];
    var p = node.slice(1).split('-');
    return BOARD.shortcuts[+p[0]].cells[+p[1]];
  }
  function nextNode(node) {
    if (node.charAt(0) === 'L') return 'L' + ((+node.slice(1) + 1) % BOARD.loop.length);
    var p = node.slice(1).split('-');
    var s = BOARD.shortcuts[+p[0]];
    return +p[1] < s.cells.length - 1 ? 'S' + p[0] + '-' + (+p[1] + 1) : 'L' + s.to;
  }
  function shortcutAt(node) {
    if (node.charAt(0) !== 'L') return -1;
    var i = +node.slice(1);
    for (var k = 0; k < BOARD.shortcuts.length; k++) if (BOARD.shortcuts[k].from === i) return k;
    return -1;
  }
  // Retroceder por el circuito (si está en un atajo, vuelve a su entrada)
  function backNode(node, n) {
    var i;
    if (node.charAt(0) === 'S') i = BOARD.shortcuts[+node.slice(1).split('-')[0]].from;
    else i = +node.slice(1);
    var L = BOARD.loop.length;
    return 'L' + (((i - n) % L) + L) % L;
  }

  /* ==========================================================================
     MOTOR
     ========================================================================== */
  function current() { return game.players[game.turn]; }
  function byName(n) { return game.players.filter(function (p) { return p.name === n; })[0]; }

  // Ranking: más vasos y, si empatan, más soles
  function ranking() {
    return game.players.slice().sort(function (a, b) { return b.vasos - a.vasos || b.soles - a.soles; });
  }
  function first() { return ranking()[0]; }
  function last() { var r = ranking(); return r[r.length - 1]; }

  function drink(p, n) {
    if (game.effects.leySeca) return 0;
    p.sorbos += n;
    return n;
  }
  function redMultiplier() { return (game.effects.horaLoca ? 2 : 1) * (game.final ? 2 : 1); }

  function newLobby(names) {
    clearTimers();
    game = {
      phase: 'lobby',
      rounds: 12,
      players: names.map(function (n, i) { return { name: n, token: i % TOKENS.length }; }),
      log: 'Elige tu ficha y el anfitrión empieza la partida.'
    };
  }

  function start() {
    game.players.forEach(function (p) {
      p.node = 'L0'; p.soles = START_SOLES; p.vasos = 0; p.sorbos = 0;
      p.rojas = 0; p.azules = 0; p.double = false;
    });
    game.round = 1;
    game.turn = 0;
    game.vaso = BOARD.vasoStart;
    game.effects = { horaLoca: false, leySeca: false, paro: false, paroNext: false };
    game.final = false;
    game.finalAt = game.rounds - 4; // las últimas 5 rondas
    game.die = null;
    game.steps = 0;
    game.event = null;
    game.bonuses = [];
    game.log = '¡Empieza la Ruta Tinki! Todos salen con ' + soles(START_SOLES) + '. El vaso cuesta ' + soles(VASO_PRICE) + '.';
    beginTurn();
  }

  function beginTurn() {
    game.phase = 'roll';
    game.die = null;
    game.event = null;
    game.asked = null;
  }

  function roll() {
    var p = current();
    var max = game.effects.paro ? 3 : 6;
    var two = p.double;
    p.double = false;
    game.phase = 'rolling';
    var spins = 0;
    function spin() {
      game.die = [1 + rand(max)].concat(two ? [1 + rand(max)] : []);
      spins++;
      changed();
      if (spins < Math.round(ROLL_MS / 90)) later(spin, 90);
      else {
        game.steps = game.die.reduce(function (a, b) { return a + b; }, 0);
        game.phase = 'moving';
        game.log = p.name + ' sacó ' + game.die.join(' + ') + (two ? ' = ' + game.steps : '') + '.';
        changed();
        later(step, STEP_MS + 120);
      }
    }
    spin();
  }

  function step() {
    var p = current();
    if (game.steps <= 0) { land(); return; }
    // Entrada de un atajo: se pregunta antes de seguir
    var sc = shortcutAt(p.node);
    if (sc !== -1 && game.asked !== p.node && p.soles >= SHORTCUT_PRICE) {
      game.phase = 'choose';
      game.choice = sc;
      game.log = p.name + ', ¿tomas el atajo por ' + soles(SHORTCUT_PRICE) + '?' + (game.steps === 1 ? ' Te queda 1 paso.' : ' Te quedan ' + game.steps + ' pasos.');
      changed();
      return;
    }
    p.node = game.pendingNext || nextNode(p.node);
    game.pendingNext = null;
    game.asked = null;
    game.steps--;
    // Pasar por el vaso: se puede comprar aunque no caigas en él
    if (p.node === 'L' + game.vaso && p.soles >= VASO_PRICE) {
      game.phase = 'buy';
      game.log = '¡' + p.name + ' llegó al vaso! ¿Lo compras por ' + soles(VASO_PRICE) + '? Tienes ' + soles(p.soles) + '.';
      changed();
      return;
    }
    if (p.node === 'L' + game.vaso && p.soles < VASO_PRICE && game.steps > 0) {
      game.log = p.name + ' pasa por el vaso, pero no le alcanza (' + soles(p.soles) + ').';
    }
    changed();
    later(step, STEP_MS);
  }

  function chooseShortcut(take) {
    var p = current();
    var sc = BOARD.shortcuts[game.choice];
    game.asked = p.node;
    if (take) {
      p.soles -= SHORTCUT_PRICE;
      game.pendingNext = 'S' + game.choice + '-0';
      game.log = p.name + ' paga ' + soles(SHORTCUT_PRICE) + ' y toma el atajo.';
    } else {
      game.log = p.name + ' sigue por el camino largo.';
    }
    game.phase = 'moving';
    changed();
    later(step, STEP_MS);
    return sc;
  }

  function buyVaso(yes) {
    var p = current();
    if (yes) {
      p.soles -= VASO_PRICE;
      p.vasos++;
      moveVaso();
      game.log = '¡' + p.name + ' compró el vaso! Ya tiene ' + p.vasos + (p.vasos === 1 ? ' vaso' : ' vasos') + '. El vaso se mudó a otra casilla.';
    } else {
      game.log = p.name + ' no compró el vaso.';
    }
    game.phase = 'moving';
    changed();
    later(step, game.steps > 0 ? STEP_MS + 400 : 600);
  }

  // El vaso se va a otra casilla azul lejos de donde estaba
  function moveVaso() {
    var L = BOARD.loop.length;
    var options = [];
    BOARD.loop.forEach(function (c, i) {
      var d = Math.min(Math.abs(i - game.vaso), L - Math.abs(i - game.vaso));
      if (c.t === 'azul' && d >= 8) options.push(i);
    });
    game.vaso = pick(options.length ? options : [BOARD.vasoStart]);
  }

  /* --------------------------------------------------------------- casillas */
  function land() {
    var p = current();
    var t = nodeType(p.node);
    var msg;
    if (t === 'azul' || t === 'salida') {
      p.soles += 3; p.azules++;
      msg = p.name + ' cae en ' + TYPE_NAMES[t] + ' y gana 3 soles.';
    } else if (t === 'roja') {
      var lost = Math.min(3, p.soles);
      p.soles -= lost; p.rojas++;
      var n = drink(p, 1 * redMultiplier());
      msg = p.name + ' cae en una casilla roja: pierde ' + soles(lost) + (n ? ' y toma ' + sorbos(n) + '.' : '. Hay Ley Seca: nadie toma.');
    } else if (t === 'evento') {
      return eventCard(p);
    } else if (t === 'rata') {
      return rata(p);
    } else if (t === 'ruleta') {
      return ruleta(p);
    } else {
      // Misión, duelo y bodega llegan en la próxima versión
      p.soles += 3;
      msg = p.name + ' cae en ' + TYPE_NAMES[t] + '. Esa casilla llega en la próxima versión: por ahora gana 3 soles.';
    }
    endLanding(msg);
  }

  function endLanding(msg, drinkHit) {
    game.phase = 'landed';
    game.log = msg;
    game.drinkHit = !!drinkHit || /toma|toman/.test(msg);
    changed();
  }

  var EVENTS = [
    { id: 'temblor', name: 'Temblor', run: function () {
      game.players.forEach(function (q) { q.node = backNode(q.node, 3); });
      return 'Todos retroceden 3 casillas.';
    } },
    { id: 'horaLoca', name: 'Hora loca', run: function () {
      game.effects.horaLoca = true;
      return 'Las casillas rojas valen doble hasta el final de la ronda.';
    } },
    { id: 'leySeca', name: 'Ley Seca', run: function () {
      game.effects.leySeca = true;
      return 'Nadie toma hasta el final de la ronda; las rojas solo quitan soles.';
    } },
    { id: 'huaico', name: 'Huaico', run: function () {
      moveVaso();
      return 'El huaico se llevó el vaso a otra casilla.';
    } },
    { id: 'corrupto', name: 'Presidente corrupto', run: function () {
      var a = last(), b = first();
      if (a === b) return 'No hay a quién robarle. Nadie lo investiga.';
      var n = Math.min(10, b.soles);
      b.soles -= n; a.soles += n;
      return a.name + ' (último) le roba ' + soles(n) + ' a ' + b.name + ' (primero), y nadie lo investiga.';
    } },
    { id: 'nuevaLey', name: 'Nueva Ley', run: function () {
      var reglas = typeof REGLAS_GLOBALES !== 'undefined' ? REGLAS_GLOBALES : ['Solo se puede tomar con la mano izquierda.'];
      return 'Nueva regla para todos hasta la siguiente: ' + pick(reglas);
    } },
    { id: 'paro', name: 'Paro de transportistas', run: function () {
      game.effects.paroNext = true;
      return 'En la siguiente ronda todos avanzan solo de 1 a 3 casillas.';
    } },
    { id: 'grati', name: 'Gratificación', run: function () {
      game.players.forEach(function (q) { q.soles += 10; });
      return 'Todos reciben 10 soles.';
    } },
    { id: 'pollada', name: 'Pollada', run: function () {
      var pot = 0;
      game.players.forEach(function (q) { var n = Math.min(3, q.soles); q.soles -= n; pot += n; });
      var w = last(); w.soles += pot;
      return 'Todos ponen 3 soles y ' + w.name + ' (último lugar) se lleva el pozo de ' + soles(pot) + '.';
    } },
    { id: 'vacancia', name: 'Vacancia', run: function () {
      var f = first();
      f.node = backNode(f.node, 5);
      return f.name + ' (primero) retrocede 5 casillas.';
    } }
  ];

  function eventCard(p) {
    var pool = EVENTS.filter(function (e) { return !(game.final && e.id === 'leySeca'); });
    var e = pick(pool);
    game.event = e.name;
    endLanding(p.name + ' voltea un evento. ' + e.name + ': ' + e.run());
  }

  function spinThen(label, fn) {
    game.phase = 'spinning';
    game.event = label;
    game.log = label + ' está girando…';
    changed();
    later(fn, 1400);
  }

  function rata(p) {
    spinThen('La ruleta de la rata', function () {
      var r = rand(10);
      var msg;
      if (r < 5) {
        var n = Math.min(10, p.soles);
        p.soles -= n;
        msg = 'La rata con terno le expropia ' + soles(n) + ' a ' + p.name + '.';
        if (n < 10) msg += ' No le alcanzó: toma ' + sorbos(drink(p, 2) ) + '.';
      } else if (r < 8) {
        var debts = [];
        game.players.forEach(function (q) {
          if (q.soles >= 3) q.soles -= 3;
          else { q.soles = 0; drink(q, 2); debts.push(q.name); }
        });
        msg = 'La rata cobra un impuesto de 3 soles a todos.' + (debts.length ? ' ' + joinNames(debts) + ' no ' + (debts.length > 1 ? 'pudieron' : 'pudo') + ' pagar y toma' + (debts.length > 1 ? 'n' : '') + ' 2 sorbos.' : '');
      } else if (p.vasos > 0) {
        p.vasos--;
        msg = '¡Mala suerte! La rata se lleva un vaso de ' + p.name + ' a la bodega.';
      } else {
        msg = 'La rata quería un vaso de ' + p.name + ', pero no tiene. Toma ' + sorbos(drink(p, 2)) + '.';
      }
      if (game.effects.leySeca) msg += ' (Ley Seca: nadie toma.)';
      endLanding(msg);
    });
  }

  function ruleta(p) {
    spinThen('La ruleta loca', function () {
      var idx = game.players.map(function (q, i) { return i; });
      var a = game.players[idx.splice(rand(idx.length), 1)[0]];
      var b = game.players[idx.splice(rand(idx.length), 1)[0]];
      var r = rand(3), msg;
      if (r === 0) {
        var n = Math.min(10, a.soles);
        a.soles -= n; b.soles += n;
        msg = 'La ruleta elige a ' + a.name + ' y ' + b.name + ': ' + a.name + ' le pasa ' + soles(n) + ' a ' + b.name + '.';
      } else if (r === 1) {
        var t = a.soles; a.soles = b.soles; b.soles = t;
        msg = 'La ruleta elige a ' + a.name + ' y ' + b.name + ': intercambian todos sus soles.';
      } else if (a.vasos > 0) {
        a.vasos--; b.vasos++;
        msg = 'La ruleta elige a ' + a.name + ' y ' + b.name + ': ' + a.name + ' le pasa un vaso a ' + b.name + '.';
      } else {
        var half = Math.floor(a.soles / 2);
        a.soles -= half; b.soles += half;
        msg = 'La ruleta elige a ' + a.name + ' y ' + b.name + ': ' + a.name + ' no tiene vasos, así que le pasa la mitad de sus soles (' + soles(half) + ').';
      }
      var top = ranking().slice(0, 2).map(function (q) { return q.name; });
      if (!game.effects.leySeca) {
        if (top.indexOf(a.name) !== -1 && top.indexOf(b.name) !== -1) {
          game.players.forEach(function (q) { drink(q, 1); });
          msg += ' ¡Salieron los dos primeros lugares: toman todos!';
        } else {
          drink(a, 1); drink(b, 1);
          msg += ' ' + a.name + ' y ' + b.name + ' toman 1 sorbo.';
        }
      }
      endLanding(msg);
    });
  }

  /* ------------------------------------------------------------ fin de turno */
  function endTurn() {
    if (T() && T().turnTick) T().turnTick();
    game.turn++;
    if (game.turn < game.players.length) { beginTurn(); game.log = 'Turno de ' + current().name + '.'; return changed(); }
    // Fin de la ronda
    game.turn = 0;
    game.round++;
    game.effects.horaLoca = false;
    game.effects.leySeca = false;
    game.effects.paro = game.effects.paroNext;
    game.effects.paroNext = false;
    if (game.round > game.rounds) return finish();
    game.players.forEach(function (q) { q.soles += ROUND_BONUS; });
    var msg = 'Fin de ronda: todos ganan ' + soles(ROUND_BONUS) + '. Ronda ' + game.round + ' de ' + game.rounds + '.';
    if (game.round === game.finalAt && !game.final) {
      game.final = true;
      var l = last();
      l.soles += 10;
      l.double = true;
      game.phase = 'final';
      game.log = 'Todos ganan ' + soles(ROUND_BONUS) + '. ¡Últimas 5 rondas! ' + l.name + ' va último: recibe 10 soles y tira dos dados en su próximo turno. Desde ahora las rojas valen doble.';
      return changed();
    }
    if (game.effects.paro) msg += ' Paro de transportistas: todos tiran del 1 al 3.';
    beginTurn();
    game.log = msg + ' Empieza ' + current().name + '.';
    changed();
  }

  function finish() {
    game.phase = 'over';
    var bonuses = [
      { title: 'El que más tomó', key: 'sorbos' },
      { title: 'El rey de las rojas', key: 'rojas' },
      { title: 'El más ahorrador', key: 'azules' }
    ];
    game.bonuses = bonuses.map(function (b) {
      var max = Math.max.apply(null, game.players.map(function (p) { return p[b.key]; }));
      if (max <= 0) return { title: b.title, names: [] };
      var who = game.players.filter(function (p) { return p[b.key] === max; });
      who.forEach(function (p) { p.vasos++; });
      return { title: b.title, names: who.map(function (p) { return p.name; }) };
    });
    var r = ranking();
    game.winner = r[0].name;
    game.loser = r[r.length - 1].name;
    game.log = '¡' + game.winner + ' gana la Ruta Tinki con ' + r[0].vasos + (r[0].vasos === 1 ? ' vaso' : ' vasos') + '! ' +
      game.loser + ' quedó último: elige entre un fondo o el reto que decida ' + game.winner + '.';
    changed();
  }

  /* ---------------------------------------------------------------- acciones */
  function isOffline() { var m = mp(); return !m || !m.isHost(); }
  function onlineNames() {
    var m = mp();
    if (!m || !m.isHost()) return [];
    return [m.myName()].concat(m.connected());
  }

  // ¿Puede `name` actuar en el turno de `p`?
  function canActFor(name, p) {
    if (isOffline()) return true;
    if (name === p.name) return true;
    var host = mp().myName();
    return name === host && onlineNames().indexOf(p.name) === -1;
  }

  function handle(name, action, value) {
    if (!game) return false;
    var host = isOffline() || (mp() && mp().myName() === name);

    if (game.phase === 'lobby') {
      if (action === 'token') {
        var who = byName(String(value && value.player || name));
        if (!who || !(host || who.name === name)) return false;
        var used = game.players.map(function (q) { return q.token; });
        var next = who.token;
        for (var k = 1; k <= TOKENS.length; k++) {
          var cand = (who.token + k) % TOKENS.length;
          if (used.indexOf(cand) === -1) { next = cand; break; }
        }
        who.token = next;
        return changed();
      }
      if (action === 'rounds' && host) { game.rounds = +value === 6 ? 6 : 12; return changed(); }
      if (action === 'start' && host) { start(); return changed(); }
      return false;
    }

    if (action === 'restart' && host) { newLobby(game.players.map(function (p) { return p.name; })); return changed(); }
    if (game.phase === 'over') return false;
    var p = current();
    if (!canActFor(name, p)) return false;

    if (action === 'roll' && game.phase === 'roll') { roll(); return true; }
    if (action === 'shortcut' && game.phase === 'choose') { chooseShortcut(!!value); return true; }
    if (action === 'buy' && game.phase === 'buy') { buyVaso(!!value); return true; }
    if (action === 'next' && game.phase === 'landed') { endTurn(); return true; }
    if (action === 'continue' && game.phase === 'final') {
      beginTurn();
      game.log = 'Ronda ' + game.round + ' de ' + game.rounds + '. Empieza ' + current().name + '.';
      return changed();
    }
    return false;
  }

  function changed() {
    renderHost();
    var m = mp();
    if (m && m.isHost()) m.sync();
    return true;
  }

  function publicState() {
    if (!game) return null;
    var online = onlineNames();
    var pub = {
      phase: game.phase,
      rounds: game.rounds,
      round: game.round || 0,
      turn: game.turn || 0,
      vaso: game.vaso,
      die: game.die,
      log: game.log,
      event: game.event,
      drinkHit: !!game.drinkHit,
      final: !!game.final,
      effects: game.effects || {},
      offline: isOffline(),
      host: mp() && mp().myName ? mp().myName() : null,
      bonuses: game.bonuses || [],
      winner: game.winner || null,
      players: game.players.map(function (p) {
        return {
          name: p.name, token: p.token, node: p.node || 'L0',
          soles: p.soles || 0, vasos: p.vasos || 0, sorbos: p.sorbos || 0,
          double: !!p.double,
          online: isOffline() || online.indexOf(p.name) !== -1
        };
      })
    };
    pub.current = game.players[game.turn || 0] ? game.players[game.turn || 0].name : null;
    return pub;
  }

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
    b.innerHTML = iconName ? icon(iconName) : '';
    b.appendChild(document.createTextNode(label));
    b.addEventListener('click', onClick);
    return b;
  }
  function tokenImg(t, cls) {
    var img = el('img', 'tp-token-img ' + (cls || ''));
    img.src = '/tablero/fichas/' + TOKENS[t].id + '.svg';
    img.alt = TOKENS[t].name;
    img.draggable = false;
    return img;
  }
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

  function dieFace(v) {
    var d = el('span', 'tp-die');
    d.setAttribute('aria-label', 'Dado: ' + v);
    var spots = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[v] || [];
    for (var i = 1; i <= 9; i++) d.appendChild(el('i', spots.indexOf(i) !== -1 ? 'on' : ''));
    return d;
  }

  function renderBoard(pub) {
    var board = el('div', 'tp-board');
    var bg = el('img', 'tp-board__bg');
    bg.src = '/tablero/ruta-tinki.svg';
    bg.alt = 'Tablero Ruta Tinki';
    bg.draggable = false;
    board.appendChild(bg);
    if (pub.vaso !== undefined && pub.phase !== 'lobby') {
      var vp = BOARD.loop[pub.vaso];
      var v = el('img', 'tp-vaso');
      v.src = '/tablero/vaso.svg';
      v.alt = 'Vaso';
      v.style.left = vp.x + '%';
      v.style.top = vp.y + '%';
      board.appendChild(v);
    }
    if (pub.phase !== 'lobby') {
      // Fichas: si varias están en la misma casilla, se abren en abanico
      var groups = {};
      pub.players.forEach(function (p) { (groups[p.node] = groups[p.node] || []).push(p); });
      Object.keys(groups).forEach(function (node) {
        var list = groups[node], pos = nodePos(node);
        list.forEach(function (p, i) {
          var off = (i - (list.length - 1) / 2) * 7;
          var t = el('div', 'tp-piece' + (p.name === pub.current && pub.phase !== 'over' ? ' is-turn' : ''));
          t.style.left = (pos.x + off) + '%';
          t.style.top = pos.y + '%';
          t.style.zIndex = String(10 + Math.round(pos.y) + (p.name === pub.current ? 50 : 0));
          t.appendChild(tokenImg(p.token));
          var tag = el('span', 'tp-piece__tag', p.name.charAt(0).toUpperCase());
          tag.style.background = TOKENS[p.token].color;
          t.appendChild(tag);
          board.appendChild(t);
        });
      });
    }
    return board;
  }

  function renderRanking(pub, me) {
    var list = el('ol', 'tp-rank');
    pub.players.slice().sort(function (a, b) { return b.vasos - a.vasos || b.soles - a.soles; }).forEach(function (p) {
      var li = el('li', 'tp-rank__row' + (p.name === pub.current && pub.phase !== 'over' ? ' is-turn' : ''));
      li.appendChild(tokenImg(p.token, 'tp-rank__token'));
      var nm = el('span', 'tp-rank__name', p.name + (p.name === me ? ' (tú)' : ''));
      if (!p.online) { var off = el('span', 'ol-player__off'); off.innerHTML = icon('alert'); off.title = 'Sin conexión'; nm.appendChild(off); }
      li.appendChild(nm);
      var vasos = el('span', 'tp-rank__stat tp-rank__stat--vaso');
      vasos.innerHTML = icon('glass');
      vasos.appendChild(document.createTextNode(String(p.vasos)));
      vasos.title = 'Vasos';
      li.appendChild(vasos);
      li.appendChild(el('span', 'tp-rank__stat', 'S/ ' + p.soles));
      list.appendChild(li);
    });
    return list;
  }

  function render(root, pub, me, priv, send, opts) {
    opts = opts || {};
    var kept = collectKept(root);
    root.innerHTML = '';
    root.classList.add('tp-root');
    if (!pub) { root.appendChild(el('p', 'status-text', 'Esperando a que empiece Tinki Party…')); return; }
    var host = opts.isHost || pub.offline;

    /* --- Sala de espera: fichas y rondas --- */
    if (pub.phase === 'lobby') {
      root.appendChild(el('p', 'tp-lead', 'Cada uno elige su ficha. Toca la ficha para cambiarla.'));
      root.appendChild(stable(kept, 'lobby:' + pub.players.map(function (p) { return p.name + p.token; }).join(',') + '|' + pub.rounds + '|' + host, function () {
        var wrap = el('div');
        var grid = el('div', 'tp-lobby');
        pub.players.forEach(function (p) {
          var mine = p.name === me || host;
          var b = el('button', 'tp-lobby__card');
          b.type = 'button';
          b.disabled = !mine;
          b.appendChild(tokenImg(p.token));
          b.appendChild(el('span', 'tp-lobby__name', p.name + (p.name === me && !pub.offline ? ' (tú)' : '')));
          b.appendChild(el('span', 'tp-lobby__token', TOKENS[p.token].name));
          b.addEventListener('click', function () { send('token', { player: p.name }); });
          grid.appendChild(b);
        });
        wrap.appendChild(grid);
        if (host) {
          var rr = el('div', 'tp-rounds');
          rr.appendChild(el('span', 'tp-rounds__label', 'Rondas'));
          [12, 6].forEach(function (n) {
            var c = btn(n === 12 ? '12 (normal)' : '6 (corta)', 'btn-secondary tp-rounds__opt' + (pub.rounds === n ? ' is-on' : ''), function () { send('rounds', n); });
            c.setAttribute('aria-pressed', pub.rounds === n ? 'true' : 'false');
            rr.appendChild(c);
          });
          wrap.appendChild(rr);
          wrap.appendChild(btn('Empezar la partida', 'btn-primary btn-large', function () { send('start'); }));
        } else {
          wrap.appendChild(el('p', 'hint', 'El anfitrión empieza la partida.'));
        }
        return wrap;
      }));
      return;
    }

    /* --- Partida --- */
    var head = el('div', 'ol-head');
    head.appendChild(el('p', 'ol-turn', pub.phase === 'over' ? 'Fin de la partida' : 'Turno de ' + (pub.current === me && !pub.offline ? 'ti' : pub.current)));
    var chips = el('div', 'tp-chips');
    chips.appendChild(el('span', 'ol-chip', 'Ronda ' + Math.min(pub.round, pub.rounds) + ' de ' + pub.rounds));
    if (pub.phase === 'over') pub.effects = {};
    if (pub.final && pub.phase !== 'over') chips.appendChild(el('span', 'ol-chip tp-chip--hot', 'Últimas 5'));
    if (pub.effects.leySeca) chips.appendChild(el('span', 'ol-chip', 'Ley Seca'));
    if (pub.effects.horaLoca) chips.appendChild(el('span', 'ol-chip tp-chip--hot', 'Hora loca'));
    if (pub.effects.paro) chips.appendChild(el('span', 'ol-chip', 'Paro: dado del 1 al 3'));
    head.appendChild(chips);
    root.appendChild(head);

    root.appendChild(renderBoard(pub));

    // Dado
    if (pub.die && (pub.phase === 'rolling' || pub.phase === 'moving' || pub.phase === 'choose' || pub.phase === 'buy')) {
      var dice = el('div', 'tp-dice' + (pub.phase === 'rolling' ? ' is-rolling' : ''));
      pub.die.forEach(function (v) { dice.appendChild(dieFace(v)); });
      root.appendChild(dice);
    }

    var log = el('div', 'result-box tp-log' + (pub.drinkHit && pub.phase === 'landed' ? ' result-box--drink' : ''));
    if (pub.event && (pub.phase === 'landed' || pub.phase === 'spinning')) log.appendChild(el('strong', 'tp-log__title', pub.event));
    log.appendChild(el('span', '', pub.log));
    log.setAttribute('aria-live', 'polite');
    root.appendChild(log);

    // Acciones del turno
    var curr = pub.players.filter(function (p) { return p.name === pub.current; })[0];
    var mine = pub.offline || pub.current === me || (host && curr && !curr.online);
    var key = 'act:' + [pub.phase, pub.round, pub.turn, pub.current, mine].join('|');
    if (pub.phase === 'over') {
      root.appendChild(stable(kept, 'over', function () {
        var box = el('section', 'tp-over');
        box.appendChild(el('p', 'tp-over__title', 'Premios sorpresa'));
        pub.bonuses.forEach(function (b) {
          var row = el('p', 'tp-over__row');
          row.appendChild(el('strong', '', b.title + ': '));
          row.appendChild(document.createTextNode(b.names.length ? joinNames(b.names) + ' (+1 vaso)' : 'nadie'));
          box.appendChild(row);
        });
        if (host) box.appendChild(btn('Jugar otra vez', 'btn-primary btn-large', function () { send('restart'); }, 'cw'));
        else box.appendChild(el('p', 'hint', 'El anfitrión puede empezar otra partida.'));
        return box;
      }));
    } else if (mine) {
      root.appendChild(stable(kept, key, function () {
        var acts = el('div', 'ol-actions tp-actions');
        var who = pub.offline || pub.current !== me ? pub.current + ': ' : '';
        if (pub.phase === 'roll') {
          if (pub.offline) acts.appendChild(el('p', 'tp-pass', 'Pasa el celular a ' + pub.current + '.'));
          acts.appendChild(btn(who + (curr && curr.double ? 'tirar dos dados' : 'tirar el dado'), 'btn-primary btn-large', function () { send('roll'); }));
        } else if (pub.phase === 'choose') {
          acts.appendChild(btn('Seguir', 'btn-secondary', function () { send('shortcut', false); }));
          acts.appendChild(btn('Atajo (5 soles)', 'btn-primary', function () { send('shortcut', true); }));
        } else if (pub.phase === 'buy') {
          acts.appendChild(btn('No', 'btn-secondary', function () { send('buy', false); }));
          acts.appendChild(btn('Comprar el vaso', 'btn-primary', function () { send('buy', true); }, 'glass'));
        } else if (pub.phase === 'landed') {
          acts.appendChild(btn('Siguiente turno', 'btn-primary btn-large', function () { send('next'); }));
        } else if (pub.phase === 'final') {
          acts.appendChild(btn('A darle', 'btn-primary btn-large', function () { send('continue'); }));
        }
        return acts;
      }));
    } else if (pub.phase === 'roll' || pub.phase === 'choose' || pub.phase === 'buy') {
      root.appendChild(el('p', 'hint', 'Espera tu turno. Ahora juega ' + pub.current + '.'));
    }

    root.appendChild(renderRanking(pub, me));
  }

  /* ==========================================================================
     ARRANQUE
     ========================================================================== */
  function renderHost() {
    var root = document.getElementById('tp-root');
    if (!root || !game) return;
    var me = mp() && mp().isHost() ? mp().myName() : null;
    var actor = function (a, v) { handle(isOffline() ? (game.players[game.turn || 0] || {}).name : me, a, v); };
    render(root, publicState(), me, null, actor, { isHost: true });
  }

  function showNotice(title, text, label, target) {
    var root = document.getElementById('tp-root');
    root.innerHTML = '';
    var box = el('div', 'mp-box');
    box.appendChild(el('p', 'mp-box__title', title));
    box.appendChild(el('p', 'mp-box__text', text));
    box.appendChild(btn(label, 'btn-primary', function () { T().showScreen(target || 'screen-players'); }));
    root.appendChild(box);
  }

  var preloaded = false;
  function preload() {
    if (preloaded) return;
    preloaded = true;
    TOKENS.forEach(function (t) { var i = new Image(); i.src = '/tablero/fichas/' + t.id + '.svg'; });
    ['/tablero/ruta-tinki.svg', '/tablero/vaso.svg'].forEach(function (src) { var i = new Image(); i.src = src; });
  }

  function open() {
    preload();
    T().showScreen('screen-tinki');
    var names;
    if (isOffline()) names = T().state.players.slice();
    else {
      var online = onlineNames();
      names = T().state.players.filter(function (n) { return online.indexOf(n) !== -1; });
    }
    if (names.length < 2) {
      clearTimers(); game = null;
      showNotice('Faltan jugadores', 'Tinki Party se juega con 2 a 8 jugadores. Agrega más en la pantalla de jugadores.', 'Ver jugadores');
      return;
    }
    if (names.length > MAX_PLAYERS) {
      clearTimers(); game = null;
      showNotice('Máximo 8 fichas', 'Por ahora Tinki Party es para 2 a 8 jugadores. El modo parejas para grupos grandes llega en la próxima versión.', 'Ver jugadores');
      return;
    }
    // Si ya hay una partida con los mismos jugadores, se retoma
    if (!game || game.players.map(function (p) { return p.name; }).join('|') !== names.join('|')) newLobby(names);
    changed();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var grid = document.getElementById('game-grid');
    if (grid) grid.addEventListener('click', function (e) {
      var card = e.target.closest('.game-card');
      if (card && card.getAttribute('data-game') === 'tinki-party') open();
    });
  });

  window.TinkiParty = {
    title: 'Tinki Party',
    open: open,
    handle: handle,
    publicState: publicState,
    privateFor: function () { return null; },
    render: render,
    refresh: renderHost,
    isActive: function () { return !!game; },
    _debug: function () { return game; }
  };
  window.TinkiOnline = window.TinkiOnline || {};
  window.TinkiOnline['screen-tinki'] = window.TinkiParty;
})();
