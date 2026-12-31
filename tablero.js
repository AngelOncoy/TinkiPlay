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

  var BOARDS = window.TINKI_BOARDS, BOARD = BOARDS.peru;
  function useBoard(id) { BOARD = BOARDS[id] || BOARDS.peru; }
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
  var MAX_PLAYERS = 8;     // fichas en el tablero
  var MAX_PEOPLE = 16;     // con parejas
  var START_SOLES = 10;
  var VASO_PRICE = 20;
  var SHORTCUT_PRICE = 5;
  var STEP_MS = 320;
  var SHOW_DIE_MS = 900; // se ve el número antes de avanzar
  var ROLL_MS = 750;

  var TYPE_NAMES = {
    salida: 'la salida', azul: 'una casilla azul', roja: 'una casilla roja', evento: 'un evento',
    mision: 'una misión', duelo: 'un duelo', tienda: 'la bodega', rata: 'la casilla de la rata', ruleta: 'la ruleta loca', metro: 'el Metropolitano', cajero: 'el cajero'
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

  // De 9 a 16 personas se juega en parejas (según el orden de asiento).
  // Si sobra una persona, el último equipo queda de tres.
  function makeTeams(names) {
    if (names.length <= MAX_PLAYERS) return names.map(function (n) { return [n]; });
    var teams = [];
    for (var i = 0; i < names.length; i += 2) teams.push(names.slice(i, i + 2));
    if (teams[teams.length - 1].length === 1) teams[teams.length - 2] = teams[teams.length - 2].concat(teams.pop());
    return teams;
  }

  function newLobby(names) {
    clearTimers();
    var teams = makeTeams(names);
    game = {
      phase: 'lobby',
      board: BOARD.id,
      rounds: 12,
      pairs: teams.some(function (t) { return t.length > 1; }),
      people: names.slice(),
      players: teams.map(function (members, i) { return { name: joinNames(members), members: members, token: i % TOKENS.length }; }),
      log: 'Elige tu ficha y el anfitrión empieza la partida.'
    };
  }
  // Quiénes están ahora en la sala (o en la lista, si es un solo celular)
  function peopleNow() {
    if (isOffline()) return T().state.players.slice();
    var online = onlineNames();
    return T().state.players.filter(function (n) { return online.indexOf(n) !== -1; });
  }
  // Alguien llegó a media partida: entra sin reiniciar. Sale de la salida con
  // los soles promedio y los vasos del que menos tiene, para que pelee igual.
  function admit() {
    if (!game || game.phase === 'over') return false;
    var fresh = peopleNow().filter(function (n) { return !teamOf(n); }), said = [];
    if (!fresh.length || game.people.length + fresh.length > MAX_PEOPLE) return false;
    var lobby = game.phase === 'lobby';
    if (lobby && game.players.length + fresh.length > MAX_PLAYERS) { // ya son muchos: se rearman las parejas
      var rounds = game.rounds;
      newLobby(peopleNow());
      game.rounds = rounds;
      return changed();
    }
    fresh.forEach(function (n) {
      if (game.players.length < MAX_PLAYERS && !game.pairs) {
        var used = game.players.map(function (q) { return q.token; }), token = 0;
        while (used.indexOf(token) !== -1) token++;
        var p = { name: n, members: [n], token: token };
        if (!lobby) {
          var sum = game.players.reduce(function (s, q) { return s + q.soles; }, 0);
          enter(p, Math.max(START_SOLES, Math.round(sum / game.players.length)), Math.min.apply(null, game.players.map(function (q) { return q.vasos; })));
        }
        game.players.push(p);
        said.push(n + ' entra a la partida' + (lobby ? '.' : ' con ' + soles(p.soles) + '.'));
      } else { // no quedan fichas: se suma a la que tiene menos gente
        var t = game.players.slice().sort(function (a, b) { return (a.members || [a.name]).length - (b.members || [b.name]).length; })[0];
        t.members = (t.members || [t.name]).concat(n);
        game.pairs = true;
        said.push(n + ' juega con ' + t.name + '.');
      }
    });
    game.people = peopleNow();
    if (T().toast) T().toast(said.join(' '));
    return changed();
  }
  function enter(p, money, vasos) {
    p.node = 'L0'; p.soles = money; p.vasos = vasos; p.sorbos = 0;
    p.rojas = 0; p.azules = 0; p.double = false;
    p.items = []; p.mission = null; p.missionsDone = 0; p.duelsWon = 0;
    p.roundSorbos = 0; p.roundSoles = money;
  }

  // Ficha (o pareja) a la que pertenece una persona
  function teamOf(person) {
    if (!game || !game.players) return person;
    for (var i = 0; i < game.players.length; i++) {
      var p = game.players[i];
      if (p.name === person || (p.members && p.members.indexOf(person) !== -1)) return p.name;
    }
    return null;
  }

  function start() {
    useBoard(game.board);
    game.players.forEach(function (p) { enter(p, START_SOLES, 0); });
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
    game.log = '¡Empieza la partida! Tablero: ' + BOARD.name + '. Todos salen con ' + soles(START_SOLES) + '. El vaso cuesta ' + soles(VASO_PRICE) + '.';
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
        later(step, SHOW_DIE_MS);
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
    } else if (t === 'metro') {
      return metro(p);
    } else if (t === 'cajero') {
      return cajero(p);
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
    var t = byName(claimant);
    var mem = t && t.members ? t.members : [claimant];
    return onlineNames().filter(function (n) { return mem.indexOf(n) === -1; });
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
    if (!game.vote || teamOf(name) === game.vote.name) return false;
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
    var beatFirst = first() === q;
    var kind = pick(DUEL_GAMES);
    if (kind === 'dados') {
      game.duel = { a: p.name, b: q.name, rolls: {}, beatFirst: beatFirst };
      game.phase = 'duel';
      game.event = 'Duelo de dados';
      game.log = '¡Duelo entre ' + p.name + ' y ' + q.name + '! Cada uno tira su dado.';
      return changed();
    }
    startMinigame(kind, [p.name, q.name], { beatFirst: beatFirst });
    return true;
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

  /* ==========================================================================
     MINIJUEGOS (fin de ronda y duelos)
     ========================================================================== */
  var DUEL_GAMES = ['dados', 'cronometro', 'trabalenguas'];
  var ROUND_GAMES = ['tutifruti', 'carta', 'papa', 'elegido', 'dedo', 'mimica'];
  var MG_INFO = {
    tutifruti: { name: 'Tutifruti', rules: 'Sale una letra y 5 categorías. Escribe una palabra por categoría que empiece con esa letra. El primero que termina toca ¡Basta! y los demás tienen 10 segundos. 2 soles por palabra válida y 5 si nadie más la puso. El que menos junta toma.' },
    carta: { name: 'Carta tapada', rules: 'Cada uno recibe una carta tapada. Al revelar, la más alta gana 10 soles y la más baja toma.' },
    papa: { name: 'Papa caliente', rules: 'Sale una categoría. Digan una palabra y pasen el celular del tablero. Al que le explota toma y pierde 5 soles.' },
    elegido: { name: 'El elegido', rules: 'Sale una pregunta. Todos votan quién es el más probable. El más votado toma y los que votaron con la mayoría ganan 3 soles.' },
    dedo: { name: 'Dedo rápido', rules: 'Cuando la pantalla se ponga dorada, toca lo más rápido que puedas. El primero gana 8 soles y el último toma. Si tocas antes, tomas.' },
    mimica: { name: 'Mímica', rules: 'Alguien recibe una película o canción en secreto y la actúa sin hablar en 60 segundos. Si alguien adivina, los dos ganan 6 soles; si nadie adivina, el actor toma.' },
    cronometro: { name: 'Para el cronómetro', rules: 'Cada uno inicia el cronómetro y lo para lo más cerca posible de 10 segundos, sin ver el tiempo. Gana el más cercano.' },
    trabalenguas: { name: 'Trabalenguas', rules: 'Los dos dicen el trabalenguas en voz alta, una vez cada uno. El resto decide quién lo dijo mejor.' }
  };
  var TUTI_CATEGORIES = ['Nombre', 'País o ciudad', 'Fruta o comida', 'Marca', 'Animal', 'Cosa de casa', 'Jerga peruana', 'Cantante', 'Profesión', 'Algo de la fiesta'];
  var TUTI_LETTERS = 'ABCDEFGLMNOPRSTV'.split('');
  var MIMICA = ['Asu mare', 'La teta asustada', 'Misa de gallo', 'Chabuca Granda', 'Contigo Perú', 'Toro mata', 'Ojos así', 'Despacito', 'Titanic', 'El Rey León', 'Harry Potter', 'Spider-Man', 'Bohemian Rhapsody', 'La Bamba', 'El Chavo del 8', 'Al fondo hay sitio', 'Mujer Maravilla', 'Coco', 'Toy Story', 'Shrek', 'El cóndor pasa', 'Rata de dos patas', 'Cumbia de los pajaritos', 'Bad Bunny bailando'];
  var TRABALENGUAS = ['Tres tristes tigres tragaban trigo en un trigal.', 'Pablito clavó un clavito en la calva de un calvito.', 'El perro de San Roque no tiene rabo porque Ramón Ramírez se lo ha cortado.', 'Erre con erre cigarro, erre con erre barril, rápido ruedan los carros cargados de azúcar del ferrocarril.', 'Si Pancha plancha con cuatro planchas, ¿con cuántas planchas plancha Pancha?', 'Compadre, cómprame un coco; compadre, coco no compro, que el que poco coco come poco coco compra.', 'Cuando cuentes cuentos, cuenta cuántos cuentos cuentas.', 'Pepe Pecas pica papas con un pico.'];
  var CARD_NAMES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  /* --- Celulares compartidos --- */
  // Con quién comparte celular cada ficha: [[Ana, Caro], [Beto]]
  function byPhone() {
    var groups = {};
    game.players.forEach(function (p) {
      var mem = p.members || [p.name], own = mem.filter(function (n) { return mp().phoneOf(n) === n; })[0];
      var phone = own || mp().phoneOf(mem[0]);
      var key = own ? p.name : phone && teamOf(phone) || p.name;
      (groups[key] = groups[key] || []).push(p.name);
    });
    return Object.keys(groups).map(function (k) { return groups[k]; });
  }
  // Los de reflejos necesitan un celular por ficha: quienes comparten van en dupla
  function isRealtime(id) { return id === 'dedo' || id === 'tutifruti' || !!(window.TinkiMg.games[id] || {}).online; }

  function pickRoundGame() {
    // No se repite ninguno hasta que hayan salido todos
    var used = game.mgUsed = game.mgUsed || [];
    var all = ROUND_GAMES.concat(window.TinkiMg.available(game.players.length, isOffline()));
    if (!isOffline()) {
      var phones = byPhone().length;
      all = all.filter(function (id) { return !isRealtime(id) || phones >= ((window.TinkiMg.games[id] || {}).min || 2); });
    }
    if (all.every(function (id) { return used.indexOf(id) !== -1 || id === game.lastMg; })) used.length = 0;
    var pool = all.filter(function (id) {
      if (id === game.lastMg || used.indexOf(id) !== -1) return false;
      if (id === 'dedo' && isOffline()) return false; // necesita un celular por persona
      if (id === 'elegido' && typeof MAS_PROBABLE_STATEMENTS === 'undefined') return false;
      return true;
    });
    if (!pool.length) { used.length = 0; pool = all.filter(function (x) { return x !== game.lastMg && x !== 'dedo'; }); }
    var id = pick(pool);
    used.push(id);
    game.lastMg = id;
    return id;
  }

  function startMinigame(id, participants, duelInfo) {
    var info = MG_INFO[id] || window.TinkiMg.games[id], duos = null;
    if (!duelInfo && !isOffline() && isRealtime(id)) {
      participants = byPhone().map(function (group) {
        var one = group[game.round % group.length]; // se turnan el celular entre rondas
        if (group.length > 1) { duos = duos || {}; duos[one] = group.filter(function (n) { return n !== one; }); }
        return one;
      });
    }
    game.mg = { id: id, name: info.name, rules: info.rules, step: 'intro', players: participants, duel: duelInfo, duos: duos, data: {}, remaining: null };
    game.pre = snapshotStats();
    game.phase = 'mg';
    game.event = info.name;
    game.log = duelInfo ? '¡Duelo entre ' + participants[0] + ' y ' + participants[1] + '! Se juega ' + info.name + '.' : 'Fin de la ronda ' + game.round + ': minijuego para todos.';
    changed();
  }

  function mgTick(seconds, onEnd) {
    var mg = game.mg;
    mg.remaining = seconds;
    var token = mg.timerToken = Math.random();
    (function tick() {
      if (!game.mg || game.mg.timerToken !== token) return;
      changed();
      if (mg.remaining <= 0) { onEnd(); return; }
      later(function () { if (!game.mg || game.mg.timerToken !== token) return; mg.remaining--; tick(); }, 1000);
    })();
  }

  // Los minijuegos 3D (mg-*.js): cuenta 3-2-1 y el juego se maneja solo
  function mgPlay3d(mg) {
    var g = window.TinkiMg.games[mg.id];
    var a = window.TinkiMg.api({
      mg: mg, offline: isOffline(), changed: changed, finish: mgFinish,
      // Fichas que juegan una tras otra en el mismo celular: necesitan más tiempo
      hands: isOffline() ? 1 : Math.max.apply(null, byPhone().map(function (g) { return g.length; })),
      alive: function () { return !!game && game.mg === mg; },
      online: function (n) { return isOffline() || isOnlineTeam(byName(n)); },
      members: function (n) { return byName(n).members || [n]; }
    });
    Object.defineProperty(mg, 'api', { value: a, configurable: true }); // no viaja ni se guarda
    mg.step = 'ready';
    g.setup(a);
    mgTick(3, function () {
      mg.remaining = null;
      mg.step = 'play';
      mg.t0 = performance.now();
      a.publish();
      g.start(a);
    });
  }

  function mgPlay() {
    var mg = game.mg, d = mg.data;
    if (window.TinkiMg.games[mg.id]) return mgPlay3d(mg);
    mg.step = 'play';
    if (mg.id === 'tutifruti') {
      d.letter = pick(TUTI_LETTERS);
      d.cats = TUTI_CATEGORIES.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 5);
      d.answers = {};
      if (isOffline()) { mgTick(60, function () { mg.step = 'pick'; mg.remaining = null; changed(); }); return; }
      d.basta = null;
      return changed();
    }
    if (mg.id === 'carta') {
      d.cards = {};
      var deck = []; for (var i = 0; i < 13; i++) deck.push(i, i, i, i);
      deck.sort(function () { return Math.random() - 0.5; });
      mg.players.forEach(function (n) { d.cards[n] = deck.pop(); });
      mgTick(3, function () { mg.step = 'reveal'; mg.remaining = null; mgCartaResult(); });
      return;
    }
    if (mg.id === 'papa') {
      d.category = typeof PAPA_CATEGORIES !== 'undefined' ? pick(PAPA_CATEGORIES) : 'Platos peruanos';
      var total = 15000 + Math.random() * 30000;
      later(function () {
        if (!game.mg || game.mg.id !== 'papa' || mg.step !== 'play') return;
        mg.step = 'pick';
        if (navigator.vibrate) navigator.vibrate([250, 80, 400]);
        changed();
      }, total);
      return changed();
    }
    if (mg.id === 'elegido') {
      d.question = pick(MAS_PROBABLE_STATEMENTS);
      d.votes = {};
      return changed();
    }
    if (mg.id === 'dedo') {
      d.taps = []; d.early = [];
      d.go = false;
      later(function () {
        if (!game.mg || game.mg.id !== 'dedo' || mg.step !== 'play') return;
        d.go = true;
        changed();
        later(function () { if (game.mg && game.mg.id === 'dedo' && mg.step === 'play') mgDedoResult(); }, 4000);
      }, 2000 + Math.random() * 4000);
      return changed();
    }
    if (mg.id === 'mimica') {
      d.actor = pick(mg.players);
      d.word = pick(MIMICA);
      d.seen = false;
      return changed();
    }
    if (mg.id === 'cronometro') {
      d.times = {};
      return changed();
    }
    if (mg.id === 'trabalenguas') {
      d.text = pick(TRABALENGUAS);
      return changed();
    }
  }

  // Cierra el minijuego: aplica soles y tragos y sigue con la ronda o el duelo
  function mgFinish(text, effects) {
    var mg = game.mg;
    Object.keys(mg.duos || {}).forEach(function (one) { // la dupla cobra y toma igual
      var with_ = mg.duos[one];
      ['soles', 'drinks'].forEach(function (k) {
        (effects[k] || []).slice().forEach(function (e) { if (e[0] === one) with_.forEach(function (n) { effects[k].push([n, e[1]]); }); });
      });
      text += ' A ' + joinNames(with_) + ' le' + (with_.length > 1 ? 's' : '') + ' toca lo mismo que a ' + one + '.';
    });
    (effects.soles || []).forEach(function (e) { var q = byName(e[0]); if (q) q.soles = Math.max(0, q.soles + e[1]); });
    var drank = [];
    (effects.drinks || []).forEach(function (e) { var q = byName(e[0]); if (q && drink(q, e[1])) drank.push(q.name); });
    if (effects.drinks && effects.drinks.length && !drank.length && game.effects.leySeca) text += ' (Ley Seca: nadie toma.)';
    mg.step = 'result';
    mg.result = text;
    game.deltas = computeDeltas();
    game.log = text;
    changed();
  }

  function mgContinue() {
    var mg = game.mg;
    game.mg = null;
    if (mg.duel) {
      var text = mg.result;
      if (mg.winner) {
        var w = byName(mg.winner);
        w.duelsWon++;
        text += checkAutoMission(w, 'duel', { beatFirst: mg.winner === mg.players[0] ? mg.duel.beatFirst : false });
      }
      game.pre = mg.pre || game.pre;
      return endLanding(text);
    }
    closeRound(mg.result);
  }

  // Duelo: el que pierde paga 5 soles y toma
  function duelOutcome(winner, loser, detail) {
    var l = byName(loser);
    var pay = Math.min(5, l.soles);
    game.mg.winner = winner;
    mgFinish(winner + ' gana el duelo' + (detail ? ' (' + detail + ')' : '') + '. ' + loser + ' le paga ' + soles(pay) + ' y toma 1 sorbo.',
      { soles: [[loser, -pay], [winner, pay]], drinks: [[loser, 1]] });
  }

  function mgCartaResult() {
    var d = game.mg.data, names = game.mg.players;
    var vals = names.map(function (n) { return d.cards[n]; });
    var hi = Math.max.apply(null, vals), lo = Math.min.apply(null, vals);
    var top = names.filter(function (n) { return d.cards[n] === hi; });
    var low = names.filter(function (n) { return d.cards[n] === lo; });
    if (hi === lo) return mgFinish('¡Todos sacaron ' + CARD_NAMES[hi] + '! Nadie gana; brindan todos.', {});
    mgFinish(joinNames(top) + ' saca' + (top.length > 1 ? 'n' : '') + ' la más alta (' + CARD_NAMES[hi] + ') y gana 10 soles. ' + joinNames(low) + ' saca' + (low.length > 1 ? 'n' : '') + ' la más baja (' + CARD_NAMES[lo] + ') y toma.',
      { soles: top.map(function (n) { return [n, 10]; }), drinks: low.map(function (n) { return [n, 1]; }) });
  }

  function mgDedoResult() {
    var d = game.mg.data, names = game.mg.players;
    var order = d.taps.filter(function (n) { return d.early.indexOf(n) === -1; });
    var missing = names.filter(function (n) { return order.indexOf(n) === -1 && d.early.indexOf(n) === -1; });
    var winner = order[0];
    var losers = d.early.concat(missing.length ? missing : (order.length > 1 ? [order[order.length - 1]] : []));
    var txt = (winner ? winner + ' fue el más rápido y gana 8 soles. ' : 'Nadie tocó a tiempo. ') +
      (d.early.length ? joinNames(d.early) + ' tocó antes de tiempo. ' : '') +
      (losers.length ? joinNames(losers) + ' toma' + (losers.length > 1 ? 'n' : '') + '.' : '');
    mgFinish(txt.trim(), { soles: winner ? [[winner, 8]] : [], drinks: losers.map(function (n) { return [n, 1]; }) });
  }

  function norm(w) {
    return String(w || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function mgTutiResult() {
    var d = game.mg.data, names = game.mg.players;
    var L = norm(d.letter);
    var points = {}, detail = [];
    names.forEach(function (n) { points[n] = 0; });
    d.cats.forEach(function (c, ci) {
      var words = {};
      names.forEach(function (n) {
        var w = norm((d.answers[n] || [])[ci]);
        if (w.length >= 2 && w.charAt(0) === L) words[n] = w;
      });
      names.forEach(function (n) {
        if (!words[n]) return;
        var same = Object.keys(words).filter(function (m) { return words[m] === words[n]; }).length;
        points[n] += same > 1 ? 2 : 5;
      });
    });
    var min = Math.min.apply(null, names.map(function (n) { return points[n]; }));
    var losers = names.filter(function (n) { return points[n] === min; });
    names.forEach(function (n) { detail.push(n + ' ' + points[n]); });
    mgFinish('Puntos: ' + detail.join(', ') + '. Cada punto es un sol. ' + joinNames(losers) + ' junt' + (losers.length > 1 ? 'aron' : 'ó') + ' menos y toma' + (losers.length > 1 ? 'n' : '') + '.',
      { soles: names.map(function (n) { return [n, points[n]]; }), drinks: losers.map(function (n) { return [n, 1]; }) });
  }

  function mgElegidoResult() {
    var d = game.mg.data, names = game.mg.players;
    var count = {};
    names.forEach(function (n) { count[n] = 0; });
    Object.keys(d.votes).forEach(function (v) { if (count[d.votes[v]] !== undefined) count[d.votes[v]]++; });
    var max = Math.max.apply(null, names.map(function (n) { return count[n]; }));
    if (max === 0) return mgFinish('Nadie votó. Toman todos por tímidos.', { drinks: names.map(function (n) { return [n, 1]; }) });
    var chosen = names.filter(function (n) { return count[n] === max; });
    var withMajority = Object.keys(d.votes).filter(function (v) { return chosen.indexOf(d.votes[v]) !== -1; }).map(function (v) { return teamOf(v); }).filter(Boolean);
    withMajority = withMajority.filter(function (n, i, a) { return a.indexOf(n) === i; });
    mgFinish('El grupo eligió a ' + joinNames(chosen) + ' (' + max + (max === 1 ? ' voto' : ' votos') + '): toma' + (chosen.length > 1 ? 'n' : '') + '.' + (withMajority.length ? ' ' + joinNames(withMajority) + ' votó con la mayoría y gana 3 soles.' : ''),
      { soles: withMajority.map(function (n) { return [n, 3]; }), drinks: chosen.map(function (n) { return [n, 1]; }) });
  }

  function mgCronoResult() {
    var d = game.mg.data, a = game.mg.players[0], b = game.mg.players[1];
    var da = Math.abs(d.times[a] - 10000), db = Math.abs(d.times[b] - 10000);
    var fmt = function (ms) { return (ms / 1000).toFixed(2).replace('.', ',') + ' s'; };
    if (da === db) { d.times = {}; game.log = '¡Empate exacto! Otra vez.'; return changed(); }
    var w = da < db ? a : b, l = w === a ? b : a;
    duelOutcome(w, l, w + ' paró en ' + fmt(d.times[w]) + ', ' + l + ' en ' + fmt(d.times[l]));
  }

  function mgHandle(name, action, value, host) {
    var mg = game.mg, d = mg.data;
    var team = teamOf(name);
    var inGame = function (n) { return mg.players.indexOf(n) !== -1; };
    if (action === 'mg-start' && mg.step === 'intro' && (host || (mg.duel && inGame(team)))) { mgPlay(); return true; }
    if (action === 'mg-act') {
      var who = isOffline() ? String(value && value.who) : team;
      return !!(mg.api && !mg.api.over && mg.step === 'play' && value && inGame(who) && window.TinkiMg.games[mg.id].act(mg.api, who, value));
    }
    if (action === 'mg-continue' && mg.step === 'result' && (host || (mg.duel && inGame(team)))) { mgContinue(); return true; }
    if (mg.step === 'play') {
      if (mg.id === 'tutifruti' && action === 'tuti-answers' && inGame(team) && !d.answers[team]) {
        d.answers[team] = (value || []).slice(0, 5).map(function (w) { return String(w || '').slice(0, 30); });
        if (!d.basta) {
          d.basta = team;
          game.log = '¡' + team + ' dijo basta! Los demás tienen 10 segundos.';
          mgTick(10, function () { later(mgTutiResult, 1500); });
        } else if (mg.players.every(function (n) { return d.answers[n]; })) { mg.timerToken = null; mgTutiResult(); }
        else changed();
        return true;
      }
      if (mg.id === 'elegido' && action === 'mg-vote' && inGame(String(value)) && !(name in d.votes)) {
        if (!isOffline()) {
          d.votes[name] = String(value);
          var need = onlineNames();
          if (need.every(function (n) { return n in d.votes; })) mgElegidoResult(); else changed();
          return true;
        }
        if (host) { d.votes.grupo = String(value); mgElegidoResult(); return true; }
      }
      if (mg.id === 'elegido' && action === 'mg-close' && host) { mgElegidoResult(); return true; }
      if (mg.id === 'dedo' && action === 'dedo-tap' && inGame(team)) {
        if (d.taps.indexOf(team) !== -1 || d.early.indexOf(team) !== -1) return false;
        if (!d.go) d.early.push(team); else d.taps.push(team);
        if (mg.players.every(function (n) { return d.taps.indexOf(n) !== -1 || d.early.indexOf(n) !== -1; })) mgDedoResult(); else changed();
        return true;
      }
      if (mg.id === 'mimica' && action === 'mimica-seen' && (team === d.actor || isOffline())) { d.seen = true; mgTick(60, function () { mg.step = 'pick'; mg.remaining = null; changed(); }); return true; }
      if (mg.id === 'mimica' && action === 'mimica-guessed' && host && d.seen) { mg.timerToken = null; mg.step = 'pick'; mg.remaining = null; return changed(); }
      if (mg.id === 'cronometro' && action === 'crono-time' && inGame(team) && !(team in d.times)) {
        d.times[team] = Math.max(0, Math.min(60000, +value || 0));
        if (mg.players.every(function (n) { return n in d.times; })) mgCronoResult(); else changed();
        return true;
      }
      if (mg.id === 'papa' && action === 'papa-boom-now' && host) { mg.step = 'pick'; return changed(); }
      if (mg.id === 'trabalenguas' && action === 'mg-winner' && host && inGame(String(value))) {
        var w = String(value), l = mg.players[0] === w ? mg.players[1] : mg.players[0];
        duelOutcome(w, l, 'lo dijo mejor según el grupo');
        return true;
      }
      if (mg.id === 'tutifruti' && isOffline()) {
        // sin sala: se juega en voz alta
      }
    }
    if (mg.step === 'pick' && host) {
      if (mg.id === 'papa' && action === 'mg-pick' && inGame(String(value))) {
        mgFinish('¡La papa le explotó a ' + value + '! Toma y pierde 5 soles.', { soles: [[String(value), -5]], drinks: [[String(value), 1]] });
        return true;
      }
      if (mg.id === 'mimica' && action === 'mg-pick') {
        var actor = d.actor;
        if (!value) mgFinish('Nadie adivinó "' + d.word + '". ' + actor + ' toma.', { drinks: [[actor, 1]] });
        else mgFinish(value + ' adivinó "' + d.word + '". ' + actor + ' y ' + value + ' ganan 6 soles.', { soles: [[actor, 6], [String(value), 6]] });
        return true;
      }
      if (mg.id === 'tutifruti' && action === 'mg-pick' && inGame(String(value && value.loser))) {
        var win = value.winner && inGame(String(value.winner)) ? String(value.winner) : null;
        mgFinish((win ? win + ' fue el mejor y gana 8 soles. ' : '') + value.loser + ' fue el peor y toma.', { soles: win ? [[win, 8]] : [], drinks: [[String(value.loser), 1]] });
        return true;
      }
    }
    return false;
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

  function spinThen(label, text, fn) {
    if (!fn) { fn = text; text = label + ' está girando…'; }
    game.phase = 'spinning';
    game.event = label;
    game.log = text;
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

  // El Metropolitano: viaje gratis a la siguiente estación
  function metro(p) {
    spinThen('El Metropolitano', p.name + ' sube al Metropolitano…', function () {
      do { p.node = nextNode(p.node); } while (nodeType(p.node) !== 'metro');
      endLanding(p.name + ' viaja gratis hasta la otra estación.');
    });
  }
  // El cajero: casi siempre da; a veces se traga la tarjeta
  function cajero(p) {
    spinThen('El cajero', p.name + ' mete su tarjeta en el cajero…', function () {
      if (rand(5) === 0) {
        var n = drink(p, 1);
        endLanding('El cajero se tragó la tarjeta de ' + p.name + ': no saca nada' + (n ? ' y toma ' + sorbos(n) + '.' : '.'));
        return;
      }
      var got = 2 + rand(7);
      p.soles += got;
      endLanding(p.name + ' saca ' + soles(got) + ' del cajero.');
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
    // Todos movieron: minijuego para todos y luego se cierra la ronda
    game.turn = 0;
    startMinigame(pickRoundGame(), game.players.map(function (q) { return q.name; }), null);
  }

  function closeRound(mgText) {
    game.turn = 0;
    game.round++;
    game.effects.horaLoca = false;
    game.effects.leySeca = false;
    game.effects.paro = game.effects.paroNext;
    game.effects.paroNext = false;
    var missionMsg = roundEndMissions();
    game.players.forEach(function (q) { q.roundSorbos = q.sorbos; q.roundSoles = q.soles; });
    if (game.round > game.rounds) return finish(missionMsg);
    var msg = (missionMsg ? missionMsg.trim() + ' ' : '') + 'Ronda ' + game.round + ' de ' + game.rounds + '.';
    if (game.round === game.finalAt && !game.final) {
      game.final = true;
      var l = last();
      l.soles += 10;
      l.double = true;
      game.phase = 'final';
      game.log = (missionMsg ? missionMsg.trim() + ' ' : '') + '¡Últimas 5 rondas! ' + l.name + ' va último: recibe 10 soles y tira dos dados en su próximo turno. Desde ahora las rojas valen doble.';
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
    game.log = (pre ? pre.trim() + ' ' : '') + '¡' + game.winner + ' gana con ' + r[0].vasos + (r[0].vasos === 1 ? ' vaso' : ' vasos') + '! ' +
      game.loser + ' quedó último: elige entre un fondo o el reto que decida ' + game.winner + '.';
    changed();
  }

  /* ---------------------------------------------------------------- acciones */
  function isOffline() { var m = mp(); return !m || !m.isHost(); }
  function onlineNames() {
    var m = mp();
    if (!m || !m.isHost()) return [];
    return m.people();
  }

  // ¿Puede `name` actuar en el turno de `p`?
  function isOnlineTeam(p) {
    var on = onlineNames();
    return (p.members || [p.name]).some(function (m) { return on.indexOf(m) !== -1; });
  }
  function canActFor(name, p) {
    if (isOffline()) return true;
    if (name === p.name || (p.members && p.members.indexOf(name) !== -1)) return true;
    return mp().isBoss(name) && !isOnlineTeam(p);
  }

  function handle(name, action, value) {
    if (!game) return false;
    var host = isOffline() || (mp() && mp().isBoss(name));

    if (game.phase === 'lobby') {
      if (action === 'token') {
        var who = byName(String(value && value.player || teamOf(name)));
        if (!who || !(host || (who.members || [who.name]).indexOf(name) !== -1)) return false;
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
      if (action === 'board' && host && BOARDS[value]) { game.board = value; useBoard(value); return changed(); }
      if (action === 'start' && host) { start(); return changed(); }
      return false;
    }

    if (action === 'restart' && host) { newLobby(peopleNow().length > 1 ? peopleNow() : game.people); return changed(); }
    if (game.phase === 'over') return false;
    if (game.phase === 'mg' && game.mg) return mgHandle(name, action, value, host);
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

  /* --- Partida guardada (sin sala): sobrevive a recargar o cerrar la app --- */
  var SAVE_KEY = 'tinkiplay_tinki_v1';
  var SAVE_HOURS = 12;
  var MOVING = ['rolling', 'moving', 'spinning'];
  function dropSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  function saveGame() {
    if (!game || !isOffline() || game.phase === 'lobby') return;
    if (game.phase === 'over') { dropSave(); return; }
    // A media animación o minijuego dependen temporizadores: vale el último momento estable
    if (MOVING.indexOf(game.phase) !== -1 || (game.phase === 'mg' && game.mg.step !== 'intro')) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ at: Date.now(), game: game })); } catch (e) {}
  }
  function savedGame(names) {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!s || Date.now() - s.at > SAVE_HOURS * 3600000) return null;
      return s.game.people.join('|') === names.join('|') ? s.game : null;
    } catch (e) { return null; }
  }

  function changed() {
    saveGame();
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
      board: game.board || 'peru',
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
      pairs: !!game.pairs,
      myTeam: null,
      host: isOffline() ? null : mp().captain(),
      tv: !isOffline() && mp().isTv(),
      bonuses: game.bonuses || [],
      winner: game.winner || null,
      vote: game.vote ? { name: game.vote.name, mission: game.vote.mission, text: game.vote.text, voted: Object.keys(game.vote.votes), need: voters(game.vote.name) } : null,
      duel: game.duel ? { a: game.duel.a, b: game.duel.b, rolls: game.duel.rolls } : null,
      target: game.target || null,
      items: ITEMS,
      deltas: game.deltas || [],
      mg: game.mg ? mgPublic() : null,
      players: game.players.map(function (p) {
        return {
          name: p.name, token: p.token, node: p.node || 'L0',
          soles: p.soles || 0, vasos: p.vasos || 0, sorbos: p.sorbos || 0,
          double: !!p.double,
          items: (p.items || []).slice(),
          hasMission: !!p.mission,
          members: p.members || [p.name],
          online: isOffline() || (p.members || [p.name]).some(function (m) { return online.indexOf(m) !== -1; })
        };
      })
    };
    pub.current = game.players[game.turn || 0] ? game.players[game.turn || 0].name : null;
    return pub;
  }

  function mgPublic() {
    var mg = game.mg, d = mg.data;
    var o = { id: mg.id, name: mg.name, rules: mg.rules, step: mg.step, players: mg.players, duel: !!mg.duel, remaining: mg.remaining, result: mg.result || null };
    if (mg.duos) o.duos = mg.duos;
    if (mg.x) o.x = mg.x;
    if (mg.id === 'tutifruti') { o.letter = d.letter; o.cats = d.cats; o.basta = d.basta || null; o.done = Object.keys(d.answers || {}); if (mg.step === 'result') o.answers = d.answers; }
    if (mg.id === 'carta') o.cards = mg.step === 'play' ? null : d.cards;
    if (mg.id === 'papa') o.category = d.category;
    if (mg.id === 'elegido') { o.question = d.question; o.voted = Object.keys(d.votes || {}); }
    if (mg.id === 'dedo') { o.go = !!d.go; o.tapped = (d.taps || []).concat(d.early || []); }
    if (mg.id === 'mimica') { o.actor = d.actor; o.seen = !!d.seen; if (mg.step === 'result') o.word = d.word; }
    if (mg.id === 'cronometro') o.timed = Object.keys(d.times || {});
    if (mg.id === 'trabalenguas') o.text = d.text;
    return o;
  }

  // Lo que solo ve cada jugador: su misión secreta y, en mímica, la palabra
  function privateFor(name) {
    if (!game || !game.players) return null;
    var out = {};
    var p = byName(teamOf(name) || name);
    if (p && p.mission) {
      var m = missionById(p.mission.id);
      out.mission = { name: m.name, text: m.text, reward: rewardText(m.reward), vote: m.check === 'vote' };
    }
    if (game.mg && game.mg.id === 'mimica' && game.mg.data.actor === (teamOf(name) || name)) out.word = game.mg.data.word;
    return out.mission || out.word ? out : null;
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
    ['metro', 'Metropolitano', 'Te lleva gratis a la otra estación'],
    ['cajero', 'Cajero', 'Sacas de 2 a 8 soles, o se traga tu tarjeta y tomas'],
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

  // El tablero 3D (tablero3d.js) y, mientras carga o si no se puede, el 2D
  function renderBoard(pub, tv) {
    var in3d = window.Tinki3D && window.Tinki3D.view(pub, { tv: tv });
    return in3d || renderFlatBoard(pub);
  }
  function renderFlatBoard(pub) {
    var board = el('div', 'tp-board');
    var bg = el('img', 'tp-board__bg');
    bg.src = BOARD.art;
    bg.alt = 'Tablero ' + BOARD.name;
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
    var center = el('div', 'tp-center tp-center--' + BOARD.id + (centerDice ? ' has-dice' : ''));
    if (centerDice) {
      var dice = el('div', 'tp-dice' + (pub.phase === 'rolling' ? ' is-rolling' : ''));
      pub.die.forEach(function (v) { dice.appendChild(dieFace(v)); });
      center.appendChild(dice);
      if (pub.phase !== 'rolling') {
        var sum = pub.die.reduce(function (x, y) { return x + y; }, 0);
        center.appendChild(el('span', 'tp-center__steps', sum === 1 ? 'Avanza 1 casilla' : 'Avanza ' + sum + ' casillas'));
      }
    } else {
      center.appendChild(el('span', 'tp-center__title', BOARD.name));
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
      var c = el('div', 'tp-hud__p' + (isTurn ? ' is-turn' : '') + (p.name === me ? ' is-me' : '') + (p.online ? '' : ' is-off'));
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
    var here = ['vaso', 'atajo'].concat(BOARD.loop.map(function (c) { return c.t; }));
    TYPE_LEGEND.forEach(function (t) {
      if (here.indexOf(t[0]) === -1) return;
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

  function teamFor(pub, person) {
    for (var i = 0; i < pub.players.length; i++) if ((pub.players[i].members || [pub.players[i].name]).indexOf(person) !== -1) return pub.players[i].name;
    return null;
  }

  /* -------------------------------------------------------------- minijuegos */
  var mgLocal = { key: null, reveal: false, cronoStart: null, cronoWho: null, sentTuti: false, best: null };
  function mgLocalFor(pub) {
    var k = pub.mg.id + '|' + pub.round + '|' + pub.mg.players.join(',');
    if (mgLocal.key !== k) mgLocal = { key: k, reveal: false, cronoStart: null, cronoWho: null, sentTuti: false, best: null };
    return mgLocal;
  }

  function renderMinigame(root, dock, pub, me, myTeam, priv, send, host, kept, opts) {
    var mg = pub.mg;
    var L = mgLocalFor(pub);
    L.tv = root.classList.contains('tp--tv');
    var inGame = mg.players.indexOf(myTeam) !== -1 || pub.offline;
    var boss = host || (mg.duel && mg.players.indexOf(myTeam) !== -1); // quién avanza el minijuego
    var tokenOf = function (n) { var q = pub.players.filter(function (x) { return x.name === n; })[0]; return q ? q.token : 0; };

    var panel = el('section', 'tp-mg tp-mg--' + mg.id + (mg.step === 'result' ? ' is-result' : ''));
    var head = el('div', 'tp-mg__head');
    head.appendChild(el('span', 'tp-mg__kind', mg.duel ? 'Duelo' : 'Minijuego de la ronda'));
    head.appendChild(el('h2', 'tp-mg__name', mg.name));
    panel.appendChild(head);
    if (mg.duel) {
      var vs = el('div', 'tp-mg__vs');
      mg.players.forEach(function (n, i) {
        var side = el('span', 'tp-mg__duelist');
        side.appendChild(tokenImg(tokenOf(n), 'tp-mg__vs-token'));
        side.appendChild(el('span', '', n));
        vs.appendChild(side);
        if (i === 0) vs.appendChild(el('span', 'tp-duel__vs', 'VS'));
      });
      panel.appendChild(vs);
    }
    var body = el('div', 'tp-mg__body');
    panel.appendChild(body);
    var big = function (t, cls) { body.appendChild(el('p', 'tp-mg__big ' + (cls || ''), t)); };
    var line = function (t) { body.appendChild(el('p', 'tp-mg__text', t)); };
    var timer = function () { if (mg.remaining !== null && mg.remaining !== undefined) body.appendChild(el('p', 'tp-mg__timer' + (mg.remaining <= 3 ? ' is-low' : ''), mg.remaining + ' s')); };

    if (mg.step === 'intro') {
      line(mg.rules);
      Object.keys(mg.duos || {}).forEach(function (n) { line(n + ' juega también por ' + joinNames(mg.duos[n]) + ': comparten celular.'); });
    } else if (mg.step === 'result') {
      body.appendChild(el('p', 'tp-mg__result', mg.result));
      if (pub.deltas.length) body.appendChild(deltaChips(pub.deltas));
      if (mg.id === 'tutifruti' && mg.answers) {
        var tbl = el('div', 'tp-tuti-res');
        Object.keys(mg.answers).forEach(function (n) {
          tbl.appendChild(el('p', '', n + ': ' + mg.answers[n].filter(Boolean).join(', ')));
        });
        body.appendChild(tbl);
      }
      if (mg.id === 'mimica' && mg.word) line('La palabra era: ' + mg.word);
    } else if (mg.id === 'tutifruti') {
      big(mg.letter, 'tp-mg__letter');
      line(mg.cats ? mg.cats.join(', ') : '');
      if (mg.basta) line('¡' + mg.basta + ' dijo basta!');
      timer();
      if (pub.offline && mg.step === 'play') line('Cada uno dice o anota sus palabras. Al terminar el tiempo, el grupo elige al mejor y al peor.');
    } else if (mg.id === 'carta') {
      if (!mg.cards) { line('Repartiendo cartas tapadas…'); timer(); }
      else {
        var grid = el('div', 'tp-cards');
        mg.players.forEach(function (n) {
          var c = el('div', 'tp-card');
          c.appendChild(el('span', 'tp-card__v', CARD_NAMES[mg.cards[n]]));
          c.appendChild(el('span', 'tp-card__n', n));
          grid.appendChild(c);
        });
        body.appendChild(grid);
      }
    } else if (mg.id === 'papa') {
      big(mg.category, 'tp-mg__cat');
      if (mg.step === 'play') line(pub.offline || (host && !L.tv) ? 'Di una palabra de la categoría y pasa este celular. ¡Va a explotar en cualquier momento!' : 'La papa está en el celular de ' + (pub.host || 'el anfitrión') + '. Cuando te llegue, di una palabra y pásalo.');
      else big('¡Explotó!', 'tp-mg__boom');
    } else if (mg.id === 'elegido') {
      big(mg.question, 'tp-mg__question');
      if (!pub.offline) line(mg.voted.length + ' votos');
    } else if (mg.id === 'dedo') {
      var tapped = mg.tapped.indexOf(myTeam) !== -1;
      var pad = el('button', 'tp-tap' + (mg.go ? ' is-go' : ''), mg.step !== 'play' ? '' : tapped ? 'Listo' : mg.go ? '¡YA!' : 'Espera…');
      pad.type = 'button';
      pad.disabled = !inGame || tapped || mg.step !== 'play';
      pad.addEventListener('pointerdown', function () { send('dedo-tap'); });
      body.appendChild(pad);
      line(mg.tapped.length + ' de ' + mg.players.length + ' tocaron');
    } else if (mg.id === 'mimica') {
      line(mg.actor + ' actúa sin hablar.');
      var actorMe = mg.actor === myTeam;
      var showWord = (actorMe && !pub.offline && priv && priv.word) || (pub.offline && L.reveal && priv && priv.word);
      if (showWord && !mg.seen) big(priv.word, 'tp-mg__cat');
      if (showWord && mg.seen && actorMe) big(priv.word, 'tp-mg__cat');
      timer();
    } else if (mg.id === 'cronometro') {
      line('Inicia y para lo más cerca posible de 10 segundos. El tiempo no se ve.');
      line('Ya pararon: ' + (mg.timed.length ? mg.timed.join(', ') : 'nadie'));
    } else if (mg.id === 'trabalenguas') {
      big('«' + mg.text + '»', 'tp-mg__question');
      line('Lo dicen los dos, uno después del otro. El grupo elige quién lo dijo mejor.');
    }
    root.appendChild(panel);

    // ---------- barra de acción del minijuego
    var key = 'mgdock:' + JSON.stringify([mg.id, mg.step, mg.players, mg.basta, mg.voted, mg.go, mg.tapped, mg.seen, mg.timed, myTeam, host, L.reveal, L.cronoWho, L.best, priv && priv.word ? 1 : 0, mg.step === 'play' && mg.id === 'tutifruti' ? 'x' : mg.remaining]);
    dock.appendChild(stable(kept, key, function () {
      var w = el('div', 'tp-dock__inner');
      var row = function () { var r = el('div', 'tp-dock__row'); w.appendChild(r); return r; };
      var wait = function (t) { w.appendChild(el('p', 'tp-dock__wait', t)); };
      var chooser = function (label, names, onPick, extra) {
        w.appendChild(el('p', 'tp-dock__ask', label));
        var g = el('div', 'tp-targets');
        names.forEach(function (n) {
          var b = el('button', 'tp-target');
          b.type = 'button';
          b.appendChild(tokenImg(tokenOf(n), 'tp-target__token'));
          b.appendChild(el('span', 'tp-target__name', n));
          b.addEventListener('click', function () { onPick(n); });
          g.appendChild(b);
        });
        w.appendChild(g);
        if (extra) w.appendChild(extra);
      };

      if (mg.step === 'intro') {
        if (boss) w.appendChild(btn('Empezar', 'btn-primary btn-large', function () { send('mg-start'); }));
        else wait('Esperando a que empiece.');
        return w;
      }
      if (mg.step === 'result') {
        if (boss) w.appendChild(btn(mg.duel ? 'Seguir' : 'Siguiente ronda', 'btn-primary btn-large', function () { send('mg-continue'); }));
        else wait('Esperando al anfitrión.');
        return w;
      }

      if (mg.id === 'tutifruti') {
        if (pub.offline) {
          if (mg.step === 'pick') {
            if (!L.best) chooser('¿Quién fue el mejor?', mg.players, function (n) { L.best = n; renderHost(); }, btn('Nadie destacó', 'btn-secondary tp-btn-small', function () { L.best = '-'; renderHost(); }));
            else chooser('¿Quién fue el peor? Ese toma.', mg.players, function (n) { send('mg-pick', { winner: L.best === '-' ? null : L.best, loser: n }); });
          } else wait('Digan sus palabras en voz alta.');
          return w;
        }
        var done = mg.done.indexOf(myTeam) !== -1;
        if (!inGame) { wait('Están jugando.'); return w; }
        if (done) { wait('Listo. Esperando a los demás.'); return w; }
        var form = el('form', 'tp-tuti');
        mg.cats.forEach(function (c) {
          var lab = el('label', 'tp-tuti__row');
          lab.appendChild(el('span', '', c));
          var inp = el('input');
          inp.type = 'text'; inp.maxLength = 30; inp.autocomplete = 'off'; inp.autocapitalize = 'words';
          inp.placeholder = mg.letter + '…';
          lab.appendChild(inp);
          form.appendChild(lab);
        });
        var submit = function () {
          if (L.sentTuti) return;
          L.sentTuti = true;
          send('tuti-answers', Array.prototype.map.call(form.querySelectorAll('input'), function (i) { return i.value; }));
        };
        form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
        form.appendChild(btn(mg.basta ? 'Enviar mis palabras' : '¡Basta!', 'btn-primary btn-large', submit));
        w.appendChild(form);
        w._tutiSubmit = submit;
        return w;
      }
      if (mg.id === 'carta') { wait(mg.cards ? '' : 'Mira las cartas…'); return w; }
      if (mg.id === 'papa') {
        if (mg.step === 'pick') {
          if (host) chooser('¿Quién tenía la papa cuando explotó?', mg.players, function (n) { send('mg-pick', n); });
          else wait('El anfitrión marca a quién le explotó.');
        } else wait(host && !L.tv ? 'Pasa el celular rápido.' : 'Cuando te llegue el celular, di una palabra.');
        return w;
      }
      if (mg.id === 'elegido') {
        var others = mg.players;
        if (pub.offline) chooser('Señalen todos a la vez. ¿A quién eligió el grupo?', others, function (n) { send('mg-vote', n); });
        else if (mg.voted.indexOf(me) === -1) chooser('¿Quién es el más probable?', others, function (n) { send('mg-vote', n); });
        else wait('Ya votaste.');
        if (host && !pub.offline) w.appendChild(btn('Cerrar votación', 'btn-secondary tp-btn-small', function () { send('mg-close'); }));
        return w;
      }
      if (mg.id === 'dedo') { wait(inGame ? 'Toca el cuadro cuando se ponga dorado.' : 'Mira la pantalla.'); return w; }
      if (mg.id === 'mimica') {
        var actorMe = mg.actor === myTeam;
        if (mg.step === 'pick') {
          if (host) chooser('¿Quién adivinó?', mg.players.filter(function (n) { return n !== mg.actor; }), function (n) { send('mg-pick', n); }, btn('Nadie adivinó', 'btn-secondary', function () { send('mg-pick', null); }));
          else wait('El anfitrión marca quién adivinó.');
          return w;
        }
        if (!mg.seen) {
          if (pub.offline) {
            if (!L.reveal) { w.appendChild(el('p', 'tp-dock__ask', 'Pasa el celular a ' + mg.actor + ' y que nadie más mire.')); w.appendChild(btn('Ver la palabra', 'btn-primary btn-large', function () { L.reveal = true; renderHost(); }, 'eye')); }
            else w.appendChild(btn('Empezar 60 segundos', 'btn-primary btn-large', function () { L.reveal = false; send('mimica-seen'); }));
          } else if (actorMe) w.appendChild(btn('Ya la vi: empezar 60 segundos', 'btn-primary btn-large', function () { send('mimica-seen'); }));
          else wait(mg.actor + ' está viendo su palabra.');
          return w;
        }
        if (host) w.appendChild(btn('¡Adivinaron!', 'btn-primary btn-large', function () { send('mimica-guessed'); }));
        else wait(actorMe ? '¡Actúa!' : 'Adivina y grítalo.');
        return w;
      }
      if (mg.id === 'cronometro') {
        var pending = mg.players.filter(function (n) { return mg.timed.indexOf(n) === -1; });
        var mineCan = pub.offline ? pending : pending.filter(function (n) { return n === myTeam || (host && !pub.players.filter(function (x) { return x.name === n; })[0].online); });
        if (!mineCan.length) { wait('Esperando al otro.'); return w; }
        var who = L.cronoWho && mineCan.indexOf(L.cronoWho) !== -1 ? L.cronoWho : mineCan[0];
        if (L.cronoStart && L.cronoWho === who) {
          w.appendChild(el('p', 'tp-dock__ask', who + ': cuenta en tu cabeza…'));
          w.appendChild(btn('Parar', 'btn-danger btn-large tp-crono', function () {
            var ms = Math.round(performance.now() - L.cronoStart);
            L.cronoStart = null; L.cronoWho = null;
            send('crono-time', ms);
          }));
        } else {
          w.appendChild(el('p', 'tp-dock__ask', pub.offline || who !== myTeam ? 'Turno de ' + who : 'Tu turno'));
          w.appendChild(btn('Iniciar cronómetro', 'btn-primary btn-large tp-crono', function () { L.cronoStart = performance.now(); L.cronoWho = who; if (game) renderHost(); else { var r = document.getElementById('g-game'); if (r) render(r, pub, me, priv, send, opts); } }));
        }
        return w;
      }
      if (mg.id === 'trabalenguas') {
        if (host) chooser('¿Quién lo dijo mejor?', mg.players, function (n) { send('mg-winner', n); });
        else wait('El grupo decide y el anfitrión lo marca.');
        return w;
      }
      return w;
    }));
    root.appendChild(dock);

    // Tutifruti: si se acaba el tiempo, se mandan las palabras escritas
    if (mg.id === 'tutifruti' && mg.step === 'play' && mg.basta && mg.remaining === 0 && !pub.offline && inGame && mg.done.indexOf(myTeam) === -1) {
      var inner = dock.querySelector('.tp-dock__inner');
      if (inner && inner._tutiSubmit) inner._tutiSubmit();
    }
  }

  var lastRender = null; // para redibujar cuando el 3D termina de cargar
  document.addEventListener('tinki:3d', function () { if (lastRender && lastRender[0].isConnected) render.apply(null, lastRender); });

  function render(root, pub, me, priv, send, opts) {
    opts = opts || {};
    lastRender = [root, pub, me, priv, send, opts];
    if (pub) useBoard(pub.board);
    T().sound.tinki(pub, !!pub && !!mp() && mp().seats().some(function (n) { return teamFor(pub, n) === pub.current; }));
    // Minijuego 3D en curso: la pantalla ya está armada, solo se actualiza
    var is3d = pub && pub.phase === 'mg' && !!window.TinkiMg.games[pub.mg.id];
    var inPlay = is3d && ['ready', 'play', 'end'].indexOf(pub.mg.step) !== -1;
    if (root._live) {
      if (inPlay && root._live.key === window.TinkiMg.keyOf(pub) && root._live.el.isConnected) { root._live.update(pub); return; }
      root._live.destroy();
      root._live = null;
    }
    var myTeam = pub ? teamFor(pub, me) : null;
    var kept = collectKept(root);
    root.innerHTML = '';
    root.classList.add('tp-root');
    if (!pub) { root.appendChild(el('p', 'status-text', 'Esperando a que empiece Tinki Party…')); return; }
    var host = opts.isHost || pub.offline;
    root.classList.toggle('tp--tv', !!opts.tv);              // la pantalla grande
    var remote = !!pub.tv && !opts.tv;                      // un celular que hace de control
    root.classList.toggle('tp--remote', remote);
    root.classList.toggle('is-playing', pub.phase !== 'lobby');
    root.classList.toggle('is-live', inPlay);
    if (!remote && window.Tinki3D) window.Tinki3D.load(pub.board); // se adelanta mientras eligen ficha
    var dock = el('div', 'tp-dock');

    /* ---------------- Sala de espera ---------------- */
    if (pub.phase === 'lobby') {
      root.appendChild(el('h2', 'tp-title', 'Elige tu ficha'));
      root.appendChild(el('p', 'tp-lead', (pub.pairs ? 'Son muchos: se juega en parejas, una ficha por pareja. ' : '') + (host ? 'Toca una ficha para cambiarla.' : 'Toca tu ficha para cambiarla.')));
      root.appendChild(stable(kept, 'lobby:' + pub.players.map(function (p) { return p.name + p.token; }).join(',') + '|' + host, function () {
        var grid = el('div', 'tp-lobby');
        pub.players.forEach(function (p) {
          var isMine = p.name === myTeam;
          var mine = isMine || host;
          var b = el('button', 'tp-lobby__card' + (isMine && !pub.offline ? ' is-me' : ''));
          b.type = 'button';
          b.disabled = !mine;
          b.style.setProperty('--tc', TOKENS[p.token].color);
          b.appendChild(tokenImg(p.token));
          b.appendChild(el('span', 'tp-lobby__name', p.name + (isMine && !pub.offline ? ' (tú)' : '')));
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
        dock.appendChild(stable(kept, 'lobby-dock:' + pub.rounds + pub.board, function () {
          var w = el('div', 'tp-dock__inner');
          var maps = el('div', 'tp-boards');
          maps.setAttribute('role', 'radiogroup');
          maps.setAttribute('aria-label', 'Tablero');
          Object.keys(BOARDS).forEach(function (id) {
            var on = pub.board === id, c = el('button', 'tp-boards__opt' + (on ? ' is-on' : '')), pic = el('img', '');
            c.type = 'button';
            c.setAttribute('role', 'radio');
            c.setAttribute('aria-checked', on ? 'true' : 'false');
            pic.src = BOARDS[id].art; pic.alt = '';
            c.appendChild(pic);
            c.appendChild(el('span', '', BOARDS[id].name));
            c.addEventListener('click', function () { send('board', id); });
            maps.appendChild(c);
          });
          w.appendChild(maps);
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
        dock.appendChild(el('p', 'tp-dock__wait', 'Tablero: ' + BOARD.name + '. El anfitrión empieza la partida.'));
      }
      root.appendChild(dock);
      return;
    }

    /* ---------------- Partida ---------------- */
    var curr = pub.players.filter(function (p) { return p.name === pub.current; })[0];
    var mine = pub.offline || pub.current === myTeam || (host && curr && !curr.online);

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
    if (opts.tv) bar.appendChild(el('span', 'tp-tag', 'Sala ' + document.getElementById('mp-room-code').textContent));
    root.appendChild(bar);

    if (pub.phase !== 'over') {
      root.appendChild(renderHud(pub, myTeam));
      if (pub.phase === 'mg' && pub.mg) {
        if (inPlay) {
          root._live = window.TinkiMg.live({ pub: pub, me: myTeam, tv: opts.tv, remote: remote, send: send });
          root.appendChild(root._live.el);
          window.scrollTo(0, 0);
          return;
        }
        // de fondo: el tablero, o la escena del minijuego que se acaba de jugar
        if (opts.tv) root.appendChild((is3d && pub.mg.x && window.Tinki3D && window.Tinki3D.stage(pub.mg, pub, { tv: true })) || renderBoard(pub, true));
        renderMinigame(root, dock, pub, me, myTeam, priv, send, host, kept, opts);
        return;
      }
      if (!remote) root.appendChild(renderBoard(pub, opts.tv));
    } else if (opts.tv) root.appendChild(renderBoard(pub, true));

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
      var meTurn = pub.offline || pub.current === myTeam;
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
          } else if (myTeam === pub.vote.name) waitMsg('Los demás están votando.');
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
          side.appendChild(el('span', 'tp-duel__name', n === myTeam && !pub.offline ? 'Tú' : n));
          var r = pub.duel.rolls[n];
          if (r) side.appendChild(dieFace(r));
          else if (pub.offline || n === myTeam || (host && !pl.online)) side.appendChild(btn(pub.offline || n !== myTeam ? 'Tira ' + n : 'Tirar', 'btn-primary', function () { send('duel-roll', n); }));
          else side.appendChild(el('span', 'tp-die tp-die--wait', '?'));
          duel.appendChild(side);
          if (i === 0) duel.appendChild(el('span', 'tp-duel__vs', 'VS'));
        });
        w.appendChild(duel);
        return w;
      }
      if (!mine) {
        waitMsg(['rolling', 'moving', 'spinning'].indexOf(pub.phase) !== -1 ? (remote ? 'Mira la tele.' : 'Mira el tablero.') : 'Le toca a ' + pub.current + '. Espera tu turno.');
        return w;
      }
      var who = pub.offline || pub.current !== myTeam ? pub.current : '';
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
        waitMsg(remote ? 'Mira la tele.' : 'Mira el tablero.');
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
    if (!isOffline()) {
      mp().play('screen-tinki', root, function (me, pub, send, covered) {
        render(root, pub, me, covered ? null : privateFor(me), send, { isHost: true, tv: mp().isTv() });
      });
      return;
    }
    var actor = function (a, v) { handle((game.players[game.turn || 0] || {}).name, a, v); };
    var priv;
    if (game.phase === 'mission') priv = privateFor(current().name);
    else if (game.phase === 'mg' && game.mg && game.mg.id === 'mimica') priv = { word: game.mg.data.word };
    else priv = null;
    render(root, publicState(), null, priv, actor, { isHost: true, tv: false });
  }

  // Quiénes tienen algo que hacer ahora (asientos.js)
  function needs(pub) {
    if (pub.phase === 'lobby' || pub.phase === 'over') return [];
    if (pub.phase === 'vote' && pub.vote) return pub.vote.need.filter(function (n) { return pub.vote.voted.indexOf(n) === -1; });
    var teams = [pub.current], mg = pub.phase === 'mg' && pub.mg;
    var left = function (done) { return mg.players.filter(function (n) { return done.indexOf(n) === -1; }); };
    if (pub.phase === 'duel' && pub.duel) teams = [pub.duel.a, pub.duel.b].filter(function (n) { return !(n in pub.duel.rolls); });
    else if (mg) {
      if (mg.step === 'result') return [];
      if (mg.id === 'elegido' && mg.step === 'play') {
        return [].concat.apply([], pub.players.map(function (p) { return p.members; })).filter(function (n) { return mg.voted.indexOf(n) === -1; });
      }
      teams = mg.step !== 'play' ? mg.players
        : mg.id === 'mimica' ? [mg.actor]
        : mg.id === 'cronometro' ? left(mg.timed)
        : mg.id === 'chela' ? left(Object.keys(mg.x.fills))
        : mg.id === 'cuesta' && mg.x.phase === 'ask' ? left(mg.x.done)
        : mg.id === 'torre' ? [mg.x.turn] : mg.players;
    }
    return [].concat.apply([], pub.players.filter(function (p) { return teams.indexOf(p.name) !== -1; }).map(function (p) { return p.members; }));
  }
  function secret(pub, name) {
    var team = teamFor(pub, name), mg = pub.phase === 'mg' && pub.mg;
    return (pub.phase === 'mission' && team === pub.current) || !!(mg && mg.id === 'mimica' && mg.step === 'play' && !mg.seen && mg.actor === team);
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

  function showResume(saved, names) {
    var root = document.getElementById('tp-root');
    root.innerHTML = '';
    var box = el('div', 'mp-box');
    box.appendChild(el('p', 'mp-box__title', 'Tienen una partida a medias'));
    box.appendChild(el('p', 'mp-box__text', 'Ronda ' + Math.min(saved.round, saved.rounds) + ' de ' + saved.rounds + '. Le toca a ' + saved.players[saved.turn].name + '.'));
    box.appendChild(btn('Continuar', 'btn-primary btn-large', function () { game = saved; useBoard(game.board); changed(); }));
    box.appendChild(btn('Empezar otra', 'btn-secondary btn-large', function () { dropSave(); newLobby(names); changed(); }));
    root.appendChild(box);
  }

  var preloaded = false;
  function preload() {
    if (preloaded) return;
    preloaded = true;
    TOKENS.forEach(function (t) { var i = new Image(); i.src = '/tablero/fichas/' + t.id + '.svg'; });
    Object.keys(BOARDS).map(function (id) { return BOARDS[id].art; }).concat('/tablero/vaso.svg').forEach(function (src) { var i = new Image(); i.src = src; });
  }

  function open() {
    preload();
    T().showScreen('screen-tinki');
    var names = peopleNow();
    if (names.length < 2) {
      clearTimers(); game = null;
      showNotice('Faltan jugadores', 'Tinki Party se juega con 2 a 8 jugadores. Agrega más en la pantalla de jugadores.', 'Ver jugadores');
      return;
    }
    if (names.length > MAX_PEOPLE) {
      clearTimers(); game = null;
      showNotice('Máximo 16 personas', 'Tinki Party es para 2 a 16 personas: hasta 8 se juega solo y de 9 a 16 en parejas, una ficha por pareja.', 'Ver jugadores');
      return;
    }
    var saved = !game && isOffline() ? savedGame(names) : null;
    if (saved) { showResume(saved, names); return; }
    // Una partida a medias se retoma y los que llegaron se suman
    var same = game && game.phase !== 'over' && names.some(function (n) { return teamOf(n); });
    if (!same) newLobby(names);
    else if (game.phase === 'lobby' && names.length < game.people.length) newLobby(names); // alguien se fue antes de empezar
    else if (admit()) return;
    changed();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var grid = document.getElementById('game-grid');
    if (grid) grid.addEventListener('click', function (e) {
      var card = e.target.closest('.game-card');
      if (card && card.getAttribute('data-game') === 'tinki-party') open();
    });
  });

  window.TinkiMg.join = joinNames;
  window.TinkiParty = {
    title: 'Tinki Party',
    tokens: TOKENS,
    open: open,
    handle: handle,
    publicState: publicState,
    privateFor: privateFor,
    render: render,
    refresh: renderHost,
    admit: admit,
    needs: needs,
    secret: secret,
    isActive: function () { return !!game; },
    _debug: function () { return game; },
    _play: function (id) { startMinigame(id, game.players.map(function (p) { return p.name; }), null); } // para probar uno en particular
  };
  window.TinkiOnline = window.TinkiOnline || {};
  window.TinkiOnline['screen-tinki'] = window.TinkiParty;
})();
