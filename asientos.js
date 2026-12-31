// ============================================================
// Un celular, varios jugadores: quien no tiene celular juega en el
// de otro (la sala sabe en cuál, ver multiplayer.js).
//
// - Decide a nombre de quién está la pantalla: al que le toca actuar
//   de los que comparten este celular, o su dueño si no le toca a nadie.
// - Muestra los nombres para cambiar a mano.
// - Si lo que sigue es secreto (cartas, misión), lo tapa hasta que
//   la persona confirme que ya tiene el celular.
//
// Cada juego puede traer:
//   needs(pub)         nombres que tienen algo que hacer ahora
//   secret(pub, name)  ¿lo que vería esa persona es secreto?
//   linger(pub)        espera antes de cambiar, en ms
// ============================================================
(function () {
  'use strict';

  var LINGER_MS = 1200; // para alcanzar a ver lo que uno mismo jugó
  var S = null;         // { key, seat, open, timer, next, held }
  var used = false;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  var bar = el('div', 'seat-bar');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Quién juega en este celular');
  var cover = el('div', 'seat-cover');

  function go(name) {
    clearTimeout(S.timer);
    S.timer = S.next = null;
    if (S.seat !== name) S.open = false;
    S.seat = name;
  }

  // o: { key, names, needs, secret(name), linger, redraw }
  function pick(o) {
    if (o.names.length < 2) { drop(); return o.names[0]; }
    var mine = o.needs.filter(function (n) { return o.names.indexOf(n) !== -1; });
    if (!S || S.key !== o.key) {
      drop();
      S = { key: o.key, seat: mine[0] || o.names[0], timer: null, next: null, held: null };
      S.open = S.seat === o.names[0];
    }
    S.redraw = o.redraw;
    if (o.names.indexOf(S.seat) === -1) go(o.names[0]);
    var sig = o.needs.join('|');
    if (S.held !== null && S.held !== sig) S.held = null; // lo elegido a mano vale hasta que cambie el turno
    var want = S.held !== null || mine.indexOf(S.seat) !== -1 ? S.seat : mine[0] || o.names[0];
    if (want === S.seat) { clearTimeout(S.timer); S.timer = S.next = null; }
    else if (!S.open && o.secret(S.seat)) go(want); // sigue tapado: nadie está mirando
    else if (S.next !== want) {
      clearTimeout(S.timer);
      S.next = want;
      S.timer = setTimeout(function () { go(want); S.redraw(); }, o.linger || LINGER_MS);
    }
    return S.seat;
  }
  function drop() {
    if (S) clearTimeout(S.timer);
    S = null;
  }

  function show(root, o, draw) {
    used = true;
    var me = pick(o), shared = !!S;
    if (root._seat && root._seat !== me) { // otra persona: la pantalla se arma de nuevo
      if (root._live) { root._live.destroy(); root._live = null; }
      root._tu = null;
      root.textContent = '';
    }
    root._seat = me;
    var covered = shared && !S.open && o.secret(me);
    draw(me, covered);
    if (!shared) { bar.remove(); cover.remove(); return; }
    var table = root.querySelector(':scope > .tu');
    drawBar(o, me);
    if (table) { var info = table.querySelector('.tu-info'); if (bar.parentNode !== info) info.prepend(bar); }
    else if (root.previousElementSibling !== bar) root.before(bar);
    if (!covered) { cover.remove(); return; }
    drawCover(me);
    var home = table || root.parentNode;
    if (cover.parentNode !== home) home.appendChild(cover);
  }

  function drawBar(o, me) {
    var key = o.names.join('|') + '>' + me + '>' + o.needs.join('|');
    if (bar._key === key) return;
    bar._key = key;
    bar.textContent = '';
    o.names.forEach(function (n) {
      var b = el('button', 'seat-bar__name' + (n === me ? ' is-on' : '') + (o.needs.indexOf(n) !== -1 ? ' is-needed' : ''), n);
      b.type = 'button';
      b.setAttribute('aria-pressed', n === me ? 'true' : 'false');
      b.addEventListener('click', function () {
        if (!S || S.seat === n) return;
        go(n);
        S.held = o.needs.join('|');
        S.redraw();
      });
      bar.appendChild(b);
    });
  }
  function drawCover(me) {
    if (cover._who === me && cover.childNodes.length) return;
    cover._who = me;
    cover.textContent = '';
    cover.appendChild(el('p', 'seat-cover__text', 'Pásale el celular a ' + me));
    var b = el('button', 'btn btn-primary', 'Soy ' + me);
    b.type = 'button';
    b.addEventListener('click', function () { if (S) { S.open = true; S.redraw(); } });
    cover.appendChild(b);
  }

  window.TinkiSeats = {
    show: show,
    // Lo que rodea a un dibujo: si nadie llamó a show, no queda nada a la vista
    begin: function () { used = false; },
    end: function () { if (!used) { drop(); bar.remove(); cover.remove(); } }
  };
})();
