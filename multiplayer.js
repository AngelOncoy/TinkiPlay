// ============================================================
// Multijugador local con salas por QR (PeerJS / WebRTC)
//
// - El celular del ANFITRIÓN es la sala: corre el juego normal
//   (script.js) y es la única fuente de verdad.
// - Cada INVITADO se conecta directo al anfitrión. Recibe una
//   "foto" del estado (snapshot) cada vez que algo cambia y envía
//   sus acciones (sacar carta, votar, confesar...).
// - El servidor público gratuito de PeerJS solo se usa para que
//   los celulares se encuentren; los datos van entre celulares.
// - Si no se crea ninguna sala, la app funciona igual que antes.
// ============================================================
(function () {
  'use strict';

  var R = window.TinkiPlay;
  if (!R) return;

  var PEER_PREFIX = 'tinkiplay-sala-';
  var CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I/L
  var NAME_KEY = 'tinkiplay_mp_name';
  var TOKEN_KEY = 'tinkiplay_mp_token';
  var HOST_SESSION = 'tinkiplay_mp_host';
  var GUEST_SESSION = 'tinkiplay_mp_guest';
  var TV_NAME = 'La tele';
  var OFFLINE_PLAYERS = 'tinkiplay_offline_players'; // lista de un solo celular, guardada mientras hay sala
  // Opciones de PeerJS (por defecto el servidor público gratuito; se puede
  // sobreescribir con window.TINKI_PEER_OPTS para pruebas locales)
  var PEER_OPTS = window.TINKI_PEER_OPTS || {};

  var mp = {
    role: null,          // null | 'host' | 'guest'
    tv: false,           // el anfitrión es una tele: muestra el juego pero no juega (tele.js)
    peer: null,
    code: null,
    myName: null,
    // anfitrión
    conns: {},           // nombre -> DataConnection
    tokens: {},          // nombre -> token del celular (para reconectar)
    mates: {},           // quien juega sin celular -> dueño del celular que usa
    votes: {},           // votante -> nombre votado
    confess: {},         // nombre -> true ("yo sí lo hice")
    revealed: false,
    stmtKey: null,
    lastJson: null,
    syncTimer: null,
    // invitado
    hostConn: null,
    everConnected: false,
    retryTimer: null,
    snap: null,
    extraKey: null,
    actionsKey: null,
    resultKey: null,
    wakeLock: null
  };

  function $(id) { return document.getElementById(id); }
  // Juegos online registrados por pantalla (tinkuno.js, carta-party.js…)
  function onlineGame(screen) { return (window.TinkiOnline || {})[screen] || null; }
  function icon(name) { return R.icon ? R.icon(name) : ''; }
  function isHidden(id) { var el = $(id); return !el || el.classList.contains('hidden'); }
  function txt(id) { var el = $(id); return el ? el.textContent.trim() : ''; }
  function show(el, on) { (typeof el === 'string' ? $(el) : el).classList.toggle('hidden', !on); }
  function activeScreen() { var s = document.querySelector('.screen.active'); return s ? s.id : null; }

  function store(kind, key, value) {
    try {
      var st = kind === 'session' ? sessionStorage : localStorage;
      if (value === null) st.removeItem(key); else st.setItem(key, JSON.stringify(value));
    } catch (e) { /* sin almacenamiento */ }
  }
  function recall(kind, key) {
    try {
      var st = kind === 'session' ? sessionStorage : localStorage;
      var raw = st.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function cleanName(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 18); }
  function normCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); }
  function genCode() {
    // La M queda para las salas de minijuegos (minijuegos.html): así "Unirme" sabe a dónde ir
    var c = CODE_CHARS.replace('M', '').charAt(Math.floor(Math.random() * (CODE_CHARS.length - 1)));
    for (var i = 1; i < 5; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return c;
  }
  function roomUrl(code) { return location.origin + '/?sala=' + code; }
  function myToken() {
    var t = recall('local', TOKEN_KEY);
    if (!t) { t = Math.random().toString(36).slice(2) + Date.now().toString(36); store('local', TOKEN_KEY, t); }
    return t;
  }
  function clearUrlParam() {
    if (location.search.indexOf('sala=') !== -1) history.replaceState(history.state, '', location.pathname);
  }

  // --- Carga diferida de librerías (solo si se usa el multijugador) ---
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('No se pudo cargar ' + src)); };
      document.head.appendChild(s);
    });
  }
  // Con Supabase configurado las salas pasan por internet; si no, PeerJS
  function viaSupabase() { var c = window.TINKI_SUPABASE; return !!(c && c.url && c.key); }
  function PeerClass() { return viaSupabase() ? window.TinkiSupabasePeer : window.Peer; }
  function loadPeer() {
    if (PeerClass()) return Promise.resolve();
    return loadScript(viaSupabase() ? '/supabase-transport.js' : '/vendor/peerjs.min.js');
  }
  function loadQR() { return window.qrcode ? Promise.resolve() : loadScript('/vendor/qrcode.js'); }

  // --- Mantener la pantalla encendida mientras hay sala ---
  function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator && !mp.wakeLock) {
        navigator.wakeLock.request('screen').then(function (lock) {
          mp.wakeLock = lock;
          lock.addEventListener('release', function () { mp.wakeLock = null; });
        }).catch(function () {});
      } else if (!on && mp.wakeLock) {
        mp.wakeLock.release();
        mp.wakeLock = null;
      }
    } catch (e) { /* no soportado */ }
  }
  setInterval(function () {
    if (mp.role === 'host') {
      var names = Object.keys(mp.conns);
      Promise.all(names.map(function (n) { return readLink(mp.conns[n]); })).then(function (infos) {
        var changed = false;
        names.forEach(function (n, i) {
          var c = mp.conns[n]; if (!c || !infos[i]) return;
          if (!c._link || c._link.type !== infos[i].type) changed = true;
          c._link = infos[i];
        });
        if (changed) R.renderPlayers();
      });
    } else if (mp.role === 'guest' && mp.stage === 'done' && mp.hostConn && mp.hostConn.open) {
      readLink(mp.hostConn).then(function (info) { if (info) { mp.link = info; showLink(); } });
    }
  }, 10000);

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && mp.role) keepAwake(true);
  });

  /* --- Tipo de conexión (WebRTC getStats) --- */
  var LINK_TEXT = {
    local: 'Conexión directa por WiFi',
    internet: 'Conexión directa por internet',
    relay: 'Conexión por servidor, más lenta',
    server: 'Conectado por internet'
  };
  function readLink(conn) {
    if (conn && conn.viaServer) return Promise.resolve({ type: 'server', rtt: null });
    var pc = conn && conn.peerConnection;
    if (!pc || !pc.getStats) return Promise.resolve(null);
    return pc.getStats().then(function (stats) {
      var pair = null;
      stats.forEach(function (r) {
        if (r.type === 'transport' && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId);
      });
      if (!pair) stats.forEach(function (r) {
        if (!pair && r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r;
      });
      if (!pair) return null;
      var lc = stats.get(pair.localCandidateId), rc = stats.get(pair.remoteCandidateId);
      var types = [lc && lc.candidateType, rc && rc.candidateType];
      var type = types.indexOf('relay') !== -1 ? 'relay'
        : types.indexOf('srflx') === -1 ? 'local' : 'internet'; // sin srflx, no salió de la red
      var rtt = typeof pair.currentRoundTripTime === 'number' ? Math.round(pair.currentRoundTripTime * 1000) : null;
      return { type: type, rtt: rtt };
    }).catch(function () { return null; });
  }
  // Reintenta unos segundos: las estadísticas tardan un momento en aparecer
  function measureLink(conn, tries) {
    tries = tries || 0;
    return readLink(conn).then(function (info) {
      if (info || tries >= 8) return info;
      return new Promise(function (res) { setTimeout(res, 400); }).then(function () { return measureLink(conn, tries + 1); });
    });
  }
  function linkText(info) {
    if (!info) return 'Conectado';
    return LINK_TEXT[info.type] + (info.rtt !== null ? ' (' + info.rtt + ' ms)' : '');
  }

  /* ==========================================================================
     ANFITRIÓN
     ========================================================================== */
  function openHostForm() {
    show('mp-box', false);
    show('mp-host-form', true);
    var input = $('input-mp-host-name');
    input.value = recall('local', NAME_KEY) || '';
    input.focus();
  }

  // Modo tele: la sala la abre la pantalla grande, que no cuenta como jugador
  function createTv(code) { createRoom(TV_NAME, code, true); }

  function createRoom(name, code, tv) {
    name = cleanName(name);
    if (!name) { $('input-mp-host-name').focus(); return; }
    if (!tv) store('local', NAME_KEY, name);
    mp.role = 'host';
    mp.myName = name;
    mp.tv = !!tv;

    // Sala online: los jugadores entran por QR. Se guarda la lista de un solo
    // celular y la sala empieza solo con el anfitrión (al recargar se conserva).
    var restoring = !!code;
    mp.mates = restoring ? (recall('session', HOST_SESSION) || {}).mates || {} : {};
    if (!restoring) {
      store('local', OFFLINE_PLAYERS, R.state.players.slice());
      R.setPlayers(tv ? [] : [name]);
    } else if (!tv && R.state.players.indexOf(name) === -1) {
      R.addPlayer(name);
    }
    setRoomMode(true);

    show('mp-host-form', false);
    show('mp-box', false);
    show('mp-room', true);
    setHostStatus('connecting');

    Promise.all([loadPeer(), loadQR()])
      .then(function () { startHostPeer(code || genCode(), 0); })
      .catch(function () { setHostStatus('error', 'No se pudo cargar el modo multijugador. Revisa tu internet.'); });
  }

  function startHostPeer(code, attempt) {
    mp.code = code;
    $('mp-room-code').textContent = code;
    var Transport = PeerClass();
    var peer = new Transport(PEER_PREFIX + code, PEER_OPTS);
    mp.peer = peer;

    peer.on('open', function () {
      if (mp.peer !== peer) return;
      renderQR(code);
      setHostStatus('online');
      keepAwake(true);
      saveRoom();
      teleRefresh();
    });
    peer.on('connection', onGuestConnection);
    peer.on('disconnected', function () {
      if (mp.role !== 'host' || mp.peer !== peer || peer.destroyed) return;
      setHostStatus('reconnecting');
      setTimeout(function () { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500);
    });
    peer.on('error', function (err) {
      if (mp.peer !== peer) return;
      if (err.type === 'unavailable-id' && attempt < 3) {
        peer.destroy();
        startHostPeer(genCode(), attempt + 1);
      } else if (err.type === 'browser-incompatible') {
        setHostStatus('error', 'Tu navegador no soporta el modo multijugador.');
      } else if (/network|server-error|socket-error|socket-closed/.test(err.type)) {
        setHostStatus('reconnecting');
      } else {
        console.warn('[Sala]', err.type, err);
      }
    });
  }

  function saveRoom() { store('session', HOST_SESSION, { code: mp.code, name: mp.myName, tv: mp.tv, mates: mp.mates }); }

  function renderQR(code, el) {
    el = el || $('mp-qr');
    try {
      var qr = window.qrcode(0, 'H');
      qr.addData(roomUrl(code));
      qr.make();
      el.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } catch (e) {
      el.textContent = roomUrl(code);
    }
  }
  function shareRoom(button) {
    if (!mp.code) return;
    var url = roomUrl(mp.code);
    if (navigator.share) {
      navigator.share({ title: 'TinkiPlay', text: 'Únete a mi sala de TinkiPlay', url: url }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function () { button.textContent = '¡Link copiado!'; });
    }
  }

  function setHostStatus(kind, msg) {
    var dot = $('mp-host-dot');
    dot.className = 'mp-dot mp-dot--' + (kind === 'online' ? 'on' : kind === 'error' ? 'off' : 'wait');
    var n = Object.keys(mp.conns).length;
    var text = {
      connecting: 'Creando sala…',
      reconnecting: 'Reconectando con el servidor de salas…',
      online: n === 0 ? 'Sala abierta, esperando celulares' : (n === 1 ? '1 celular conectado' : n + ' celulares conectados'),
      error: msg || 'Algo falló'
    }[kind];
    $('mp-room-status').textContent = text;
    mp.hostStatus = kind;
  }
  function refreshHostCount() { if (mp.role === 'host' && mp.hostStatus === 'online') setHostStatus('online'); }

  function closeRoom() {
    Object.keys(mp.conns).forEach(function (n) {
      try { mp.conns[n].send({ t: 'kick', reason: 'El anfitrión cerró la sala' }); } catch (e) {}
    });
    var peer = mp.peer;
    setTimeout(function () { try { peer && peer.destroy(); } catch (e) {} }, 300);
    resetMp();
    store('session', HOST_SESSION, null);
    if (window.TinkiWifi) window.TinkiWifi.clear();
    show('mp-room', false);
    show('mp-box', true);
    show('mp-live', false);
    setRoomMode(false);
    var offline = recall('local', OFFLINE_PLAYERS);
    store('local', OFFLINE_PLAYERS, null);
    if (Array.isArray(offline)) R.setPlayers(offline);
    else R.renderPlayers();
  }

  function setRoomMode(online) {
    document.body.classList.toggle('room-online', online);
    document.body.classList.toggle('is-tv', online && mp.tv);
    $('input-player-name').placeholder = online ? 'Alguien sin celular' : 'Nombre o apodo';
    R.renderPlayers();
  }

  function resetMp() {
    keepAwake(false);
    if (window.TinkiFrases) window.TinkiFrases.clearRoom();
    clearTimeout(mp.retryTimer);
    mp.role = null; mp.tv = false; mp.peer = null; mp.code = null; mp.myName = null;
    mp.conns = {}; mp.tokens = {}; mp.mates = {}; mp.as = null; mp.votes = {}; mp.confess = {};
    mp.revealed = false; mp.stmtKey = null; mp.lastJson = null;
    mp.hostConn = null; mp.everConnected = false; mp.retryTimer = null;
    mp.snap = null; mp.extraKey = null; mp.actionsKey = null;
    mp.stage = null; mp.link = null;
  }

  function uniqueName(base) {
    var players = R.state.players;
    for (var i = 2; i < 50; i++) {
      var candidate = base.slice(0, 15) + ' ' + i;
      if (players.indexOf(candidate) === -1 && !mp.conns[candidate]) return candidate;
    }
    return base.slice(0, 12) + ' ' + Date.now().toString().slice(-4);
  }

  /* --- Jugar sin celular: en el de otro --- */
  // En qué celular juega cada uno: el suyo, el que le prestan o ninguno (null)
  function phoneOf(name) {
    if (R.state.players.indexOf(name) === -1) return null;
    if (mp.conns[name] || (!mp.tv && name === mp.myName)) return name;
    if (mp.mates[name] === undefined) return null; // tenía celular y se desconectó
    var owner = mp.mates[name];
    return mp.conns[owner] || (!mp.tv && owner === mp.myName) ? owner : captain();
  }
  // Todos los que juegan en ese celular, primero su dueño
  function seatsOf(phone) {
    return [phone].concat(R.state.players.filter(function (n) { return n !== phone && phoneOf(n) === phone; }));
  }
  function borrowed() { return R.state.players.filter(function (n) { return !mp.conns[n] && n !== mp.myName && phoneOf(n); }); }
  function connected() { return Object.keys(mp.conns).concat(borrowed()); }

  function addMate(raw, owner) {
    var name = cleanName(raw);
    if (!name) return;
    if (name === mp.myName || mp.conns[name] || (mp.mates[name] !== undefined && R.state.players.indexOf(name) !== -1)) name = uniqueName(name);
    mp.mates[name] = owner;
    if (R.state.players.indexOf(name) === -1) R.addPlayer(name);
    lend(name, owner); // ya en la lista: entra también a la partida en curso
  }
  // owner: dueño del celular, o null si vuelve a esperar el suyo
  function lend(name, owner) {
    if (owner === null) delete mp.mates[name]; else mp.mates[name] = owner;
    saveRoom();
    R.renderPlayers();
    refreshOnline();
    scheduleSync();
  }

  function onGuestConnection(conn) {
    conn.on('data', function (msg) { handleGuestMsg(conn, msg); });
    conn.on('close', function () { dropConn(conn); });
    conn.on('error', function () { dropConn(conn); });
    // Pasó a enlace directo o volvió al servidor: se reenvía la última foto
    conn.on('path', function () {
      if (!conn._name || mp.conns[conn._name] !== conn) return;
      if (mp.lastJson && typeof mp.lastJson === 'object') delete mp.lastJson[conn._name];
      scheduleSync();
      measureLink(conn).then(function (info) { conn._link = info; if (mp.conns[conn._name] === conn) R.renderPlayers(); });
    });
  }

  function handleGuestMsg(conn, msg) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.t === 'hello') {
      var name = cleanName(msg.name);
      if (!name) { conn.send({ t: 'kick', reason: 'Nombre inválido' }); return; }
      var token = String(msg.token || '');
      var existing = mp.conns[name];

      if (existing && existing !== conn) {
        if (mp.tokens[name] === token) {
          try { existing.close(); } catch (e) {}  // el mismo celular volvió a entrar
        } else {
          name = uniqueName(name);                 // otra persona con el mismo nombre
        }
      } else if (mp.tv && name === mp.myName) name = uniqueName(name);
      conn._name = name;
      mp.conns[name] = conn;
      mp.tokens[name] = token;
      if (mp.mates[name] !== undefined) { delete mp.mates[name]; saveRoom(); } // ya juega en el suyo

      if (R.state.players.indexOf(name) === -1) {
        R.addPlayer(name);
        if (R.toast && !/^screen-(players|menu)$/.test(activeScreen())) R.toast(name + ' entró a la sala.');
      } else R.renderPlayers();

      conn.send({ t: 'welcome', name: name, code: mp.code });
      measureLink(conn).then(function (info) {
        conn._link = info;
        if (mp.conns[name] === conn) R.renderPlayers();
      });
      if (mp.lastJson && typeof mp.lastJson === 'object') delete mp.lastJson[name];
      conn.send({ t: 'snap', s: snapFor(buildSnap(), name) });
      refreshHostCount();
      refreshOnline();
      return;
    }

    if (!conn._name || mp.conns[conn._name] !== conn) return;
    if (msg.t === 'act') {
      var who = typeof msg.as === 'string' && !/^tv-/.test(msg.a) && phoneOf(msg.as) === conn._name ? msg.as : conn._name;
      handleAction(who, msg.a, msg.v);
    } else if (msg.t === 'mate') {
      if (msg.add) addMate(msg.add, conn._name);
      else if (mp.mates[msg.del] === conn._name && R.state.players.indexOf(msg.del) !== -1) {
        R.setPlayers(R.state.players.filter(function (n) { return n !== msg.del; }));
        scheduleSync();
      }
    }
    else if (msg.t === 'frases') window.TinkiFrases.fromGuest(conn._name, msg.list);
  }

  function dropConn(conn) {
    var name = conn._name;
    if (name && mp.conns[name] === conn) {
      delete mp.conns[name];
      R.renderPlayers();
      refreshHostCount();
      checkReveal();
      renderLive();
      refreshOnline();
      scheduleSync();
    }
  }

  function clickIfVisible(id) {
    var el = $(id);
    if (el && !el.classList.contains('hidden') && !el.disabled) el.click();
  }

  // Acciones que llegan desde el celular de un invitado
  function handleAction(name, action, value) {
    var st = R.state;
    var players = st.players;
    var screen = activeScreen();

    if (/^tv-/.test(action)) {
      if (mp.tv && name === captain()) window.TinkiTele.act(action, value);
      return;
    }
    if (screen === 'screen-todito') {
      if (!playsFor(name, players[st.todito.currentIndex])) return; // no es su turno
      if (action === 'draw') clickIfVisible('btn-draw-card');
      else if (action === 'choose' && !isHidden('todito-choose-drinker')) {
        var chips = $('todito-choose-drinker').querySelectorAll('.chip');
        var chip = chips[value | 0];
        if (chip) chip.click();
      } else if (action === 'rule' && !isHidden('todito-rule-input')) {
        $('input-rule-text').value = String(value || '').slice(0, 60);
        $('btn-save-rule').click();
      } else if (action === 'next') clickIfVisible('btn-next-turn');

    } else if (screen === 'screen-carta-mayor') {
      if (!playsFor(name, players[st.cartaMayor.currentIndex])) return;
      if (action === 'lower' && !isHidden('cm-guess-buttons')) $('btn-cm-lower').click();
      else if (action === 'higher' && !isHidden('cm-guess-buttons')) $('btn-cm-higher').click();
      else if (action === 'equal' && !isHidden('cm-guess-buttons')) $('btn-cm-equal').click();
      else if (action === 'pass' && !isHidden('cm-decide-buttons')) $('btn-cm-pass').click();
      else if (action === 'continue' && !isHidden('cm-decide-buttons')) $('btn-cm-continue').click();
      else if (action === 'give' && st.cartaMayor.phase === 'give') {
        var gi = players.indexOf(String(value));
        var gb = gi < 0 ? null : Array.prototype.find.call($('cm-give').querySelectorAll('.chip'), function (b) { return b.textContent === players[gi]; });
        if (gb) gb.click();
      } else if (action === 'next') clickIfVisible('btn-cm-next');

    } else if (onlineGame(screen)) {
      onlineGame(screen).handle(name, action, value);

    } else if (screen === 'screen-statement') {
      if (action === 'vote') castVote(name, value);
      else if (action === 'confess') setConfess(name, !!value);
    }
  }

  /* --- Quién manda en la sala --- */
  // Con tele, el control lo tiene el primer celular conectado de la lista
  function captain() {
    if (mp.role !== 'host') return null;
    return mp.tv ? R.state.players.filter(function (n) { return mp.conns[n]; })[0] || null : mp.myName;
  }
  function isBoss(name) { return !!name && (name === mp.myName || (captain() !== null && phoneOf(name) === captain())); }
  // En su turno juega cada uno; con tele, el capitán cubre a quien se desconectó
  function playsFor(name, turn) { return turn === name || (mp.tv && isBoss(name) && !phoneOf(turn)); }
  function teleRefresh() { if (mp.tv && window.TinkiTele) window.TinkiTele.refresh(); }

  /* --- Votación "Quién es más probable" / confesiones "Yo nunca nunca" --- */
  function voters() {
    var list = [];
    if (mp.myName && R.state.players.indexOf(mp.myName) !== -1) list.push(mp.myName);
    connected().forEach(function (n) {
      if (list.indexOf(n) === -1 && R.state.players.indexOf(n) !== -1) list.push(n);
    });
    return list;
  }

  function castVote(voter, targetIdx) {
    if (R.state.statement.category !== 'masProbable' || mp.revealed) return;
    var target = R.state.players[targetIdx | 0];
    if (target === undefined) return;
    mp.votes[voter] = target;
    checkReveal();
    renderLive();
    scheduleSync();
  }

  function setConfess(name, yes) {
    if (R.state.statement.category !== 'yoNunca') return;
    if (yes) mp.confess[name] = true; else delete mp.confess[name];
    renderLive();
    scheduleSync();
  }

  function reveal() {
    mp.revealed = true;
    if (Object.keys(mp.votes).length) R.sound.play('toma');
  }
  function checkReveal() {
    if (mp.revealed || R.state.statement.category !== 'masProbable') return;
    var v = voters();
    if (v.length && v.every(function (n) { return mp.votes[n] !== undefined; })) reveal();
  }

  function tally() {
    var counts = {};
    Object.keys(mp.votes).forEach(function (voter) {
      var t = mp.votes[voter];
      (counts[t] = counts[t] || []).push(voter);
    });
    var max = 0;
    Object.keys(counts).forEach(function (t) { max = Math.max(max, counts[t].length); });
    var losers = Object.keys(counts).filter(function (t) { return max > 0 && counts[t].length === max; });
    return { counts: counts, losers: losers, max: max };
  }

  function loserResult(t) {
    if (!t.losers.length) return { text: 'Nadie votó.' };
    var names = t.losers.length === 1 ? t.losers[0]
      : t.losers.slice(0, -1).join(', ') + ' y ' + t.losers[t.losers.length - 1];
    return {
      who: names,
      what: t.losers.length === 1 ? 'toma' : 'toman',
      note: t.max + (t.max === 1 ? ' voto' : ' votos'),
      drink: true
    };
  }

  function confessText(list) {
    return list.length ? 'Toman: ' + list.join(', ') : 'Nadie ha confesado todavía.';
  }

  function confessLabel(name, done, shared) {
    return (shared ? name + ': ' : '') + (done ? (shared ? 'me' : 'Me') + ' equivoqué' : (shared ? 'yo' : 'Yo') + ' sí lo hice');
  }
  // Los que comparten celular votan uno tras otro
  var TAP_MS = 450; // un doble toque no vota por el siguiente
  function nextVoter(seats, votes) {
    return seats.filter(function (n) { return !votes || votes[n] === undefined; })[0] || seats[0];
  }

  function chip(label, selected, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (selected ? ' chip--selected' : '');
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  // Panel en vivo del anfitrión (debajo de la frase)
  function renderLive() {
    var el = $('mp-live');
    if (mp.role !== 'host' || activeScreen() !== 'screen-statement' || !connected().length) {
      show(el, false);
      return;
    }
    el.innerHTML = '';
    show(el, true);
    var cat = R.state.statement.category;

    if (cat === 'masProbable') {
      var v = voters();
      var votedCount = v.filter(function (n) { return mp.votes[n] !== undefined; }).length;
      var head = document.createElement('p');
      head.className = 'mp-live__head';
      head.textContent = mp.revealed ? 'Resultado' : 'Votaron ' + votedCount + ' de ' + v.length;
      el.appendChild(head);

      if (mp.revealed) {
        var t = tally();
        var res = document.createElement('div');
        res.className = 'result-box';
        R.paintResult(res, loserResult(t));
        el.appendChild(res);
        var ul = document.createElement('ul');
        ul.className = 'mp-live__list';
        Object.keys(t.counts).sort(function (a, b) { return t.counts[b].length - t.counts[a].length; })
          .forEach(function (target) {
            var li = document.createElement('li');
            li.textContent = target + ': ' + t.counts[target].join(', ');
            ul.appendChild(li);
          });
        el.appendChild(ul);
      } else {
        if (mp.tv) return; // en la tele no se vota: cada uno desde su celular
        var label = document.createElement('p');
        label.className = 'mp-live__label';
        var seats = seatsOf(mp.myName), voter = nextVoter(seats, mp.votes), builtAt = Date.now();
        label.textContent = seats.length > 1 ? 'Voto de ' + voter + ':' : 'Tu voto, ' + voter + ':';
        el.appendChild(label);
        var chips = document.createElement('div');
        chips.className = 'choose-drinker';
        R.state.players.forEach(function (name, idx) {
          chips.appendChild(chip(name, mp.votes[voter] === name, function () { if (seats.length < 2 || Date.now() - builtAt > TAP_MS) castVote(voter, idx); }));
        });
        el.appendChild(chips);
        if (votedCount > 0) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'link-btn';
          btn.textContent = 'Revelar ahora';
          btn.addEventListener('click', function () { reveal(); renderLive(); scheduleSync(); });
          el.appendChild(btn);
        }
      }
    } else {
      var list = Object.keys(mp.confess);
      var p = document.createElement('div');
      p.className = 'result-box' + (list.length ? ' result-box--drink' : '');
      p.textContent = confessText(list);
      el.appendChild(p);
      if (mp.tv) return;
      seatsOf(mp.myName).forEach(function (n, i, all) {
        var mine = !!mp.confess[n];
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-secondary';
        b.textContent = confessLabel(n, mine, all.length > 1);
        b.addEventListener('click', function () { setConfess(n, !mine); });
        el.appendChild(b);
      });
    }
  }

  /* --- Snapshot: lo que ven los invitados --- */
  function resultOf(id) {
    return isHidden(id) ? null : $(id)._result;
  }

  function buildSnap() {
    var st = R.state;
    var screen = activeScreen();
    var s = { screen: screen, players: st.players.slice(), online: connected(), mates: {}, host: captain() || mp.myName };
    borrowed().forEach(function (n) { s.mates[n] = phoneOf(n); });
    if (mp.tv) { s.tv = true; s.remote = window.TinkiTele.remote(); s.mini = window.TinkiTele.mini(); }
    s.grule = R.globalRule ? R.globalRule() : null;

    if (screen === 'screen-todito') {
      var t = st.todito;
      var chooseOpen = !isHidden('todito-choose-drinker');
      var nextOpen = !isHidden('btn-next-turn');
      s.title = txt('todito-title');
      s.turn = st.players[t.currentIndex];
      s.status = txt('todito-status');
      s.cards = t.hasDrawn ? [{ src: $('todito-card').getAttribute('src'), alt: $('todito-card').alt }] : null;
      s.result = resultOf('todito-result');
      s.rule = isHidden('rule-banner') ? null : txt('rule-banner');
      s.phase = !t.hasDrawn ? 'draw'
        : !isHidden('todito-rule-input') ? 'rule'
        : nextOpen ? 'next'
        : chooseOpen ? 'choose' : null;
      s.canChoose = chooseOpen;
      s.selected = t.selectedDrinker;

    } else if (screen === 'screen-carta-mayor') {
      var cm = st.cartaMayor;
      s.title = 'Carta mayor';
      s.turn = st.players[cm.currentIndex];
      s.status = txt('cm-status');
      var waiting = $('cm-num-next-wrapper').classList.contains('is-waiting');
      s.cards = [
        { num: String(cm.current === undefined ? '' : $('cm-num-current').textContent), label: 'Actual' },
        { num: waiting ? '' : $('cm-num-next').textContent, label: 'Siguiente', waiting: waiting }
      ];
      s.result = resultOf('cm-result');
      s.phase = cm.phase === 'done' ? 'next' : cm.phase;
      s.streak = cm.streak;
      s.others = cm.phase === 'give' ? st.players.filter(function (p, i) { return i !== cm.currentIndex; }) : [];

    } else if ($(screen) && $(screen).hasAttribute('data-mirror')) {
      // Juegos de un celular: los invitados ven la carta en vivo
      var root = $(screen);
      var q = function (sel) { return root.querySelector(sel); };
      var card = q('[data-mirror-card]');
      var turnEl = q('[data-mirror-turn]');
      var res = q('[data-mirror-result]');
      s.title = q('h1').textContent;
      s.turn = turnEl ? turnEl.textContent : null;
      s.status = (q('[data-mirror-status]') || {}).textContent || '';
      s.mirror = card && !card.classList.contains('hidden') ? {
        label: card.querySelector('.statement-card__label').textContent,
        text: card.querySelector('p').textContent,
        category: card.getAttribute('data-category')
      } : null;
      s.result = res && !res.classList.contains('hidden') ? res._result : null;

    } else if (onlineGame(screen)) {
      s.title = onlineGame(screen).title;
      s.game = onlineGame(screen).publicState();

    } else if (screen === 'screen-statement') {
      var ss = st.statement;
      s.title = txt('statement-title');
      s.category = ss.category;
      s.text = txt('statement-text');
      s.progress = txt('statement-progress');
      // Fueguito: solo el anfitrión lo prende; los invitados ven si está activo
      s.picante = !!(window.TinkiPicante && TinkiPicante.isOn());
      s.hot = !!ss.lastHot;
      if (ss.category === 'masProbable') {
        s.votes = mp.votes;
        s.voters = voters();
        s.revealed = mp.revealed;
        if (mp.revealed) s.result = loserResult(tally());
      } else {
        s.confess = Object.keys(mp.confess);
      }
    }
    return s;
  }

  function scheduleSync() {
    if (mp.role !== 'host') return;
    clearTimeout(mp.syncTimer);
    // Si todos tienen enlace directo no hay cuota que cuidar
    var direct = Object.keys(mp.conns).every(function (n) { return mp.conns[n].direct; });
    mp.syncTimer = setTimeout(sync, direct ? 16 : 60);
  }

  function sync() {
    if (mp.role !== 'host') return;
    var st = R.state;

    // Si el anfitrión quitó a alguien de la lista, se le saca de la sala
    Object.keys(mp.conns).forEach(function (name) {
      if (st.players.indexOf(name) === -1) {
        var c = mp.conns[name];
        delete mp.conns[name];
        delete mp.tokens[name];
        try { c.send({ t: 'kick', reason: 'El anfitrión te quitó de la lista' }); } catch (e) {}
        setTimeout(function () { try { c.close(); } catch (e) {} }, 300);
        refreshHostCount();
      }
    });

    // Nueva frase → se reinician votos y confesiones
    if (activeScreen() === 'screen-statement') {
      var ss = st.statement;
      var key = ss.category + '|' + ss.pool[ss.currentIndex] + '|' + ss.shownIndices.length;
      if (key !== mp.stmtKey) {
        mp.stmtKey = key;
        mp.votes = {};
        mp.confess = {};
        mp.revealed = false;
        renderLive();
      }
      else if ($('mp-live').classList.contains('hidden')) renderLive(); // volvió del menú: los votos siguen
    } else show('mp-live', false);

    var snap = buildSnap();
    mp.lastJson = mp.lastJson && typeof mp.lastJson === 'object' ? mp.lastJson : {};
    Object.keys(mp.conns).forEach(function (n) {
      var c = mp.conns[n];
      if (!c.open) return;
      var mine = snapFor(snap, n);
      var json = JSON.stringify(mine);
      if (json === mp.lastJson[n]) return;
      mp.lastJson[n] = json;
      try { c.send({ t: 'snap', s: mine }); } catch (e) {}
    });
  }

  // Cada invitado recibe la mesa pública y solo SU mano (TinkUNO)
  function snapFor(snap, name) {
    var g = onlineGame(snap.screen);
    if (!g || !snap.game || !g.privateFor) return snap;
    var copy = {};
    for (var k in snap) copy[k] = snap[k];
    copy.priv = {};
    seatsOf(name).forEach(function (n) { copy.priv[n] = g.privateFor(n); });
    return copy;
  }

  // Cualquier cambio visible en la app del anfitrión se envía a los invitados
  new MutationObserver(function () { if (mp.role === 'host') scheduleSync(); })
    .observe($('app'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled'] });

  // API para juegos que necesitan sala (tinkuno.js, carta-party.js)
  R.mp = {
    openJoin: openJoin,
    loadQR: loadQR,
    isGuest: function () { return mp.role === 'guest'; },
    sendPhrases: sendPhrases,
    isHost: function () { return mp.role === 'host'; },
    myName: function () { return mp.myName; },
    connected: connected,
    phoneOf: phoneOf,
    seats: function () { return mp.role === 'guest' ? mp.seats || [mp.myName] : mp.role === 'host' && !mp.tv ? seatsOf(mp.myName) : []; },
    addMate: function (name) {
      if (mp.role === 'guest') toHost({ t: 'mate', add: cleanName(name) });
      else addMate(name, mp.tv ? '' : mp.myName);
    },
    code: function () { return mp.code; },
    drawQR: function (el) { var code = mp.code; loadQR().then(function () { renderQR(code, el); }, function () { el.textContent = roomUrl(code); }); },
    share: shareRoom,
    // Quiénes están, y por quién se nota si algo cambió
    roster: function () {
      var s = mp.role === 'guest' ? mp.snap || { players: [] } : null;
      return (s ? s.players : R.state.players).map(function (n) {
        return { name: n, state: s ? [s.host, (s.online || []).indexOf(n) !== -1, (s.mates || {})[n]] : [phoneOf(n), Object.keys(mp.conns).length] };
      });
    },
    rosterTag: rosterTag,
    play: hostPlay,
    sync: function () { scheduleSync(); },
    create: function (name) { createRoom(name); },
    createTv: function () { createTv(); },
    remote: sendAction, // el capitán, desde su celular
    isTv: function () { return mp.role === 'host' && mp.tv; },
    captain: captain,
    isBoss: isBoss,
    people: function () { return (mp.tv ? [] : [mp.myName]).concat(connected()); },
    lastName: function () { return recall('local', NAME_KEY) || ''; }
  };

  /* --- Dibujar un juego a nombre de quien le toca en este celular --- */
  // draw(me, pub, send, covered): covered si lo secreto todavía no se debe ver
  function playSeats(screen, root, names, pub, send, redraw, draw) {
    var g = onlineGame(screen);
    window.TinkiSeats.show(root, {
      key: screen, names: names,
      needs: pub && g.needs ? g.needs(pub) : [],
      secret: function (n) { return !!(pub && g.secret && g.secret(pub, n)); },
      linger: pub && g.linger ? g.linger(pub) : 0,
      redraw: redraw
    }, function (me, covered) {
      draw(me, pub, function (a, v) { if (!covered) send(me, a, v); }, covered);
    });
  }
  function hostPlay(screen, root, draw) {
    var g = onlineGame(screen);
    playSeats(screen, root, mp.tv ? [mp.myName] : seatsOf(mp.myName), g.publicState(), g.handle, g.refresh, draw);
  }

  // Selector de en qué celular juega alguien que no está con el suyo
  function phonePicker(name) {
    var sel = document.createElement('select');
    sel.className = 'player-row__phone';
    sel.setAttribute('aria-label', 'En qué celular juega ' + name);
    var phones = (mp.tv ? [] : [mp.myName]).concat(Object.keys(mp.conns));
    if (mp.mates[name] === undefined || mp.tokens[name]) sel.add(new Option('Sin conexión', ''));
    phones.forEach(function (p) { sel.add(new Option(p === mp.myName ? 'En tu celular' : 'Con ' + p, p)); });
    sel.value = phoneOf(name) || '';
    sel.addEventListener('change', function () { lend(name, sel.value || null); });
    return sel;
  }

  function refreshOnline() {
    if (mp.role !== 'host') return;
    renderLive(); // la lista para votar también cambia
    var g = onlineGame(activeScreen());
    if (g && g.isActive() && !(g.admit && g.admit())) g.refresh();
  }

  // Marca en la lista de jugadores quién está conectado
  R.onPlayersRendered = function (listEl) {
    if (mp.role !== 'host') return;
    teleRefresh();
    var rows = listEl.querySelectorAll('.player-row');
    R.state.players.forEach(function (name, i) {
      var nameEl = rows[i] && rows[i].querySelector('.player-row__name');
      if (!nameEl) return;
      var span = document.createElement('span');
      span.className = 'player-row__tag';
      if (name === mp.myName) {
        span.textContent = 'tú';
        var rm = rows[i].querySelector('.btn-remove');
        if (rm) rm.classList.add('hidden'); // el anfitrión no se quita a sí mismo de su sala
      }
      else if (mp.conns[name]) {
        var link = mp.conns[name]._link;
        span.innerHTML = icon('phone');
        span.className += ' link--' + (link ? link.type : 'wait');
        span.title = linkText(link);
        if (link && link.type === 'relay') span.appendChild(document.createTextNode('lenta'));
      }
      else { nameEl.appendChild(phonePicker(name)); return; }
      nameEl.appendChild(span);
    });
  };

  /* ==========================================================================
     INVITADO
     ========================================================================== */
  function openJoin(code, mini) {
    if (mini && normCode(code)) { goMini(normCode(code)); return; }
    $('input-join-code').value = normCode(code || '');
    $('input-join-name').value = recall('local', NAME_KEY) || '';
    show('join-error', false);
    R.showScreen('screen-join');
    (code ? $('input-join-name') : $('input-join-code')).focus();
    loadPeer().catch(function () {}); // se adelanta mientras escriben el nombre
  }

  // Las salas de los minijuegos viven en su propia página
  function goMini(code) { location.href = '/minijuegos.html?sala=' + code; }

  function joinError(msg) {
    $('join-error').textContent = msg;
    show('join-error', true);
  }

  function joinRoom(code, name) {
    code = normCode(code);
    name = cleanName(name);
    if (code.length !== 5) { joinError('El código tiene 5 caracteres.'); return; }
    if (!name) { joinError('Escribe tu nombre.'); return; }
    store('local', NAME_KEY, name);
    if (code.charAt(0) === 'M') {
      try { localStorage.setItem('tanques_name', name.slice(0, 12)); } catch (e) {}
      goMini(code);
      return;
    }
    mp.role = 'guest';
    mp.code = code;
    mp.myName = name;
    mp.everConnected = false;
    store('session', GUEST_SESSION, { code: code, name: name });

    R.showScreen('screen-guest');
    mp.stage = 0;
    mp.link = null;
    setGuestConn('connecting');
    loadPeer().then(function () { setStage(1); connectGuest(); }).catch(function () {
      setGuestConn('error', 'No se pudo cargar el modo multijugador. Revisa tu internet.');
    });
  }

  function connectGuest() {
    if (mp.role !== 'guest') return;
    if (!mp.peer || mp.peer.destroyed) {
      var Transport = PeerClass();
      var peer = new Transport(PEER_OPTS);
      mp.peer = peer;
      peer.on('open', function () { if (mp.peer === peer) openHostConn(); });
      peer.on('disconnected', function () {
        if (mp.role === 'guest' && mp.peer === peer && !peer.destroyed) {
          setTimeout(function () { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500);
        }
      });
      peer.on('error', function (err) {
        if (mp.peer !== peer || mp.role !== 'guest') return;
        if (err.type === 'peer-unavailable') {
          setGuestConn(mp.everConnected ? 'lost' : 'notfound');
        } else if (err.type === 'browser-incompatible') {
          setGuestConn('error', 'Tu navegador no soporta el modo multijugador.');
          return;
        } else {
          setGuestConn('lost');
        }
        scheduleRetry();
      });
    } else if (mp.peer.open) {
      openHostConn();
    } else {
      scheduleRetry();
    }
  }

  function openHostConn() {
    var conn = mp.peer.connect(PEER_PREFIX + mp.code, { reliable: true });
    mp.hostConn = conn;
    var opened = false;
    var timeout = setTimeout(function () {
      if (!opened && mp.hostConn === conn) {
        try { conn.close(); } catch (e) {}
        setGuestConn(mp.everConnected ? 'lost' : 'blocked');
        scheduleRetry();
      }
    }, 12000);

    conn.on('open', function () {
      opened = true;
      clearTimeout(timeout);
      setStage(2);
      conn.send({ t: 'hello', name: mp.myName, token: myToken() });
    });
    conn.on('data', onHostMsg);
    conn.on('path', function () { measureLink(conn).then(function (info) { if (mp.hostConn === conn) { mp.link = info; showLink(); } }); });
    conn.on('close', function () {
      if (mp.hostConn === conn && mp.role === 'guest') {
        mp.stage = 1;
        setGuestConn('lost');
        scheduleRetry();
      }
    });
    conn.on('error', function () {
      if (mp.hostConn === conn && mp.role === 'guest') scheduleRetry();
    });
  }

  function scheduleRetry() {
    if (mp.retryTimer || mp.role !== 'guest') return;
    mp.retryTimer = setTimeout(function () {
      mp.retryTimer = null;
      if (mp.role === 'guest' && !(mp.hostConn && mp.hostConn.open)) connectGuest();
    }, 3000);
  }

  function onHostMsg(msg) {
    if (!msg || typeof msg !== 'object' || mp.role !== 'guest') return;
    if (msg.t === 'welcome') {
      mp.myName = cleanName(msg.name) || mp.myName;
      mp.everConnected = true;
      store('session', GUEST_SESSION, { code: mp.code, name: mp.myName });
      setGuestConn('online');
      keepAwake(true);
      setStage(3);
      var conn = mp.hostConn;
      measureLink(conn).then(function (info) {
        if (mp.hostConn !== conn) return;
        mp.link = info;
        showLink();
        setTimeout(function () { if (mp.hostConn === conn && mp.stage === 3) { mp.stage = 'done'; renderGuest(); } }, 1400);
      });
    } else if (msg.t === 'snap' && msg.s) {
      mp.snap = msg.s;
      renderGuest();
      document.dispatchEvent(new CustomEvent('tinki:players'));
    } else if (msg.t === 'kick') {
      leaveRoom(msg.reason || 'Saliste de la sala');
    }
  }

  function sendPhrases(list) {
    if (mp.hostConn && mp.hostConn.open) mp.hostConn.send({ t: 'frases', list: list });
  }
  // as: a nombre de quién, si en este celular juega más de uno
  function sendAction(action, value, as) {
    if (mp.hostConn && mp.hostConn.open) mp.hostConn.send({ t: 'act', a: action, v: value, as: as || mp.as || undefined });
  }

  function leaveRoom(reason) {
    var peer = mp.peer;
    try { peer && peer.destroy(); } catch (e) {}
    resetMp();
    store('session', GUEST_SESSION, null);
    $('g-mini')._mini = null; $('g-mini').textContent = ''; // suelta también el minijuego
    clearUrlParam();
    R.showScreen('screen-players');
    if (reason) alertBanner(reason);
  }

  function alertBanner(text) {
    var hint = $('players-hint');
    var prev = hint.textContent;
    hint.textContent = text;
    setTimeout(function () { if (hint.textContent === text) hint.textContent = prev; }, 5000);
  }

  function setGuestConn(kind, msg) {
    $('g-dot').className = 'mp-dot mp-dot--' + (kind === 'online' ? 'on' : kind === 'connecting' ? 'wait' : 'off');
    $('g-code').textContent = mp.code || '—';
    mp.guestConn = kind;
    mp.guestMsg = {
      connecting: 'Conectando con la sala…',
      lost: 'Se perdió la conexión con el anfitrión. Reintentando…',
      notfound: 'No encontramos la sala ' + mp.code + '. Revisa el código y que el anfitrión tenga la app abierta. Reintentando…',
      blocked: 'No pudimos conectar con el anfitrión. Revisa tu internet y que el anfitrión tenga la app abierta. Reintentando…',
      error: msg
    }[kind] || null;
    renderGuest();
  }

  function setStage(n) {
    if (mp.role !== 'guest') return;
    if (mp.stage === 'done' && n < 3) mp.stage = n;
    else if (mp.stage !== 'done') mp.stage = n;
    renderGuest();
  }

  function showLink() {
    var text = linkText(mp.link);
    var slow = mp.link && mp.link.type === 'relay';
    [$('g-link'), $('g-loading-link')].forEach(function (el) {
      el.textContent = text;
      el.className = 'g-link link--' + (mp.link ? mp.link.type : 'wait');
    });
    if (slow) $('g-loading-link').textContent = text + '. Puedes jugar igual, solo puede tardar un poco más.';
  }

  function renderLoading() {
    var loading = mp.stage !== 'done';
    show('g-loading', loading);
    show('g-body', !loading);
    if (!loading) return;
    var reconnecting = mp.everConnected && mp.guestConn !== 'online';
    $('g-loading-title').textContent = reconnecting ? 'Reconectando' : 'Entrando a la sala ' + (mp.code || '');
    var items = $('g-steps').children;
    for (var i = 0; i < items.length; i++) {
      items[i].className = i < mp.stage ? 'is-done' : i === mp.stage ? 'is-active' : '';
    }
    var msg = mp.guestConn === 'online' ? null : mp.guestMsg;
    $('g-loading-msg').textContent = msg || '';
    show('g-loading-msg', !!msg && mp.guestConn !== 'connecting');
    show('g-loading-link', mp.stage === 3 && !!$('g-loading-link').textContent);
  }

  // Dibuja la vista del invitado a partir del último snapshot
  function renderGuest() {
    if (mp.role !== 'guest') return;
    renderLoading();
    var s = mp.snap;
    var me = mp.myName;
    // Los que juegan en este celular: su dueño y a quienes se lo presta
    var seats = [me].concat(s ? s.players.filter(function (n) { return s.mates && s.mates[n] === me; }) : []);
    var guests = seats.slice(1);
    mp.seats = seats;
    mp.as = s && guests.indexOf(s.turn) !== -1 ? s.turn : null;
    $('g-me').textContent = 'Juegas como ' + me + (guests.length ? '. ' + guests.join(', ') + (guests.length > 1 ? ' también juegan aquí.' : ' también juega aquí.') : '');
    window.TinkiSeats.begin();
    // Las frases se suman en los juegos que las usan y mientras se elige
    show('btn-g-frases', mp.guestConn === 'online' && !!s && !onlineGame(s.screen) && !/todito|carta-mayor|mini/.test(s.screen));

    var statusEl = $('g-status');
    var turnWrap = $('g-turn-wrap');
    var cardsEl = $('g-cards');
    var stmtEl = $('g-statement');
    var resultEl = $('g-result');
    var ruleEl = $('g-rule');
    show(turnWrap, false); show(cardsEl, false); show(stmtEl, false);
    show(resultEl, false); show(ruleEl, false); show('g-game', false);
    show('g-fire', false);
    var gr = $('g-grule');
    show(gr, !!(s && s.grule && !mp.guestMsg));
    if (s && s.grule) {
      gr.textContent = '';
      var grl = document.createElement('strong'); grl.textContent = 'Regla global: ';
      gr.appendChild(grl);
      gr.appendChild(document.createTextNode(s.grule.text + ' (' + s.grule.min + ' min)'));
    }

    var extra = { key: 'none', build: null };
    var actions = { key: 'none', build: null };

    // Minijuego en la tele: este celular pasa a ser el control
    var pad = $('g-mini'), padOn = !!(s && s.mini && mp.stage === 'done');
    show(pad, padOn);
    if (padOn) window.TinkiTele.renderPad(pad, s.mini, me, Math.max(0, s.players.indexOf(me)));
    else if (pad._mini && !(s && s.mini)) { pad._mini = null; pad.textContent = ''; }

    if (mp.guestMsg || !s) {
      $('g-title').textContent = 'Sala ' + (mp.code || '');
      statusEl.textContent = mp.guestMsg || 'Conectando con la sala…';
    } else if (s.screen === 'screen-todito' || s.screen === 'screen-carta-mayor') {
      var myTurn = seats.indexOf(s.turn) !== -1 || (s.tv && s.host === me && s.online.indexOf(s.turn) === -1);
      $('g-title').textContent = s.title || '';
      show(turnWrap, true);
      $('g-turn').textContent = s.turn === me ? '¡Tú!' : (s.turn || '—');
      turnWrap.classList.toggle('g-my-turn', myTurn);
      if (s.rule) { ruleEl.textContent = s.rule; show(ruleEl, true); }
      renderCards(s.cards);
      statusEl.textContent = myTurn ? s.status : (s.status || '');
      renderResult(s.result);

      if (s.screen === 'screen-todito') {
        if (myTurn && s.canChoose) {
          extra = {
            key: 'choose|' + s.players.join(',') + '|' + s.selected,
            build: function (el) {
              var wrap = document.createElement('div');
              wrap.className = 'choose-drinker';
              s.players.forEach(function (name, idx) {
                wrap.appendChild(chip(name, s.selected === idx, function () { sendAction('choose', idx); }));
              });
              el.appendChild(wrap);
            }
          };
        } else if (myTurn && s.phase === 'rule') {
          extra = {
            key: 'rule',
            build: function (el) {
              var box = document.createElement('div');
              box.className = 'rule-input';
              var input = document.createElement('input');
              input.type = 'text'; input.maxLength = 60; input.placeholder = 'Escribe la regla (opcional)';
              var b = document.createElement('button');
              b.type = 'button'; b.className = 'btn btn-secondary'; b.textContent = 'Guardar regla';
              b.addEventListener('click', function () { sendAction('rule', input.value); });
              box.appendChild(input); box.appendChild(b);
              el.appendChild(box);
            }
          };
        }
        if (myTurn && s.phase === 'draw') actions = btnAction('draw', 'Sacar carta', 'btn-primary', 'draw');
        else if (myTurn && s.phase === 'next') actions = btnAction('next', 'Siguiente', 'btn-secondary');
      } else {
        if (myTurn && s.phase === 'guess') {
          actions = {
            key: 'guess',
            build: function (el) {
              el.appendChild(actionButton('Menor', 'btn-choice', function () { sendAction('lower'); }, 'down'));
              el.appendChild(actionButton('Igual', 'btn-choice', function () { sendAction('equal'); }));
              el.appendChild(actionButton('Mayor', 'btn-choice', function () { sendAction('higher'); }, 'up'));
            }
          };
        } else if (myTurn && s.phase === 'decide') {
          actions = {
            key: 'decide',
            build: function (el) {
              el.appendChild(actionButton('Pasar turno', 'btn-secondary', function () { sendAction('pass'); }));
              el.appendChild(actionButton('Seguir racha', 'btn-primary', function () { sendAction('continue'); }));
            }
          };
        } else if (myTurn && s.phase === 'give') {
          extra = {
            key: 'give|' + s.others.join(','),
            build: function (el) {
              var wrap = document.createElement('div');
              wrap.className = 'choose-drinker';
              s.others.forEach(function (n) { wrap.appendChild(chip(n, false, function () { sendAction('give', n); })); });
              el.appendChild(wrap);
            }
          };
        } else if (myTurn && s.phase === 'next') actions = btnAction('next', 'Siguiente', 'btn-primary');
      }
      if (!myTurn) statusEl.textContent = s.status || '';

    } else if (onlineGame(s.screen)) {
      $('g-title').textContent = s.title || '';
      statusEl.textContent = '';
      show('g-game', true);
      playSeats(s.screen, $('g-game'), seats, s.game, function (as, a, v) { sendAction(a, v, as); }, renderGuest, function (who, pub, send, covered) {
        onlineGame(s.screen).render($('g-game'), pub, who, s.priv && !covered ? s.priv[who] : null, send, { isHost: !!s.tv && s.host === me });
      });

    } else if (s.mirror !== undefined) {
      $('g-title').textContent = s.title || '';
      if (s.turn) {
        show(turnWrap, true);
        $('g-turn').textContent = s.turn === me ? '¡Tú!' : s.turn;
        turnWrap.classList.toggle('g-my-turn', s.turn === me);
      }
      statusEl.textContent = s.status || '';
      renderResult(s.result);
      if (s.mirror) {
        extra = {
          key: 'mirror|' + s.mirror.category + '|' + s.mirror.text,
          build: function (el) {
            var c = document.createElement('div');
            c.className = 'statement-card';
            c.setAttribute('data-category', s.mirror.category);
            var l = document.createElement('span'); l.className = 'statement-card__label'; l.textContent = s.mirror.label;
            var t = document.createElement('p'); t.textContent = s.mirror.text;
            c.appendChild(l); c.appendChild(t); el.appendChild(c);
            var h = document.createElement('p'); h.className = 'hint'; h.textContent = 'Lo maneja el celular de ' + (s.host || 'el anfitrión') + '.';
            if (s.host !== me) el.appendChild(h);
          }
        };
      }

    } else if (s.screen === 'screen-statement') {
      $('g-title').textContent = s.title || '';
      show(stmtEl, true);
      $('g-statement-text').textContent = s.text || '—';
      stmtEl.setAttribute('data-category', s.category || 'yoNunca');
      stmtEl.classList.toggle('is-hot', !!s.hot);
      show('g-fire', !!s.picante);
      statusEl.textContent = '';

      if (s.category === 'masProbable') {
        var voter = nextVoter(seats, s.votes), builtAt = Date.now();
        var myVote = s.votes ? s.votes[voter] : undefined;
        var voted = (s.voters || []).filter(function (n) { return s.votes && s.votes[n] !== undefined; }).length;
        if (s.revealed) {
          renderResult(s.result);
          statusEl.textContent = 'Esperando la siguiente frase…';
        } else {
          statusEl.textContent = myVote ? 'Votaste por ' + myVote + '. Van ' + voted + ' de ' + (s.voters || []).length + '.'
                                        : guests.length ? 'Voto de ' + voter + ': toca a quien crees que es más probable.' : 'Toca a quien crees que es más probable.';
          extra = {
            key: 'vote|' + s.text + '|' + s.players.join(',') + '|' + myVote + '|' + voter,
            build: function (el) {
              var wrap = document.createElement('div');
              wrap.className = 'choose-drinker';
              s.players.forEach(function (name, idx) {
                wrap.appendChild(chip(name, myVote === name, function () { if (!guests.length || Date.now() - builtAt > TAP_MS) sendAction('vote', idx, voter); }));
              });
              el.appendChild(wrap);
            }
          };
        }
      } else {
        var list = s.confess || [];
        renderResult({ text: confessText(list), drink: list.length > 0 });
        actions = {
          key: 'confess|' + seats.map(function (n) { return n + list.indexOf(n); }).join('|'),
          build: function (el) {
            seats.forEach(function (n) {
              var mine = list.indexOf(n) !== -1;
              el.appendChild(actionButton(confessLabel(n, mine, guests.length > 0), mine ? 'btn-secondary' : 'btn-primary',
                function () { sendAction('confess', !mine, n); }));
            });
          }
        };
      }

    } else {
      // Registro de jugadores o menú: sala de espera
      $('g-title').textContent = 'Sala ' + mp.code;
      statusEl.textContent = s.tv && s.host === me ? '' : s.screen === 'screen-menu' || s.tv
        ? (s.host || 'El anfitrión') + ' está eligiendo el juego.'
        : 'Esperando a que ' + (s.host || 'el anfitrión') + ' empiece.';
      extra = {
        key: 'lobby|' + s.players.join(',') + '|' + (s.online || []).join(',') + '|' + JSON.stringify(s.mates),
        build: function (el) {
          var ul = document.createElement('ul');
          ul.className = 'mp-lobby';
          s.players.forEach(function (name, i) {
            var li = document.createElement('li');
            var online = name === s.host || (s.online || []).indexOf(name) !== -1;
            var num = document.createElement('span');
            num.className = 'mp-lobby__num';
            num.textContent = i + 1;
            var nm = document.createElement('span');
            nm.className = 'mp-lobby__name';
            nm.textContent = name + (name === me ? ' (tú)' : '');
            li.appendChild(num); li.appendChild(nm);
            var owner = s.mates && s.mates[name];
            if (owner) li.appendChild(mateTag(name, owner, me));
            else if (online) { var ph = document.createElement('span'); ph.className = 'mp-lobby__on'; ph.innerHTML = icon('phone'); li.appendChild(ph); }
            ul.appendChild(li);
          });
          el.appendChild(ul);
          el.appendChild(mateForm());
        }
      };
    }
    window.TinkiSeats.end();

    // Con tele, el capitán ve en su celular los controles de la pantalla
    var cap = !!(s && s.tv && s.host === me && !mp.guestMsg);
    var remoteKey = cap ? JSON.stringify([s.remote, s.online.length, Object.keys(s.mates).length]) : null;
    document.body.classList.toggle('is-captain', cap);
    show('g-remote', cap);
    if (remoteKey !== mp.remoteKey) {
      mp.remoteKey = remoteKey;
      if (cap) window.TinkiTele.renderRemote($('g-remote'), s, sendAction);
    }

    if (extra.key !== mp.extraKey) {
      mp.extraKey = extra.key;
      $('g-extra').innerHTML = '';
      if (extra.build) extra.build($('g-extra'));
    }
    if (actions.key !== mp.actionsKey) {
      mp.actionsKey = actions.key;
      $('g-actions').innerHTML = '';
      if (actions.build) actions.build($('g-actions'));
    }
    show('g-actions', !!actions.build);
  }

  // En la lista de la sala: con quién juega y, si es en este celular, cómo quitarlo
  function mateTag(name, owner, me) {
    var tag = document.createElement('span');
    tag.className = 'mp-lobby__mate';
    tag.textContent = owner === me ? 'en tu celular' : 'con ' + owner;
    if (owner !== me) return tag;
    var x = document.createElement('button');
    x.type = 'button';
    x.innerHTML = icon('x');
    x.setAttribute('aria-label', 'Quitar a ' + name);
    x.addEventListener('click', function () { toHost({ t: 'mate', del: name }); });
    tag.appendChild(x);
    return tag;
  }
  function toHost(msg) { if (mp.hostConn && mp.hostConn.open) mp.hostConn.send(msg); }
  // Lo que va junto a cada nombre en "Sumar gente"
  function rosterTag(name) {
    var s = mp.snap, owner;
    if (mp.role === 'host') {
      if (name !== mp.myName && !mp.conns[name]) return phonePicker(name);
    } else {
      owner = s.mates && s.mates[name];
      if (owner) return mateTag(name, owner, mp.myName);
    }
    var tag = document.createElement('span');
    tag.className = 'mp-lobby__on';
    if (name === mp.myName) tag.textContent = 'tú';
    else if (mp.role === 'host' || name === s.host || (s.online || []).indexOf(name) !== -1) tag.innerHTML = icon('phone');
    else tag.textContent = 'sin conexión';
    return tag;
  }
  function mateForm() {
    var form = document.createElement('form'), input = document.createElement('input'), b = document.createElement('button');
    form.className = 'add-player-form';
    input.type = 'text'; input.maxLength = 18; input.autocomplete = 'off'; input.placeholder = 'Alguien sin celular';
    input.setAttribute('aria-label', 'Agregar a alguien sin celular, juega en el tuyo');
    b.type = 'submit'; b.className = 'btn btn-icon'; b.innerHTML = icon('plus');
    b.setAttribute('aria-label', 'Agregar');
    form.appendChild(input); form.appendChild(b);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = cleanName(input.value);
      if (name) toHost({ t: 'mate', add: name });
      input.value = '';
    });
    return form;
  }

  function renderCards(cards) {
    var el = $('g-cards');
    el.innerHTML = '';
    if (!cards || !cards.length) return;
    cards.forEach(function (c) {
      if (c.num !== undefined) {
        var ns = document.createElement('figure');
        ns.className = 'num-slot' + (c.waiting ? ' is-waiting' : '');
        var nc = document.createElement('div');
        nc.className = 'num-card' + (c.num ? '' : ' is-back');
        nc.textContent = c.num;
        ns.appendChild(nc);
        if (c.label) { var nl = document.createElement('figcaption'); nl.textContent = c.label; ns.appendChild(nl); }
        el.appendChild(ns);
        return;
      }
      var slot = document.createElement('figure');
      slot.className = 'deck-slot' + (c.waiting ? ' is-waiting' : '');
      var img = document.createElement('img');
      img.className = 'deck-card';
      img.src = c.src || '/cards/dorso.svg';
      img.alt = c.alt || '';
      slot.appendChild(img);
      if (c.label) {
        var l = document.createElement('figcaption');
        l.textContent = c.label;
        slot.appendChild(l);
      }
      el.appendChild(slot);
    });
    el.classList.toggle('cards-row--single', cards.length === 1);
    el.classList.toggle('num-row', cards[0].num !== undefined);
    show(el, true);
  }

  function renderResult(r) {
    var el = $('g-result');
    // Se redibuja con cada foto del anfitrión: solo vibra si el resultado cambió
    var key = r ? JSON.stringify(r) : null;
    var isNew = key !== mp.resultKey;
    mp.resultKey = key;
    if (!r) return;
    R.paintResult(el, r, mp.myName);
    if (isNew && r.drink) {
      R.buzzDrink(r.who === mp.myName);
      R.keepInView(el);
    }
  }

  function actionButton(label, cls, onClick, iconName) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-large ' + cls;
    b.innerHTML = iconName ? icon(iconName) : '';
    b.appendChild(document.createTextNode(label));
    b.addEventListener('click', onClick);
    return b;
  }
  function btnAction(action, label, cls, iconName) {
    return {
      key: action,
      build: function (el) { el.appendChild(actionButton(label, cls, function () { sendAction(action); }, iconName)); }
    };
  }

  /* ==========================================================================
     EVENTOS E INICIO
     ========================================================================== */
  $('btn-mp-create').addEventListener('click', openHostForm);
  $('btn-mp-host-cancel').addEventListener('click', function () {
    show('mp-host-form', false);
    show('mp-box', true);
  });
  $('mp-host-form').addEventListener('submit', function (e) {
    e.preventDefault();
    createRoom($('input-mp-host-name').value);
  });
  $('btn-mp-close').addEventListener('click', closeRoom);
  $('btn-mp-share').addEventListener('click', function () { shareRoom(this); });

  $('btn-mp-join-open').addEventListener('click', function () { openJoin(''); });
  $('input-join-code').addEventListener('input', function (e) { e.target.value = normCode(e.target.value); });
  $('form-join').addEventListener('submit', function (e) {
    e.preventDefault();
    joinRoom($('input-join-code').value, $('input-join-name').value);
  });
  $('btn-g-leave').addEventListener('click', function () {
    try { mp.hostConn && mp.hostConn.close(); } catch (e) {}
    leaveRoom(null);
  });
  document.querySelector('#screen-join .btn-back').addEventListener('click', clearUrlParam);

  function boot() {
    var params = new URLSearchParams(location.search);
    var urlCode = normCode(params.get('sala'));
    var guest = recall('session', GUEST_SESSION);
    var host = recall('session', HOST_SESSION);

    if (urlCode) {
      if (guest && guest.code === urlCode) joinRoom(guest.code, guest.name); // recargó la página
      else openJoin(urlCode);
    } else if (guest) {
      joinRoom(guest.code, guest.name);
    } else if (host) {
      createRoom(host.name, host.code, host.tv);
    } else if (params.has('tele')) {
      createTv();
    } else if (params.has('unirme')) {
      history.replaceState(history.state, '', location.pathname);
      openJoin('');
    }
  }

  // script.js inicia en DOMContentLoaded; arrancamos justo después
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
