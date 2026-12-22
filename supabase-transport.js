// ============================================================
// Transporte de salas sobre Supabase Realtime (WebSocket, sin librerías).
//
// Imita la parte de PeerJS que usa multiplayer.js (Peer y conexiones),
// pero los mensajes pasan por el servidor: cada celular puede estar en
// una red distinta.
//
// - Canal "lobby" por sala: presencia (quién sigue conectado) y pedidos
//   de entrada.
// - Canal propio por invitado: solo lo escuchan él y el anfitrión, para
//   no gastar la cuota de mensajes repitiendo todo a todos.
// ============================================================
(function () {
  'use strict';

  var HEARTBEAT_MS = 20000;

  function randomId() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

  function emitter(target) {
    var handlers = {};
    target.on = function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); };
    target._emit = function (ev, arg) { (handlers[ev] || []).slice().forEach(function (fn) { fn(arg); }); };
    return target;
  }

  function socketUrl() {
    var cfg = window.TINKI_SUPABASE;
    return cfg.url.replace(/\/+$/, '').replace(/^http/, 'ws') +
      '/realtime/v1/websocket?apikey=' + encodeURIComponent(cfg.key) + '&vsn=1.0.0';
  }

  function Peer(id) {
    if (!(this instanceof Peer)) return new Peer(id);
    var self = emitter(this);
    self.id = typeof id === 'string' ? id : null; // solo el anfitrión tiene id fijo
    self.inst = randomId();                       // distingue una recarga de la anterior
    self.open = false;
    self.destroyed = false;
    self.disconnected = false;
    self._conns = {};
    self._channels = {};
    self._lobby = null;
    self._ref = 0;
    self._connect();
  }

  Peer.prototype._connect = function () {
    var self = this;
    var ws = new window.WebSocket(socketUrl());
    var beat = null, pendingBeat = null;
    self._ws = ws;
    ws.onopen = function () {
      beat = setInterval(function () {
        if (pendingBeat) { ws.close(); return; } // el servidor dejó de responder
        pendingBeat = self._push('phoenix', 'heartbeat', {});
      }, HEARTBEAT_MS);
      if (!self.id) { self._ready(); return; }
      self._lobby = self._join('lobby:' + self.id, function () {
        self._track(self._lobby, { pid: self.id });
        self._ready();
      });
    };
    ws.onmessage = function (e) {
      var msg;
      try { msg = JSON.parse(e.data); } catch (err) { return; }
      if (msg.topic === 'phoenix') { if (msg.ref === pendingBeat) pendingBeat = null; return; }
      var ch = self._channels[msg.topic];
      if (ch) self._onChannel(ch, msg);
    };
    ws.onclose = function () {
      clearInterval(beat);
      if (self._ws !== ws || self.destroyed) return;
      var wasOpen = self.open;
      self.open = false;
      self.disconnected = true;
      self._lobby = null;
      self._channels = {};
      self._emit('disconnected');
      self._closeConns(function () { return true; });
      if (!wasOpen) self._emit('error', { type: 'network' });
    };
  };

  Peer.prototype._ready = function () {
    this.open = true;
    this.disconnected = false;
    this._emit('open', this.id || this.inst);
  };

  Peer.prototype.reconnect = function () {
    if (this.destroyed || !this.disconnected) return;
    this.disconnected = false;
    this._connect();
  };

  Peer.prototype.destroy = function () {
    if (this.destroyed) return;
    this._closeConns(function () { return true; }, true);
    this.destroyed = true;
    this.open = false;
    var ws = this._ws;
    setTimeout(function () { try { ws.close(); } catch (e) {} }, 100);
  };

  Peer.prototype._push = function (topic, event, payload, joinRef) {
    var ref = String(++this._ref);
    if (this._ws && this._ws.readyState === 1) {
      this._ws.send(JSON.stringify({ topic: topic, event: event, payload: payload, ref: ref, join_ref: joinRef || null }));
    }
    return ref;
  };

  Peer.prototype._join = function (name, onJoined) {
    var topic = 'realtime:tinkiplay:' + name;
    var ch = { topic: topic, onJoined: onJoined, presence: {}, synced: false, waiting: [] };
    this._channels[topic] = ch;
    ch.joinRef = String(this._ref + 1);
    this._push(topic, 'phx_join', {
      config: {
        private: false,
        broadcast: { self: false, ack: false },
        presence: { enabled: name.indexOf('lobby:') === 0, key: this.inst }
      }
    }, ch.joinRef);
    return ch;
  };

  Peer.prototype._leave = function (ch) {
    if (!ch || this._channels[ch.topic] !== ch) return;
    this._push(ch.topic, 'phx_leave', {}, ch.joinRef);
    delete this._channels[ch.topic];
  };

  Peer.prototype._broadcast = function (ch, event, payload) {
    this._push(ch.topic, 'broadcast', { type: 'broadcast', event: event, payload: payload }, ch.joinRef);
  };

  Peer.prototype._track = function (ch, meta) {
    this._push(ch.topic, 'presence', { type: 'presence', event: 'track', payload: meta }, ch.joinRef);
  };

  Peer.prototype._onChannel = function (ch, msg) {
    var p = msg.payload || {};
    if (msg.event === 'phx_reply') {
      if (msg.ref !== ch.joinRef) return;
      if (p.status !== 'ok') {
        console.warn('[Sala] Supabase rechazó el canal', p.response);
        this._ws.close();
      } else if (ch.onJoined) {
        var done = ch.onJoined;
        ch.onJoined = null;
        done();
      }
    } else if (msg.event === 'phx_error' || msg.event === 'phx_close') {
      this._ws.close(); // se vuelve a entrar desde cero
    } else if (msg.event === 'presence_state') {
      ch.presence = {};
      for (var key in p) ch.presence[key] = p[key].metas;
      ch.synced = true;
      ch.waiting.splice(0).forEach(function (fn) { fn(); });
    } else if (msg.event === 'presence_diff') {
      this._onDiff(ch, p.joins || {}, p.leaves || {});
    } else if (msg.event === 'broadcast') {
      this._onBroadcast(ch, p.event, p.payload || {});
    }
  };

  Peer.prototype._onDiff = function (ch, joins, leaves) {
    var gone = [];
    Object.keys(joins).forEach(function (key) {
      ch.presence[key] = (ch.presence[key] || []).concat(joins[key].metas);
    });
    Object.keys(leaves).forEach(function (key) {
      var refs = leaves[key].metas.map(function (m) { return m.phx_ref; });
      var rest = (ch.presence[key] || []).filter(function (m) { return refs.indexOf(m.phx_ref) === -1; });
      if (rest.length) ch.presence[key] = rest;
      else { delete ch.presence[key]; gone.push(key); }
    });
    if (gone.length) this._closeConns(function (c) { return gone.indexOf(c._remote) !== -1; });
  };

  Peer.prototype._onBroadcast = function (ch, event, data) {
    var self = this;
    if (event === 'knock') { // solo el anfitrión: alguien quiere entrar
      if (!self.id || data.to !== self.id || self._conns[data.c]) return;
      var conn = self._newConn(data.c, data.from);
      conn._channel = self._join('conn:' + data.c, function () {
        conn.open = true;
        self._emit('connection', conn);
        self._broadcast(conn._channel, 'accept', { c: conn._cid });
        conn._emit('open');
      });
      return;
    }
    var c = self._conns[data.c];
    if (!c || c._channel !== ch) return;
    if (event === 'accept' && !self.id && !c.open) { c.open = true; c._emit('open'); }
    else if (event === 'data' && c.open) c._emit('data', data.d);
    else if (event === 'close') c._drop();
  };

  Peer.prototype._newConn = function (cid, remote) {
    var self = this;
    var conn = emitter({ _cid: cid, _remote: remote, _channel: null, open: false, viaServer: true });
    conn.send = function (d) {
      if (conn.open) self._broadcast(conn._channel, 'data', { c: cid, d: d });
    };
    conn._drop = function () {
      if (self._conns[cid] !== conn) return;
      delete self._conns[cid];
      var wasOpen = conn.open;
      conn.open = false;
      self._leave(conn._channel);
      if (wasOpen) conn._emit('close');
    };
    conn.close = function () {
      if (self._conns[cid] !== conn) return;
      if (conn.open) self._broadcast(conn._channel, 'close', { c: cid });
      conn._drop();
    };
    self._conns[cid] = conn;
    return conn;
  };

  Peer.prototype._closeConns = function (match, notify) {
    var self = this;
    Object.keys(self._conns).forEach(function (cid) {
      var c = self._conns[cid];
      if (c && match(c)) { if (notify) c.close(); else c._drop(); }
    });
  };

  // Invitado: entrar a la sala del anfitrión
  Peer.prototype.connect = function (hostId) {
    var self = this;
    var conn = self._newConn(randomId(), null);

    function knock() {
      if (self._conns[conn._cid] !== conn) return;
      var lobby = self._lobby;
      var host = Object.keys(lobby.presence).filter(function (key) {
        return lobby.presence[key].some(function (m) { return m.pid === hostId; });
      }).pop();
      if (!host) {
        conn._drop();
        self._emit('error', { type: 'peer-unavailable' });
        return;
      }
      conn._remote = host;
      conn._channel = self._join('conn:' + conn._cid, function () {
        self._broadcast(lobby, 'knock', { to: hostId, from: self.inst, c: conn._cid });
      });
    }

    var name = 'lobby:' + hostId;
    var lobby = self._lobby;
    if (!lobby || lobby.topic !== 'realtime:tinkiplay:' + name) {
      self._leave(lobby);
      lobby = self._lobby = self._join(name, function () { self._track(self._lobby, {}); });
    }
    if (lobby.synced) knock(); else lobby.waiting = [knock];
    return conn;
  };

  window.TinkiSupabasePeer = Peer;
})();
