// ============================================================
// Menú de juegos
// - Pestañas: "Un celular", "Con sala" y "Minijuegos".
// - Los juegos que necesitan sala ofrecen crearla ahí mismo y,
//   cuando entran los amigos, "¡A jugar!" abre ese juego.
// ============================================================
(function () {
  'use strict';

  var T = window.TinkiPlay;
  var TAB_KEY = 'tinkiplay_menu_tab';
  var HINTS = {
    uno: 'Un solo celular que se pasa de mano en mano.',
    sala: 'Cada uno juega desde su celular.',
    mini: 'Cada celular es un control. Crean su propia sala al entrar.'
  };
  var tab = 'uno';
  var wasOnline = false;
  var wanted = null; // juego que se quiso abrir antes de tener sala

  function $(id) { return document.getElementById(id); }
  function online() { return document.body.classList.contains('room-online'); }

  function renderTab() {
    document.querySelectorAll('.game-tabs button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-tab') === tab ? 'true' : 'false');
    });
    document.querySelectorAll('#game-grid .game-card').forEach(function (c) {
      c.classList.toggle('hidden', c.getAttribute('data-tabs').split(' ').indexOf(tab) === -1);
    });
    $('menu-hint').textContent = HINTS[tab];
    $('menu-room').classList.toggle('hidden', tab !== 'sala' || online());
  }
  function setTab(next) {
    tab = next;
    try { sessionStorage.setItem(TAB_KEY, tab); } catch (e) {}
    renderTab();
  }

  document.querySelector('.game-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) setTab(b.getAttribute('data-tab'));
  });

  /* ---------------------------------------------------------- crear sala */
  function gameTitle(card) { return card.querySelector('.game-card__title').textContent; }
  function askRoom(card) {
    wanted = card;
    $('room-modal-text').textContent = card ? gameTitle(card) + ' se juega cada uno desde su celular' : 'Cada uno desde su celular';
    $('input-room-name').value = T.mp.lastName();
    $('room-modal').classList.remove('hidden');
    $('input-room-name').focus();
  }
  function closeRoomModal() { $('room-modal').classList.add('hidden'); }

  $('btn-menu-room').addEventListener('click', function () { askRoom(null); });
  $('btn-room-cancel').addEventListener('click', function () { wanted = null; closeRoomModal(); });
  $('room-modal').addEventListener('click', function (e) { if (e.target === this) $('btn-room-cancel').click(); });
  $('room-modal').addEventListener('keydown', function (e) { if (e.key === 'Escape') $('btn-room-cancel').click(); });
  $('form-room').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('input-room-name').value.trim();
    if (!name) { $('input-room-name').focus(); return; }
    closeRoomModal();
    T.showScreen('screen-players');
    T.mp.create(name);
    $('btn-go-menu').textContent = wanted ? 'Jugar ' + gameTitle(wanted) : '¡A jugar!';
    $('mp-room').scrollIntoView({ block: 'start' });
  });

  // En captura: llega antes que el clic que abre cada juego
  $('game-grid').addEventListener('click', function (e) {
    var card = e.target.closest('[data-needs-room]');
    if (!card || online()) return;
    e.stopImmediatePropagation();
    askRoom(card);
  }, true);

  // script.js ya mostró el menú con este mismo clic
  $('btn-go-menu').addEventListener('click', function () {
    var card = wanted;
    wanted = null;
    this.textContent = '¡A jugar!';
    if (card && online()) card.click();
  });

  /* -------------------------------------------------------------- inicio */
  try { if (HINTS[sessionStorage.getItem(TAB_KEY)]) tab = sessionStorage.getItem(TAB_KEY); } catch (e) {}
  document.addEventListener('tinki:screen', function (e) {
    if (e.detail !== 'screen-menu') return;
    if (online() !== wasOnline) { // al abrir o cerrar la sala cambia lo que conviene ver
      wasOnline = online();
      setTab(wasOnline ? 'sala' : 'uno');
    } else renderTab();
  });
  renderTab();
})();
