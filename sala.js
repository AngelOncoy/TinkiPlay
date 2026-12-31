// ============================================================
// Sumar gente sin salir del juego
// - Botón en cada juego (y en la mesa de cartas): abre el QR, el
//   código, el enlace y la lista de quiénes están.
// - Sirve al anfitrión, a los invitados y, sin sala, para agregar
//   un nombre en los juegos por turnos.
// - Quien llega entra a la partida en curso: cada juego sabe cómo
//   (admit en tablero.js, tinkuno.js, golpeado.js…).
// ============================================================
(function () {
  'use strict';

  var T = window.TinkiPlay;
  var BY_TURNS = ['screen-todito', 'screen-carta-mayor', 'screen-rvs', 'screen-tinki']; // los que usan nombres sin sala
  var PHRASES = { 'screen-statement': '', 'screen-rvs': 'reto', 'screen-toman': 'toman', 'screen-papa': 'papa' };
  var $ = function (id) { return document.getElementById(id); };
  var box = $('sala'), drawn = null;

  function inRoom() { return T.mp.isHost() || T.mp.isGuest(); }
  function button(cls, label, iconName) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    if (iconName) { b.innerHTML = T.icon(iconName); b.setAttribute('aria-label', label); }
    else b.textContent = label;
    return b;
  }

  /* --------------------------------------------- botones en cada juego */
  document.querySelectorAll('.screen').forEach(function (s) {
    var back = s.querySelector('.app-header .btn-back[data-target="screen-menu"]');
    if (!back) return;
    var b = button('btn-invite' + (BY_TURNS.indexOf(s.id) === -1 ? ' only-room' : ''), 'Sumar gente', 'people');
    b.setAttribute('data-sala', '');
    s.querySelector('.app-header').appendChild(b);
    if (!(s.id in PHRASES)) return;
    var f = button('link-btn btn-more-frases', 'Agregar frases');
    f.setAttribute('data-frases', PHRASES[s.id]);
    s.querySelector('.content').appendChild(f);
  });
  document.addEventListener('tinki:screen', function (e) {
    if (e.detail === 'screen-statement') document.querySelector('#screen-statement .btn-more-frases').setAttribute('data-frases', T.state.statement.category || '');
  });
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-sala]')) open();
  });

  /* ------------------------------------------------------------ ventana */
  function open() {
    var room = inRoom();
    drawn = null;
    $('sala-title').textContent = room ? 'Sumar gente' : 'Jugadores';
    $('sala-room').classList.toggle('hidden', !room);
    $('sala-note').textContent = room ? 'Pueden entrar ahora mismo: la partida sigue.' : 'Quien agregues entra al final del orden, sin reiniciar.';
    $('sala-input').placeholder = room ? 'Alguien sin celular' : 'Nombre o apodo';
    if (room) {
      $('sala-code').textContent = T.mp.code();
      T.mp.drawQR($('sala-qr'));
    }
    draw();
    if (!box.open) box.showModal();
  }
  // Solo se redibuja si cambió alguien: así no se cierra un selector abierto
  function draw() {
    var people = inRoom() ? T.mp.roster() : T.state.players.map(function (n) { return { name: n, state: '' }; });
    var key = JSON.stringify(people);
    if (key === drawn) return;
    drawn = key;
    var ul = $('sala-list');
    ul.textContent = '';
    people.forEach(function (p) {
      var li = document.createElement('li'), name = document.createElement('span');
      name.className = 'mp-lobby__name';
      name.textContent = p.name;
      li.appendChild(name);
      var tag = inRoom() && T.mp.rosterTag(p.name);
      if (tag) li.appendChild(tag);
      ul.appendChild(li);
    });
  }
  document.addEventListener('tinki:players', function () { if (box.open) draw(); });

  $('sala-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $('sala-input'), name = input.value.trim();
    if (!name) return;
    input.value = '';
    if (inRoom()) { T.mp.addMate(name); return; }
    T.addPlayer(name);
    var tinki = window.TinkiParty;
    if (tinki && tinki.isActive() && $('screen-tinki').classList.contains('active')) tinki.admit();
  });
  $('sala-share').addEventListener('click', function () { T.mp.share(this); });
  $('sala-close').addEventListener('click', function () { box.close(); });

  /* -------------------------------------------------------- aviso corto */
  var toast = document.createElement('p'), timer = null;
  toast.className = 'sala-toast hidden';
  toast.setAttribute('role', 'status');
  document.body.appendChild(toast);
  T.toast = function (text) {
    T.sound.play('entra');
    clearTimeout(timer);
    toast.textContent = text;
    toast.classList.remove('hidden');
    timer = setTimeout(function () { toast.classList.add('hidden'); }, 3000);
  };
})();
