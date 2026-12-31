// ============================================================
// Minijuegos 3D de Tinki Party · base común
//
// Cada juego vive en su archivo (mg-*.js) y se registra con:
//   id, name, rules
//   online     necesita un celular por persona
//   min        fichas mínimas
//   setup(a)   anfitrión: prepara a.d (los datos) y publica
//   start(a)   anfitrión: termina la cuenta 3-2-1 y empieza
//   act(a, team, value)   anfitrión: algo que hizo un jugador
//   pad(c)     control: arma los botones en c.el; devuelve { update }
//   En lo que se publica, x.end muestra un reloj con lo que falta.
//   rows(x)    respaldo sin 3D: [{ name, value 0..1, text }]
//   arena(k)   escena 3D: { scene, camera, update(x, dt, t), resize }
//
// - El anfitrión guarda todo en a.d y comparte lo que devuelve pub(d)
//   solo cuando llama a a.publish(): así no se gasta la cuota de la sala.
// - Los tiempos se cuentan desde que empezó el juego. Cada pantalla
//   calcula por su cuenta lo que se mueve entre un aviso y otro.
// ============================================================
(function () {
  'use strict';

  var END_MS = 2600; // el final se ve en la escena antes del resultado
  var games = {};

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* ==========================================================================
     ANFITRIÓN
     host: { mg, offline, hands, online(name), changed, finish(text, effects), alive }
     ========================================================================== */
  function api(host) {
    var mg = host.mg, g = games[mg.id], timers = [];
    var a = {
      d: mg.data, players: mg.players, offline: host.offline, online: host.online, members: host.members, hands: host.hands || 1,
      now: function () { return mg.t0 ? performance.now() - mg.t0 : 0; },
      publish: function () { mg.x = g.pub(a.d, a); mg.x.t = Math.round(a.now()); host.changed(); },
      after: function (ms, fn) { timers.push(setTimeout(function () { if (host.alive() && !a.over) fn(); }, ms)); },
      every: function (ms, fn) { timers.push(setInterval(function () { if (host.alive() && !a.over) fn(); }, ms)); },
      stop: function () { a.over = true; timers.forEach(function (t) { clearTimeout(t); clearInterval(t); }); timers = []; },
      // Se acabó: la escena muestra el final y después sale el resultado
      finish: function (text, effects) {
        if (a.over) return;
        a.over = true;
        a.publish();
        mg.step = 'end';
        host.changed();
        setTimeout(function () { if (host.alive()) { a.stop(); host.finish(text, effects); } }, END_MS);
      }
    };
    return a;
  }

  /* ==========================================================================
     PANTALLA EN VIVO: se arma una vez y luego solo se actualiza, para que un
     botón apretado no se pierda cuando otro jugador hace algo
     o: { pub, me, tv, remote, host, send, stage }
     ========================================================================== */
  function live(o) {
    var mg = o.pub.mg, g = games[mg.id];
    var v = { key: keyOf(o.pub), el: el('section', 'mgx mgx--' + mg.id + (o.remote ? ' mgx--remote' : o.tv ? ' mgx--tv' : '')) };
    var offset = Infinity, x = mg.x, step = mg.step, last = null;
    v.clock = function () { return step === 'ready' || offset === Infinity ? 0 : Math.max(0, performance.now() - offset); };

    if (!o.remote) {
      v.stage = el('div', 'mgx__stage');
      v.el.appendChild(v.stage);
    }
    var name = v.el.appendChild(el('p', 'mgx__name', mg.name));
    name.setAttribute('role', 'heading');
    // Reloj: aparece solo en los juegos que publican x.end
    var time = v.el.appendChild(el('p', 'mgx__time'));
    var ticking = setInterval(function () {
      var left = step === 'play' && x && x.end ? Math.max(0, Math.ceil((x.end - v.clock()) / 1000)) : null;
      var text = left === null ? '' : String(left);
      if (time.textContent === text) return;
      time.textContent = text;
      time.classList.toggle('is-low', left !== null && left <= 5);
    }, 150);
    var count = v.el.appendChild(el('p', 'mgx__count'));
    count.setAttribute('aria-live', 'assertive');
    var pad = null, c = null;
    if (!o.tv) {
      c = {
        el: v.el.appendChild(el('div', 'mgx__pad')), make: el, clock: v.clock, offline: o.pub.offline, me: o.me, players: mg.players,
        token: function (n) { return o.pub.players.filter(function (p) { return p.name === n; })[0]; },
        playing: function () { return step === 'play'; },
        act: function (value) { o.send('mg-act', value); },
        // Mientras juegas, tu control ocupa el sitio de la escena; al terminar vuelve
        focus: function (on) { if (o.remote || v.focused === on) return; v.focused = on; v.el.classList.toggle('is-focus', on); if (!on) paint(); },
        buzz: function (ms) { if (navigator.vibrate) navigator.vibrate(ms); }
      };
      if (o.pub.offline || mg.players.indexOf(o.me) !== -1) pad = g.pad(c);
      else c.el.appendChild(el('p', 'mgx__wait', 'Entras en la siguiente ronda.'));
    }

    v.update = function (pub) {
      var m = pub.mg, was = step;
      last = pub;
      step = m.step;
      x = m.x;
      if (step !== 'ready') offset = was === 'ready' ? performance.now() - x.t : Math.min(offset, performance.now() - x.t);
      v.el.setAttribute('data-step', step);
      var n = step === 'ready' ? (m.remaining > 0 ? String(m.remaining) : '¡Ya!') : '';
      if (count.textContent !== n) {
        count.textContent = n;
        if (n && count.animate) count.animate([{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' });
      }
      if (step === 'play' && was === 'ready' && pad) c.buzz(60);
      if (pad) pad.update(x, step);
      if (!v.focused) paint();
    };
    function paint() {
      if (!v.stage || !last) return;
      var pub = last, m = pub.mg, view = window.Tinki3D && window.Tinki3D.stage(m, pub, { tv: o.tv, clock: v.clock });
      if (view) { if (view.parentNode !== v.stage) v.stage.replaceChildren(view); }
      else flat(v.stage, g.rows(x, pub.players), pub);
    }
    v.destroy = function () { clearInterval(ticking); if (pad && pad.destroy) pad.destroy(); };
    v.update(o.pub);
    return v;
  }
  function keyOf(pub) { return [pub.mg.id, pub.round, pub.turn, pub.mg.players.join()].join('|'); }

  // Sin 3D: una barra por jugador
  function flat(root, rows, pub) {
    root.textContent = '';
    var list = root.appendChild(el('ul', 'mgx-flat'));
    rows.forEach(function (r) {
      var li = list.appendChild(el('li'));
      var p = pub.players.filter(function (q) { return q.name === r.name; })[0];
      li.style.setProperty('--tc', p ? window.TinkiParty.tokens[p.token].color : '#f4b93f');
      li.style.setProperty('--v', Math.max(0, Math.min(1, r.value)));
      li.appendChild(el('strong', '', r.name));
      li.appendChild(el('span', '', r.text));
    });
  }

  window.TinkiMg = {
    games: games,
    add: function (g) { games[g.id] = g; },
    // Los que pueden salir en el sorteo de fin de ronda
    available: function (players, offline) {
      return Object.keys(games).filter(function (id) { return !(games[id].online && offline) && players >= (games[id].min || 2); });
    },
    api: api, live: live, keyOf: keyOf
  };
})();
