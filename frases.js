/* ==========================================================================
   TinkiPlay · Tus frases
   Cada grupo agrega las suyas a los juegos de frases. Se guardan en este
   celular y salen mezcladas con las del juego, sin repetirse.
   En una sala, los invitados suman las suyas desde su celular: esas duran
   lo que dura la sala abierta y no se guardan en el celular del anfitrión.
   ========================================================================== */
(function () {
  'use strict';

  var KEY = 'tinkiplay_frases', MAX = 100, LEN = 140, PER_GUEST = 40;
  var DECKS = [
    { id: 'yoNunca', name: 'Yo nunca nunca', hint: 'he llegado tarde a mi cumpleaños', wrap: function (t) { return 'Yo nunca nunca ' + low(t.replace(/^yo\s+nunca(\s+nunca)?\s*,?\s*/i, '')).replace(/\.$/, ''); } },
    { id: 'masProbable', name: 'Más probable', hint: 'se olvide de este juego mañana', wrap: function (t) { return '¿Quién es más probable que ' + low(t.replace(/^¿?\s*qui[eé]n\s+es\s+(el\s+|la\s+)?m[aá]s\s+probable\s+(de\s+)?que\s*/i, '')).replace(/[?.]+$/, '') + '?'; } },
    { id: 'verdad', name: 'Verdad', hint: '¿Qué pasó de verdad en el viaje?', wrap: function (t) { return /\?$/.test(t) ? (/¿/.test(t) ? t : '¿' + t) : t; } },
    { id: 'reto', name: 'Reto', hint: 'Imita a tu jefe por 20 segundos', wrap: up },
    { id: 'toman', name: 'Toman los que…', hint: 'llegaron en combi', wrap: function (t) { return /^toma/i.test(t) ? up(t) : 'Toman los que ' + low(t.replace(/^los\s+que\s+/i, '')); } },
    { id: 'papa', name: 'Papa Caliente', hint: 'Cosas que dice Beto', wrap: up }
  ];
  function low(t) { return /^[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ]/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1); }
  function up(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function deck(id) { return DECKS.filter(function (d) { return d.id === id; })[0]; }
  function clean(t) { return String(t || '').replace(/\s+/g, ' ').trim().slice(0, LEN); }

  var mine = {}, room = {}; // room: { mazo: [{ who, text }] }
  try { mine = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  DECKS.forEach(function (d) {
    mine[d.id] = Array.isArray(mine[d.id]) ? mine[d.id].filter(function (t) { return typeof t === 'string'; }).slice(0, MAX) : [];
    room[d.id] = [];
  });
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch (e) {}
    changed();
  }
  function changed() { count(); document.dispatchEvent(new CustomEvent('tinki:frases')); }
  function total() { return DECKS.reduce(function (n, d) { return n + mine[d.id].length; }, 0); }

  window.TinkiFrases = {
    // Las propias más las que mandaron los invitados, sin repetir
    of: function (id) {
      return (mine[id] || []).concat((room[id] || []).map(function (r) { return r.text; })).filter(function (t, i, all) { return all.indexOf(t) === i; });
    },
    // Llega del celular de un invitado: se revisa todo de nuevo
    fromGuest: function (who, list) {
      if (!Array.isArray(list)) return;
      var before = JSON.stringify(room);
      DECKS.forEach(function (d) { room[d.id] = room[d.id].filter(function (r) { return r.who !== who; }); });
      list.slice(0, PER_GUEST).forEach(function (m) {
        var d = m && deck(m.d), t = d && clean(m.t);
        if (t && t.length > 2) room[d.id].push({ who: who, text: t });
      });
      if (JSON.stringify(room) !== before) changed();
    },
    clearRoom: function () { DECKS.forEach(function (d) { room[d.id] = []; }); changed(); },
    open: open
  };

  /* ------------------------------------------------------------- pantalla */
  var $ = function (id) { return document.getElementById(id); };
  var at = 'yoNunca', undo = null, box = $('frases');
  function guest() { return window.TinkiPlay.mp && window.TinkiPlay.mp.isGuest(); }
  // El invitado manda su lista completa cada vez: agregar y borrar se ven igual
  function share() {
    if (!guest()) return;
    var list = [];
    DECKS.forEach(function (d) { mine[d.id].forEach(function (t) { list.push({ d: d.id, t: t }); }); });
    window.TinkiPlay.mp.sendPhrases(list.slice(-PER_GUEST));
  }
  function count() {
    var n = total(), c = $('frases-count');
    if (c) c.textContent = n ? n + (n === 1 ? ' frase agregada' : ' frases agregadas') : 'Agrega los chistes de tu grupo';
  }
  function open(id) {
    if (id && deck(id)) at = id;
    undo = null;
    say(guest() ? 'Lo que agregues aquí también entra a esta sala.' : 'Salen mezcladas con las del juego.');
    draw();
    if (!box.open) box.showModal();
    share();
  }
  function say(text) { $('frases-msg').textContent = text; }
  function draw() {
    var tabs = $('frases-tabs'), list = $('frases-list'), d = deck(at);
    tabs.textContent = ''; list.textContent = '';
    DECKS.forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (k.id === at ? ' chip--selected' : '');
      b.setAttribute('aria-pressed', k.id === at ? 'true' : 'false');
      b.textContent = k.name + (mine[k.id].length ? ' ' + mine[k.id].length : '');
      b.addEventListener('click', function () { at = k.id; undo = null; draw(); });
      tabs.appendChild(b);
    });
    $('frases-input').placeholder = 'Ej.: ' + d.hint;
    $('frases-undo').classList.toggle('hidden', !undo);
    if (!mine[at].length) {
      var empty = document.createElement('li');
      empty.className = 'frases__empty';
      empty.textContent = 'Todavía no hay frases tuyas en este juego.';
      list.appendChild(empty);
    }
    mine[at].slice().reverse().forEach(function (t) {
      var li = document.createElement('li'), p = document.createElement('span'), x = document.createElement('button');
      p.textContent = t;
      x.type = 'button'; x.className = 'frases__del'; x.setAttribute('aria-label', 'Borrar: ' + t);
      x.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-x"/></svg>';
      x.addEventListener('click', function () {
        undo = { deck: at, index: mine[at].indexOf(t), text: t };
        mine[at].splice(undo.index, 1);
        save(); share(); say('Frase borrada.'); draw();
        $('frases-undo').focus();
      });
      li.appendChild(p); li.appendChild(x); list.appendChild(li);
    });
  }

  $('frases-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $('frases-input'), raw = clean(input.value);
    if (raw.length < 3) { say('Escribe una frase un poco más larga.'); return; }
    var t = clean(deck(at).wrap(raw));
    if (mine[at].some(function (o) { return o.toLowerCase() === t.toLowerCase(); })) { say('Esa ya la tienes.'); return; }
    if (mine[at].length >= MAX) { say('Llegaste a ' + MAX + ' en este juego. Borra alguna para agregar más.'); return; }
    mine[at].push(t);
    input.value = ''; undo = null;
    save(); share(); say('Agregada.'); draw();
    input.focus();
  });
  $('frases-undo').addEventListener('click', function () {
    if (!undo) return;
    mine[undo.deck].splice(undo.index, 0, undo.text);
    at = undo.deck; undo = null;
    save(); share(); say('Listo, la recuperaste.'); draw();
    $('frases-input').focus();
  });
  $('frases-close').addEventListener('click', function () { box.close(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-frases]');
    if (b) open(b.getAttribute('data-frases'));
  });
  count();
})();
