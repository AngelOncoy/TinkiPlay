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
  var offlineReveal = false; // sin sala: misión visible tras tocar "Ver mi misión"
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
      p.items = []; p.mission = null; p.missionsDone = 0; p.duelsWon = 0;
      p.roundSorbos = 0; p.roundSoles = START_SOLES;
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
    game.deltas = [];
    game.die = null;
    game.event = null;
    game.asked = null;
    game.vote = null;
    game.duel = null;
    var p = current();
    // Las misiones de voto vencen al empezar tu siguiente turno
    if (p.mission && missionById(p.mission.id).check === 'vote' && p.mission.round !== null &&
        (game.round > p.mission.round || game.turn !== p.mission.turn)) {
      game.phase = 'claim';
    }
  }

  function snapshotStats() {
    var m = {};
    game.players.forEach(function (q) { m[q.name] = { soles: q.soles, vasos: q.vasos, sorbos: q.sorbos }; });
    return m;
  }
  function computeDeltas() {
    var pre = game.pre || {};
    var out = [];
    game.players.forEach(function (q) {
      var b = pre[q.name]; if (!b) return;
      var d = { name: q.name, token: q.token, soles: q.soles - b.soles, vasos: q.vasos - b.vasos, sorbos: q.sorbos - b.sorbos };
      if (d.soles || d.vasos || d.sorbos) out.push(d);
    });
    return out;
  }

  function roll() {
    var p = current();
    game.pre = snapshotStats();
    game.deltas = [];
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
      if (useItem(p, 'estampita')) {
        msg = p.name + ' cae en una casilla roja, pero su Estampita lo salva: no pierde nada.';
      } else {
        var lost = Math.min(3, p.soles);
        p.soles -= lost; p.rojas++;
        var n = drink(p, 1 * redMultiplier());
        msg = p.name + ' cae en una casilla roja: pierde ' + soles(lost) + (n ? ' y toma ' + sorbos(n) + '.' : '. Hay Ley Seca: nadie toma.');
        msg += checkAutoMission(p, 'roja');
      }
    } else if (t === 'mision') {
      return giveMission(p);
    } else if (t === 'tienda') {
      game.phase = 'shop';
      game.event = 'La bodega';
      game.log = p.name + ' entra a la bodega. Tiene ' + soles(p.soles) + ' y puede llevar hasta 3 objetos.';
      return changed();
    } else if (t === 'duelo') {
      game.phase = 'duel-pick';
      game.event = 'Duelo';
      game.log = p.name + ' cae en un duelo: elige a quién retar. El que pierda toma y le paga 5 soles al otro.';
      return changed();
    } else if (t === 'evento') {
      return eventCard(p);
    } else if (t === 'rata') {
      return rata(p);
    } else if (t === 'ruleta') {
      return ruleta(p);
    }
    endLanding(msg);
  }

  function endLanding(msg, drinkHit) {
    game.phase = 'landed';
    game.log = msg;
    game.deltas = computeDeltas();
    game.drinkHit = !!drinkHit || /toma|toman/.test(msg);
    changed();
  }

  /* ------------------------------------------------------- misiones secretas */
  var MISSIONS = [
    { id: 'combi', name: 'Combi asesina', text: 'Cae en 2 casillas rojas antes de que termine la mitad de la partida.', reward: { vasos: 1 }, check: 'auto' },
    { id: 'vuelto', name: 'Dar vuelto', text: 'Gánale un duelo al que va primero.', reward: { soles: 10 }, check: 'auto' },
    { id: 'criollazo', name: 'Criollazo', text: 'Haz que alguien diga tu nombre sin que se lo pidas, antes de tu próximo turno.', reward: { soles: 8 }, check: 'vote' },
    { id: 'sano', name: 'Sano y sagrado', text: 'Termina una ronda completa sin tomar ni un sorbo.', reward: { soles: 6 }, check: 'auto' },
    { id: 'salud', name: 'Salud, causa', text: 'Brinda con todos antes de tu próximo turno.', reward: { soles: 5 }, check: 'vote' },
    { id: 'jerga', name: 'Habla bien, pe', text: 'Usa 3 jergas peruanas antes de tu próximo turno sin que se note.', reward: { soles: 6 }, check: 'vote' },
    { id: 'yapa', name: 'La yapa', text: 'Termina una ronda completa con más soles que al empezarla.', reward: { soles: 5 }, check: 'auto' },
    { id: 'bamba', name: 'Bamba', text: 'Haz que alguien se crea una mentira tuya y confiésala antes de tu próximo turno.', reward: { soles: 8 }, check: 'vote' }
  ];
  function missionById(id) { return MISSIONS.filter(function (m) { return m.id === id; })[0]; }
  function rewardText(r) { return r.vasos ? r.vasos + (r.vasos === 1 ? ' vaso' : ' vasos') : soles(r.soles); }

  function giveMission(p) {
    if (p.mission) {
      p.soles += 3;
      return endLanding(p.name + ' ya tiene una misión secreta en curso: gana 3 soles.');
    }
    var m = pick(MISSIONS);
    p.mission = { id: m.id, round: game.round, turn: game.turn, rojas: p.rojas };
    game.phase = 'mission';
    game.event = 'Misión secreta';
    game.log = p.name + ' recibió una misión secreta. Que nadie más mire su celular.';
    changed();
  }

  function completeMission(p) {
    var m = missionById(p.mission.id);
    if (m.reward.vasos) p.vasos += m.reward.vasos;
    if (m.reward.soles) p.soles += m.reward.soles;
    p.mission = null;
    p.missionsDone++;
    return ' ¡' + p.name + ' cumplió su misión secreta, ' + m.name + ': ' + m.text.charAt(0).toLowerCase() + m.text.slice(1, -1) + '! Gana ' + rewardText(m.reward) + '.';
  }
  function failMission(p) {
    var m = missionById(p.mission.id);
    p.mission = null;
    return ' ' + p.name + ' no cumplió su misión secreta (' + m.name + ').';
  }

  // Misiones que se revisan solas
  function checkAutoMission(p, when, extra) {
    if (!p.mission) return '';
    var id = p.mission.id;
    if (id === 'combi' && when === 'roja' && p.rojas - p.mission.rojas >= 2) return completeMission(p);
    if (id === 'vuelto' && when === 'duel' && extra && extra.beatFirst) return completeMission(p);
    return '';
  }
  // Al cerrar cada ronda
  function roundEndMissions() {
    var out = '';
    var half = Math.ceil(game.rounds / 2);
    game.players.forEach(function (p) {
      if (!p.mission) return;
      var id = p.mission.id;
      var fullRound = p.mission.round < game.round; // la recibió antes de esta ronda
      if (id === 'sano' && fullRound && p.sorbos === p.roundSorbos) out += completeMission(p);
      else if (id === 'yapa' && fullRound && p.soles > p.roundSoles) out += completeMission(p);
      else if (id === 'combi' && game.round >= half) out += failMission(p);
    });
    return out;
  }

  /* --------------------------------------------------------- votación grupal */
  function voters(claimant) {
    if (isOffline()) return [];
    return onlineNames().filter(function (n) { return n !== claimant; });
  }
  function claimMission(yes) {
    var p = current();
    var m = missionById(p.mission.id);
    if (!yes) {
      game.log = failMission(p).trim() + ' Turno de ' + p.name + '.';
      game.phase = 'roll';
      return changed();
    }
    game.pre = snapshotStats();
    game.vote = { name: p.name, mission: m.name, text: m.text, votes: {} };
    game.phase = 'vote';
    game.log = p.name + ' dice que cumplió su misión secreta. ' + m.name + ': ' + m.text + ' ¿El grupo le cree?';
    if (!isOffline() && voters(p.name).length === 0) return closeVote(true);
    changed();
  }
  function castVote(name, yes) {
    if (!game.vote || name === game.vote.name) return false;
    if (voters(game.vote.name).indexOf(name) === -1) return false;
    game.vote.votes[name] = !!yes;
    var need = voters(game.vote.name);
    if (need.every(function (n) { return n in game.vote.votes; })) closeVote();
    else changed();
    return true;
  }
  function closeVote(forced) {
    var p = byName(game.vote.name);
    var v = game.vote.votes;
    var yes = Object.keys(v).filter(function (n) { return v[n]; }).length;
    var no = Object.keys(v).length - yes;
    var ok = forced === true || (forced !== false && yes > no);
    var msg = (isOffline() ? 'El grupo decidió: ' : 'Votación: ' + yes + ' sí, ' + no + ' no. ') + (ok ? 'le creen.' : 'no le creen.');
    msg += ok ? completeMission(p) : failMission(p);
    game.vote = null;
    game.phase = 'roll';
    game.deltas = computeDeltas();
    game.log = msg.trim();
    changed();
  }

  /* ------------------------------------------------------- la bodega y objetos */
  var ITEMS = [
    { id: 'combi', name: 'Combi expresa', price: 6, text: 'Tiras dos dados en tu siguiente turno.' },
    { id: 'estampita', name: 'Estampita', price: 5, text: 'Te salva de la próxima casilla roja.' },
    { id: 'pepera', name: 'Pepera', price: 8, text: 'Le quitas 5 soles a quien elijas.' },
    { id: 'colectivo', name: 'Colectivo', price: 10, text: 'Cambias de lugar con otro jugador.' },
    { id: 'ley', name: 'Nueva Ley', price: 4, text: 'Pones una regla para todos hasta la siguiente.' }
  ];
  var MAX_ITEMS = 3;
  function itemById(id) { return ITEMS.filter(function (i) { return i.id === id; })[0]; }
  function useItem(p, id) {
    var k = p.items.indexOf(id);
    if (k === -1) return false;
    p.items.splice(k, 1);
    return true;
  }
  function buyItem(id) {
    var p = current(), it = itemById(id);
    if (!it || p.soles < it.price || p.items.length >= MAX_ITEMS) return false;
    p.soles -= it.price;
    p.items.push(id);
    game.log = p.name + ' compró ' + it.name + ' (' + soles(it.price) + '). Le quedan ' + soles(p.soles) + '.';
    return changed();
  }
  function leaveShop() {
    var p = current();
    endLanding(p.items.length ? p.name + ' sale de la bodega con: ' + p.items.map(function (i) { return itemById(i).name; }).join(', ') + '.' : p.name + ' sale de la bodega sin comprar nada.');
  }
  // Objetos que se usan al empezar tu turno
  function playItem(id) {
    var p = current();
    if (p.items.indexOf(id) === -1) return false;
    if (id === 'combi') {
      useItem(p, id); p.double = true;
      game.log = p.name + ' usa la Combi expresa: este turno tira dos dados.';
      return changed();
    }
    if (id === 'ley') {
      useItem(p, id);
      var reglas = typeof REGLAS_GLOBALES !== 'undefined' ? REGLAS_GLOBALES : ['Solo se puede tomar con la mano izquierda.'];
      game.log = p.name + ' saca una Nueva Ley: ' + pick(reglas);
      return changed();
    }
    if (id === 'pepera' || id === 'colectivo') {
      game.phase = 'target';
      game.target = id;
      game.log = p.name + ' va a usar ' + itemById(id).name + ': elige a quién.';
      return changed();
    }
    return false;
  }
  function targetItem(name) {
    var p = current(), q = byName(name);
    if (!q || q === p) return false;
    useItem(p, game.target);
    if (game.target === 'pepera') {
      var n = Math.min(5, q.soles);
      q.soles -= n; p.soles += n;
      game.log = 'La Pepera de ' + p.name + ' le quita ' + soles(n) + ' a ' + q.name + '.';
    } else {
      var t = p.node; p.node = q.node; q.node = t;
      game.log = p.name + ' se sube al Colectivo y cambia de lugar con ' + q.name + '.';
    }
    game.target = null;
    game.phase = 'roll';
    return changed();
  }

  /* ------------------------------------------------------------ duelo de dados */
  function startDuel(rival) {
    var p = current(), q = byName(rival);
    if (!q || q === p) return false;
    game.duel = { a: p.name, b: q.name, rolls: {}, beatFirst: first() === q };
    game.phase = 'duel';
    game.log = '¡Duelo entre ' + p.name + ' y ' + q.name + '! Cada uno tira su dado.';
    return changed();
  }
  function duelRoll(name) {
    var d = game.duel;
    if (!d || (name !== d.a && name !== d.b) || d.rolls[name]) return false;
    d.rolls[name] = 1 + rand(6);
    if (!d.rolls[d.a] || !d.rolls[d.b]) {
      game.log = name + ' sacó ' + d.rolls[name] + '. Falta ' + (name === d.a ? d.b : d.a) + '.';
      return changed();
    }
    if (d.rolls[d.a] === d.rolls[d.b]) {
      game.log = '¡Empate con ' + d.rolls[d.a] + '! Tiren otra vez.';
      d.rolls = {};
      return changed();
    }
    var winner = d.rolls[d.a] > d.rolls[d.b] ? d.a : d.b;
    var loser = winner === d.a ? d.b : d.a;
    var w = byName(winner), l = byName(loser);
    var pay = Math.min(5, l.soles);
    l.soles -= pay; w.soles += pay; w.duelsWon++;
    var n = drink(l, 1);
    var msg = winner + ' gana el duelo (' + d.rolls[winner] + ' contra ' + d.rolls[loser] + '). ' + loser + ' le paga ' + soles(pay) + (n ? ' y toma ' + sorbos(n) + '.' : '. Hay Ley Seca: nadie toma.');
    msg += checkAutoMission(w, 'duel', { beatFirst: winner === d.a ? d.beatFirst : false });
    game.lastDuel = { rolls: d.rolls, a: d.a, b: d.b };
    game.duel = null;
    endLanding(msg);
    return true;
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
    var missionMsg = roundEndMissions();
    game.players.forEach(function (q) { q.roundSorbos = q.sorbos; q.roundSoles = q.soles; });
    if (game.round > game.rounds) return finish(missionMsg);
    game.players.forEach(function (q) { q.soles += ROUND_BONUS; });
    var msg = 'Fin de ronda: todos ganan ' + soles(ROUND_BONUS) + '.' + missionMsg + ' Ronda ' + game.round + ' de ' + game.rounds + '.';
    if (game.round === game.finalAt && !game.final) {
      game.final = true;
      var l = last();
      l.soles += 10;
      l.double = true;
      game.phase = 'final';
      game.log = 'Todos ganan ' + soles(ROUND_BONUS) + '.' + missionMsg + ' ¡Últimas 5 rondas! ' + l.name + ' va último: recibe 10 soles y tira dos dados en su próximo turno. Desde ahora las rojas valen doble.';
      return changed();
    }
    if (game.effects.paro) msg += ' Paro de transportistas: todos tiran del 1 al 3.';
    beginTurn();
    game.log = msg + ' Empieza ' + current().name + '.';
    changed();
  }
  // Tras cerrar la ronda, guardar las marcas para las misiones


  function finish(pre) {
    game.phase = 'over';
    var bonuses = [
      { title: 'El que más tomó', key: 'sorbos' },
      { title: 'El rey de las rojas', key: 'rojas' },
      { title: 'El más ahorrador', key: 'azules' },
      { title: 'El rey de los duelos', key: 'duelsWon' },
      { title: 'El agente secreto', key: 'missionsDone' }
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
    game.log = (pre ? pre.trim() + ' ' : '') + '¡' + game.winner + ' gana la Ruta Tinki con ' + r[0].vasos + (r[0].vasos === 1 ? ' vaso' : ' vasos') + '! ' +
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
    // Votos y duelos los hacen otros jugadores, no solo el del turno
    if (action === 'vote' && game.phase === 'vote') {
      if (isOffline()) return host ? (closeVote(!!value), true) : false;
      return castVote(name, value);
    }
    if (action === 'close-vote' && game.phase === 'vote' && host) { closeVote(); return true; }
    if (action === 'duel-roll' && game.phase === 'duel') {
      var who = String(value || name);
      var dp = byName(who);
      if (!dp || !canActFor(name, dp)) return false;
      return duelRoll(who);
    }
    if (!canActFor(name, p)) return false;
    if (action === 'mission-ok' && game.phase === 'mission') { endLanding(p.name + ' ya sabe su misión secreta.'); return true; }
    if (action === 'claim' && game.phase === 'claim') { claimMission(!!value); return true; }
    if (action === 'shop-buy' && game.phase === 'shop') return buyItem(String(value));
    if (action === 'shop-leave' && game.phase === 'shop') { leaveShop(); return true; }
    if (action === 'item' && game.phase === 'roll') return playItem(String(value));
    if (action === 'target' && game.phase === 'target') return targetItem(String(value));
    if (action === 'target-cancel' && game.phase === 'target') { game.phase = 'roll'; game.target = null; game.log = p.name + ' guarda su objeto.'; return changed(); }
    if (action === 'duel-pick' && game.phase === 'duel-pick') return startDuel(String(value));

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
      vote: game.vote ? { name: game.vote.name, mission: game.vote.mission, text: game.vote.text, voted: Object.keys(game.vote.votes), need: voters(game.vote.name) } : null,
      duel: game.duel ? { a: game.duel.a, b: game.duel.b, rolls: game.duel.rolls } : null,
      target: game.target || null,
      items: ITEMS,
      deltas: game.deltas || [],
      players: game.players.map(function (p) {
        return {
          name: p.name, token: p.token, node: p.node || 'L0',
          soles: p.soles || 0, vasos: p.vasos || 0, sorbos: p.sorbos || 0,
          double: !!p.double,
          items: (p.items || []).slice(),
          hasMission: !!p.mission,
          online: isOffline() || online.indexOf(p.name) !== -1
        };
      })
    };
    pub.current = game.players[game.turn || 0] ? game.players[game.turn || 0].name : null;
    return pub;
  }

  // Lo que solo ve cada jugador: su misión secreta
  function privateFor(name) {
    if (!game || !game.players) return null;
    var p = byName(name);
    if (!p || !p.mission) return null;
    var m = missionById(p.mission.id);
    return { mission: { name: m.name, text: m.text, reward: rewardText(m.reward), vote: m.check === 'vote' } };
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

  var TYPE_LEGEND = [
    ['azul', 'Azul', 'Ganas 3 soles'],
    ['roja', 'Roja', 'Pierdes 3 soles y tomas'],
    ['vaso', 'Vaso', 'Lo compras por 20 soles al pasar'],
    ['evento', 'Evento', 'Pasa algo que afecta a todos'],
    ['mision', 'Misión', 'Te llega una misión secreta'],
    ['duelo', 'Duelo', 'Retas a alguien: el que pierde paga y toma'],
    ['tienda', 'Bodega', 'Compras objetos para tus turnos'],
    ['rata', 'La rata', 'Te expropia soles o un vaso'],
    ['ruleta', 'Ruleta loca', 'Dos jugadores intercambian soles o vasos'],
    ['atajo', 'Atajo', 'Cuesta 5 soles y acorta camino']
  ];

  // Varias fichas en la misma casilla: se acomodan en grupo, sin taparse
  var CLUSTER = {
    1: [[0, 0]], 2: [[-3.6, 0], [3.6, 0]], 3: [[-4, 1.2], [4, 1.2], [0, -2.4]],
    4: [[-3.8, -1.6], [3.8, -1.6], [-3.8, 2], [3.8, 2]]
  };
  function clusterAt(n, i) {
    if (CLUSTER[n]) return CLUSTER[n][i];
    var ang = (i / n) * Math.PI * 2;
    return [Math.cos(ang) * 5.5, Math.sin(ang) * 3.6];
  }

  function renderBoard(pub) {
    var board = el('div', 'tp-board');
    var bg = el('img', 'tp-board__bg');
    bg.src = '/tablero/ruta-tinki.svg';
    bg.alt = 'Tablero Ruta Tinki';
    bg.draggable = false;
    board.appendChild(bg);
    if (pub.vaso !== undefined) {
      var vp = BOARD.loop[pub.vaso];
      var v = el('img', 'tp-vaso');
      v.src = '/tablero/vaso.svg';
      v.alt = 'Vaso';
      v.style.left = vp.x + '%';
      v.style.top = vp.y + '%';
      board.appendChild(v);
    }
    var groups = {};
    pub.players.forEach(function (p) { (groups[p.node] = groups[p.node] || []).push(p); });
    Object.keys(groups).forEach(function (node) {
      var list = groups[node], pos = nodePos(node);
      // la ficha del turno va adelante
      list.sort(function (x, y) { return (x.name === pub.current) - (y.name === pub.current); });
      list.forEach(function (p, i) {
        var o = clusterAt(list.length, i);
        var isTurn = p.name === pub.current && pub.phase !== 'over';
        var t = el('div', 'tp-piece' + (isTurn ? ' is-turn' : '') + (list.length > 1 ? ' is-shared' : ''));
        t.style.left = (pos.x + o[0]) + '%';
        t.style.top = (pos.y + o[1]) + '%';
        t.style.zIndex = String(10 + Math.round(pos.y) + (isTurn ? 60 : i));
        t.style.setProperty('--tc', TOKENS[p.token].color);
        t.appendChild(tokenImg(p.token));
        var tag = el('span', 'tp-piece__tag', p.name.charAt(0).toUpperCase());
        t.appendChild(tag);
        board.appendChild(t);
      });
    });
    // Centro del tablero: el dado en grande
    var centerDice = pub.die && ['rolling', 'moving', 'choose', 'buy'].indexOf(pub.phase) !== -1;
    var center = el('div', 'tp-center' + (centerDice ? ' has-dice' : ''));
    if (centerDice) {
      var dice = el('div', 'tp-dice' + (pub.phase === 'rolling' ? ' is-rolling' : ''));
      pub.die.forEach(function (v) { dice.appendChild(dieFace(v)); });
      center.appendChild(dice);
      if (pub.phase !== 'rolling') {
        var sum = pub.die.reduce(function (x, y) { return x + y; }, 0);
        center.appendChild(el('span', 'tp-center__steps', sum === 1 ? 'Avanza 1 casilla' : 'Avanza ' + sum + ' casillas'));
      }
    } else {
      center.appendChild(el('span', 'tp-center__title', 'Ruta Tinki'));
      center.appendChild(el('span', 'tp-center__sub', 'Junta 20 soles y compra el vaso'));
    }
    board.appendChild(center);
    return board;
  }

  // Marcador de arriba: todos los jugadores de un vistazo
  function renderHud(pub, me) {
    var hud = el('div', 'tp-hud');
    var order = pub.phase === 'over'
      ? pub.players.slice().sort(function (a, b) { return b.vasos - a.vasos || b.soles - a.soles; })
      : pub.players;
    order.forEach(function (p) {
      var isTurn = p.name === pub.current && pub.phase !== 'over';
      var c = el('div', 'tp-hud__p' + (isTurn ? ' is-turn' : '') + (p.online ? '' : ' is-off'));
      c.style.setProperty('--tc', TOKENS[p.token].color);
      c.appendChild(tokenImg(p.token, 'tp-hud__token'));
      var info = el('div', 'tp-hud__info');
      info.appendChild(el('span', 'tp-hud__name', p.name === me && !pub.offline ? 'Tú' : p.name));
      var stats = el('span', 'tp-hud__stats');
      var vs = el('span', 'tp-hud__vasos');
      vs.innerHTML = icon('glass');
      vs.appendChild(document.createTextNode(String(p.vasos)));
      stats.appendChild(vs);
      stats.appendChild(el('span', 'tp-hud__soles', 'S/ ' + p.soles));
      info.appendChild(stats);
      c.appendChild(info);
      if (p.hasMission || (p.items && p.items.length)) {
        c.appendChild(el('span', 'tp-hud__dot', (p.items && p.items.length ? String(p.items.length) : '') + (p.hasMission ? '!' : '')));
      }
      c.title = p.name + ': ' + p.vasos + ' vasos, ' + p.soles + ' soles' + (p.items && p.items.length ? ', ' + p.items.length + ' objetos' : '') + (p.hasMission ? ', misión secreta' : '');
      hud.appendChild(c);
    });
    return hud;
  }

  function deltaChips(list) {
    var wrap = el('div', 'tp-deltas');
    list.forEach(function (d) {
      var c = el('span', 'tp-delta');
      c.appendChild(tokenImg(d.token, 'tp-delta__token'));
      c.appendChild(el('span', 'tp-delta__name', d.name));
      if (d.soles) c.appendChild(el('span', 'tp-delta__v ' + (d.soles > 0 ? 'is-up' : 'is-down'), (d.soles > 0 ? '+' : '−') + Math.abs(d.soles) + ' S/'));
      if (d.vasos) c.appendChild(el('span', 'tp-delta__v is-gold', (d.vasos > 0 ? '+' : '−') + Math.abs(d.vasos) + (Math.abs(d.vasos) === 1 ? ' vaso' : ' vasos')));
      if (d.sorbos) c.appendChild(el('span', 'tp-delta__v is-drink', d.sorbos === 1 ? '1 sorbo' : d.sorbos + ' sorbos'));
      wrap.appendChild(c);
    });
    return wrap;
  }

  function legend() {
    var d = el('details', 'tp-legend');
    d.appendChild(el('summary', '', '¿Qué hace cada casilla?'));
    var list = el('div', 'tp-legend__list');
    TYPE_LEGEND.forEach(function (t) {
      var row = el('div', 'tp-legend__row');
      row.appendChild(el('span', 'tp-legend__dot tp-legend__dot--' + t[0]));
      var tx = el('span', '');
      tx.appendChild(el('strong', '', t[1] + ': '));
      tx.appendChild(document.createTextNode(t[2]));
      row.appendChild(tx);
      list.appendChild(row);
    });
    d.appendChild(list);
    return d;
  }

  // Título corto de lo que está pasando
  function stageTitle(pub) {
    var c = pub.current;
    switch (pub.phase) {
      case 'roll': return 'Turno de ' + c;
      case 'rolling': return c + ' tira el dado';
      case 'moving': return c + ' avanza';
      case 'choose': return '¿Atajo?';
      case 'buy': return '¡El vaso!';
      case 'spinning': return pub.event || 'La ruleta gira';
      case 'landed': return pub.event || 'Así quedó';
      case 'mission': return 'Misión secreta';
      case 'claim': return '¿Cumpliste tu misión?';
      case 'vote': return 'Vota el grupo';
      case 'shop': return 'La bodega';
      case 'target': return 'Elige a quién';
      case 'duel-pick': return 'Duelo';
      case 'duel': return 'Duelo de dados';
      case 'final': return '¡Últimas 5 rondas!';
      case 'over': return '¡' + pub.winner + ' gana!';
    }
    return '';
  }

  function render(root, pub, me, priv, send, opts) {
    opts = opts || {};
    var kept = collectKept(root);
    root.innerHTML = '';
    root.classList.add('tp-root');
    if (!pub) { root.appendChild(el('p', 'status-text', 'Esperando a que empiece Tinki Party…')); return; }
    var host = opts.isHost || pub.offline;
    var dock = el('div', 'tp-dock');

    /* ---------------- Sala de espera ---------------- */
    if (pub.phase === 'lobby') {
      root.appendChild(el('h2', 'tp-title', 'Elige tu ficha'));
      root.appendChild(el('p', 'tp-lead', host ? 'Toca una ficha para cambiarla.' : 'Toca tu ficha para cambiarla.'));
      root.appendChild(stable(kept, 'lobby:' + pub.players.map(function (p) { return p.name + p.token; }).join(',') + '|' + host, function () {
        var grid = el('div', 'tp-lobby');
        pub.players.forEach(function (p) {
          var mine = p.name === me || host;
          var b = el('button', 'tp-lobby__card' + (p.name === me && !pub.offline ? ' is-me' : ''));
          b.type = 'button';
          b.disabled = !mine;
          b.style.setProperty('--tc', TOKENS[p.token].color);
          b.appendChild(tokenImg(p.token));
          b.appendChild(el('span', 'tp-lobby__name', p.name + (p.name === me && !pub.offline ? ' (tú)' : '')));
          b.appendChild(el('span', 'tp-lobby__token', TOKENS[p.token].name));
          if (mine) b.appendChild(el('span', 'tp-lobby__swap', 'Cambiar'));
          b.setAttribute('aria-label', p.name + ', ficha ' + TOKENS[p.token].name + (mine ? '. Toca para cambiarla' : ''));
          b.addEventListener('click', function () { send('token', { player: p.name }); });
          grid.appendChild(b);
        });
        return grid;
      }));
      var how = el('section', 'tp-how');
      how.appendChild(el('p', 'tp-how__title', 'Cómo se gana'));
      ['Tiras el dado y avanzas; la casilla decide qué pasa.', 'Junta soles: con 20 compras el vaso cuando pasas por él.', 'Gana quien tenga más vasos al terminar la última ronda.'].forEach(function (t) {
        how.appendChild(el('p', 'tp-how__row', t));
      });
      root.appendChild(how);
      root.appendChild(legend());
      if (host) {
        dock.appendChild(stable(kept, 'lobby-dock:' + pub.rounds, function () {
          var w = el('div', 'tp-dock__inner');
          var seg = el('div', 'tp-seg');
          seg.setAttribute('role', 'radiogroup');
          seg.setAttribute('aria-label', 'Rondas');
          [12, 6].forEach(function (n) {
            var c = el('button', 'tp-seg__opt' + (pub.rounds === n ? ' is-on' : ''), n === 12 ? '12 rondas' : '6 rondas (corta)');
            c.type = 'button';
            c.setAttribute('role', 'radio');
            c.setAttribute('aria-checked', pub.rounds === n ? 'true' : 'false');
            c.addEventListener('click', function () { send('rounds', n); });
            seg.appendChild(c);
          });
          w.appendChild(seg);
          w.appendChild(btn('Empezar la partida', 'btn-primary btn-large', function () { send('start'); }));
          return w;
        }));
      } else {
        dock.appendChild(el('p', 'tp-dock__wait', 'El anfitrión empieza la partida.'));
      }
      root.appendChild(dock);
      return;
    }

    /* ---------------- Partida ---------------- */
    var curr = pub.players.filter(function (p) { return p.name === pub.current; })[0];
    var mine = pub.offline || pub.current === me || (host && curr && !curr.online);

    // Barra de ronda
    var bar = el('div', 'tp-bar');
    bar.appendChild(el('span', 'tp-bar__round', pub.phase === 'over' ? 'Partida terminada' : 'Ronda ' + Math.min(pub.round, pub.rounds) + ' de ' + pub.rounds));
    var tags = el('span', 'tp-bar__tags');
    var fx = pub.phase === 'over' ? {} : pub.effects;
    if (pub.final && pub.phase !== 'over') tags.appendChild(el('span', 'tp-tag tp-tag--hot', 'Últimas 5: rojas x2'));
    if (fx.horaLoca) tags.appendChild(el('span', 'tp-tag tp-tag--hot', 'Hora loca'));
    if (fx.leySeca) tags.appendChild(el('span', 'tp-tag', 'Ley Seca'));
    if (fx.paro) tags.appendChild(el('span', 'tp-tag', 'Paro: dado 1 a 3'));
    bar.appendChild(tags);
    root.appendChild(bar);

    if (pub.phase !== 'over') {
      root.appendChild(renderHud(pub, me));
      root.appendChild(renderBoard(pub));
    }

    // Tarjeta de lo que pasó
    var stage = el('section', 'tp-stage' + (pub.drinkHit && pub.phase === 'landed' ? ' is-drink' : '') + (pub.phase === 'over' ? ' is-win' : ''));
    stage.setAttribute('aria-live', 'polite');
    var sh = el('div', 'tp-stage__head');
    if (curr && pub.phase !== 'over') sh.appendChild(tokenImg(curr.token, 'tp-stage__token'));
    else if (pub.phase === 'over') {
      var w0 = pub.players.filter(function (p) { return p.name === pub.winner; })[0];
      if (w0) sh.appendChild(tokenImg(w0.token, 'tp-stage__token'));
    }
    sh.appendChild(el('p', 'tp-stage__title', stageTitle(pub)));
    stage.appendChild(sh);
    if (pub.phase !== 'roll' || pub.deltas.length || /Fin de ronda|Empieza|Votación|decidió|guarda|usa|Pepera|Colectivo|Nueva Ley/.test(pub.log)) {
      stage.appendChild(el('p', 'tp-stage__text', pub.log));
    } else {
      var meTurn = pub.offline || pub.current === me;
      stage.appendChild(el('p', 'tp-stage__text', !meTurn ? 'Le toca tirar a ' + pub.current + '.' : curr && curr.double ? 'Este turno tiras dos dados.' : (pub.offline ? 'Pasa el celular a ' + pub.current + '.' : 'Cuando estés listo, tira el dado.')));
    }
    if (pub.deltas.length && pub.phase !== 'over') stage.appendChild(deltaChips(pub.deltas));
    root.appendChild(stage);

    // Misión secreta propia
    if (priv && priv.mission && pub.phase !== 'over' && pub.phase !== 'mission' && !pub.offline) {
      var mc = el('details', 'tp-mission');
      if (pub.phase === 'mission') mc.open = true;
      mc.appendChild(el('summary', 'tp-mission__label', 'Tu misión secreta: ' + priv.mission.name));
      mc.appendChild(el('p', 'tp-mission__text', priv.mission.text));
      mc.appendChild(el('p', 'tp-mission__reward', 'Premio: ' + priv.mission.reward + '. ' + (priv.mission.vote ? 'Al empezar tu próximo turno el grupo vota si la cumpliste.' : 'Se revisa sola.')));
      root.appendChild(mc);
    }

    // Fin de partida: premios y ranking
    if (pub.phase === 'over') {
      var over = el('section', 'tp-over');
      over.appendChild(el('p', 'tp-over__title', 'Premios sorpresa'));
      pub.bonuses.forEach(function (b) {
        var row = el('p', 'tp-over__row');
        row.appendChild(el('strong', '', b.title + ': '));
        row.appendChild(document.createTextNode(b.names.length ? joinNames(b.names) + ' (+1 vaso)' : 'nadie'));
        over.appendChild(row);
      });
      root.appendChild(over);
      var rank = el('ol', 'tp-rank');
      pub.players.slice().sort(function (a, b) { return b.vasos - a.vasos || b.soles - a.soles; }).forEach(function (p, i) {
        var li = el('li', 'tp-rank__row' + (i === 0 ? ' is-first' : ''));
        li.appendChild(el('span', 'tp-rank__pos', String(i + 1)));
        li.appendChild(tokenImg(p.token, 'tp-rank__token'));
        li.appendChild(el('span', 'tp-rank__name', p.name));
        var vs = el('span', 'tp-rank__stat tp-rank__stat--vaso');
        vs.innerHTML = icon('glass');
        vs.appendChild(document.createTextNode(String(p.vasos)));
        li.appendChild(vs);
        li.appendChild(el('span', 'tp-rank__stat', 'S/ ' + p.soles));
        rank.appendChild(li);
      });
      root.appendChild(rank);
    } else {
      root.appendChild(legend());
    }

    /* ---------------- Barra de acción (fija abajo) ---------------- */
    var key = 'dock:' + [pub.phase, pub.round, pub.turn, pub.current, mine, offlineReveal, me,
      curr ? curr.soles : '', curr ? curr.items.join(',') : '', curr ? curr.double : '',
      pub.vote ? pub.vote.voted.join(',') : '', pub.duel ? JSON.stringify(pub.duel.rolls) : '', priv && priv.mission ? priv.mission.name : ''].join('|');
    dock.appendChild(stable(kept, key, function () {
      var w = el('div', 'tp-dock__inner');
      var row = function () { var r = el('div', 'tp-dock__row'); w.appendChild(r); return r; };
      var waitMsg = function (t) { w.appendChild(el('p', 'tp-dock__wait', t)); };

      if (pub.phase === 'over') {
        if (host) w.appendChild(btn('Jugar otra vez', 'btn-primary btn-large', function () { send('restart'); }, 'cw'));
        else waitMsg('El anfitrión puede empezar otra partida.');
        return w;
      }
      // Votación: la hacen los demás
      if (pub.phase === 'vote' && pub.vote) {
        if (pub.offline) {
          w.appendChild(el('p', 'tp-dock__ask', '¿El grupo le cree a ' + pub.vote.name + '?'));
          var r0 = row();
          r0.appendChild(btn('No le creemos', 'btn-secondary', function () { send('vote', false); }));
          r0.appendChild(btn('Le creemos', 'btn-primary', function () { send('vote', true); }, 'check'));
        } else {
          w.appendChild(el('p', 'tp-dock__ask', pub.vote.voted.length + ' de ' + pub.vote.need.length + ' votaron'));
          if (pub.vote.need.indexOf(me) !== -1 && pub.vote.voted.indexOf(me) === -1) {
            var r1 = row();
            r1.appendChild(btn('No le creo', 'btn-secondary', function () { send('vote', false); }));
            r1.appendChild(btn('Le creo', 'btn-primary', function () { send('vote', true); }, 'check'));
          } else if (me === pub.vote.name) waitMsg('Los demás están votando.');
          else waitMsg('Ya votaste. Esperando al resto.');
          if (host) w.appendChild(btn('Cerrar votación', 'btn-secondary tp-btn-small', function () { send('close-vote'); }));
        }
        return w;
      }
      // Duelo: tiran los dos duelistas
      if (pub.phase === 'duel' && pub.duel) {
        var duel = el('div', 'tp-duel');
        [pub.duel.a, pub.duel.b].forEach(function (n, i) {
          var pl = pub.players.filter(function (q) { return q.name === n; })[0];
          var side = el('div', 'tp-duel__side');
          side.appendChild(tokenImg(pl.token, 'tp-duel__token'));
          side.appendChild(el('span', 'tp-duel__name', n === me && !pub.offline ? 'Tú' : n));
          var r = pub.duel.rolls[n];
          if (r) side.appendChild(dieFace(r));
          else if (pub.offline || n === me || (host && !pl.online)) side.appendChild(btn(pub.offline || n !== me ? 'Tira ' + n : 'Tirar', 'btn-primary', function () { send('duel-roll', n); }));
          else side.appendChild(el('span', 'tp-die tp-die--wait', '?'));
          duel.appendChild(side);
          if (i === 0) duel.appendChild(el('span', 'tp-duel__vs', 'VS'));
        });
        w.appendChild(duel);
        return w;
      }
      if (!mine) {
        waitMsg(['rolling', 'moving', 'spinning'].indexOf(pub.phase) !== -1 ? 'Mira el tablero.' : 'Le toca a ' + pub.current + '. Espera tu turno.');
        return w;
      }
      var who = pub.offline || pub.current !== me ? pub.current : '';
      if (pub.phase === 'roll') {
        var usable = (curr ? curr.items : []).filter(function (id, i, a) { return id !== 'estampita' && a.indexOf(id) === i; });
        if (usable.length) {
          w.appendChild(el('p', 'tp-dock__ask', 'Puedes usar un objeto antes de tirar'));
          var ri = el('div', 'tp-items');
          usable.forEach(function (id) {
            var it = pub.items.filter(function (x) { return x.id === id; })[0];
            var b = btn(it.name, 'btn-secondary tp-item-btn', function () { send('item', id); });
            b.title = it.text;
            ri.appendChild(b);
          });
          w.appendChild(ri);
        }
        w.appendChild(btn(curr && curr.double ? 'Tirar dos dados' : 'Tirar el dado', 'btn-primary btn-large tp-roll', function () { send('roll'); }));
      } else if (pub.phase === 'choose') {
        w.appendChild(el('p', 'tp-dock__ask', 'El atajo cuesta 5 soles, pero te salta la parte de arriba.'));
        var r2 = row();
        r2.appendChild(btn('Seguir el camino', 'btn-secondary', function () { send('shortcut', false); }));
        r2.appendChild(btn('Tomar atajo', 'btn-primary', function () { send('shortcut', true); }));
      } else if (pub.phase === 'buy') {
        var r3 = row();
        r3.appendChild(btn('Ahora no', 'btn-secondary', function () { send('buy', false); }));
        r3.appendChild(btn('Comprar por 20 S/', 'btn-primary', function () { send('buy', true); }, 'glass'));
      } else if (pub.phase === 'landed') {
        w.appendChild(btn('Siguiente turno', 'btn-primary btn-large', function () { send('next'); }));
      } else if (pub.phase === 'final') {
        w.appendChild(btn('A darle', 'btn-primary btn-large', function () { send('continue'); }));
      } else if (pub.phase === 'mission') {
        if (pub.offline && !offlineReveal) {
          w.appendChild(el('p', 'tp-dock__ask', 'Pasa el celular a ' + pub.current + ' y que nadie más mire.'));
          w.appendChild(btn('Ver mi misión', 'btn-primary btn-large', function () { offlineReveal = true; renderHost(); }, 'eye'));
        } else {
          if (priv && priv.mission) {
            var card = el('div', 'tp-mission tp-mission--dock');
            card.appendChild(el('p', 'tp-mission__label', 'Tu misión secreta: ' + priv.mission.name));
            card.appendChild(el('p', 'tp-mission__text', priv.mission.text));
            card.appendChild(el('p', 'tp-mission__reward', 'Premio: ' + priv.mission.reward + '. ' + (priv.mission.vote ? 'Al empezar tu próximo turno el grupo vota si la cumpliste.' : 'Se revisa sola.')));
            w.appendChild(card);
          }
          w.appendChild(btn('Listo, ya la memoricé', 'btn-primary btn-large', function () { offlineReveal = false; send('mission-ok'); }, 'eye-off'));
        }
      } else if (pub.phase === 'claim') {
        w.appendChild(el('p', 'tp-dock__ask', 'Si dices que sí, el grupo vota si te cree.'));
        var r4 = row();
        r4.appendChild(btn('No la cumplí', 'btn-secondary', function () { send('claim', false); }));
        r4.appendChild(btn('Sí, la cumplí', 'btn-primary', function () { send('claim', true); }, 'check'));
      } else if (pub.phase === 'shop') {
        w.appendChild(el('p', 'tp-dock__ask', (who ? who + ' tiene ' : 'Tienes ') + 'S/ ' + curr.soles + ' y ' + curr.items.length + ' de 3 objetos'));
        var shop = el('div', 'tp-shop');
        pub.items.forEach(function (it) {
          var b = el('button', 'tp-shop__item');
          b.type = 'button';
          var cant = curr.soles < it.price ? 'No te alcanza' : curr.items.length >= 3 ? 'Ya tienes 3' : '';
          b.disabled = !!cant;
          var top = el('span', 'tp-shop__top');
          top.appendChild(el('span', 'tp-shop__name', it.name));
          top.appendChild(el('span', 'tp-shop__price', 'S/ ' + it.price));
          b.appendChild(top);
          b.appendChild(el('span', 'tp-shop__text', cant || it.text));
          b.addEventListener('click', function () { send('shop-buy', it.id); });
          shop.appendChild(b);
        });
        w.appendChild(shop);
        w.appendChild(btn('Salir de la bodega', 'btn-primary', function () { send('shop-leave'); }));
      } else if (pub.phase === 'target' || pub.phase === 'duel-pick') {
        w.appendChild(el('p', 'tp-dock__ask', pub.phase === 'duel-pick' ? '¿A quién retas?' : '¿A quién se lo aplicas?'));
        var tg = el('div', 'tp-targets');
        pub.players.filter(function (q) { return q.name !== pub.current; }).forEach(function (q) {
          var b = el('button', 'tp-target');
          b.type = 'button';
          b.style.setProperty('--tc', TOKENS[q.token].color);
          b.appendChild(tokenImg(q.token, 'tp-target__token'));
          b.appendChild(el('span', 'tp-target__name', q.name));
          b.appendChild(el('span', 'tp-target__meta', 'S/ ' + q.soles + ', ' + q.vasos + (q.vasos === 1 ? ' vaso' : ' vasos')));
          b.addEventListener('click', function () { send(pub.phase === 'target' ? 'target' : 'duel-pick', q.name); });
          tg.appendChild(b);
        });
        w.appendChild(tg);
        if (pub.phase === 'target') w.appendChild(btn('Mejor lo guardo', 'btn-secondary tp-btn-small', function () { send('target-cancel'); }));
      } else {
        waitMsg('Mira el tablero.');
      }
      return w;
    }));
    root.appendChild(dock);
  }

  /* ==========================================================================
     ARRANQUE
     ========================================================================== */
  function renderHost() {
    var root = document.getElementById('tp-root');
    if (!root || !game) return;
    var me = mp() && mp().isHost() ? mp().myName() : null;
    var actor = function (a, v) { handle(isOffline() ? (game.players[game.turn || 0] || {}).name : me, a, v); };
    var priv = isOffline() ? (game.phase === 'mission' ? privateFor(current().name) : null) : (me ? privateFor(me) : null);
    render(root, publicState(), me, priv, actor, { isHost: true });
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
    privateFor: privateFor,
    render: render,
    refresh: renderHost,
    isActive: function () { return !!game; },
    _debug: function () { return game; }
  };
  window.TinkiOnline = window.TinkiOnline || {};
  window.TinkiOnline['screen-tinki'] = window.TinkiParty;
})();
