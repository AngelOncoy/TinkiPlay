// ============================================================
// Menú de juegos
// - Pestañas: "Un celular", "Con sala" y "Minijuegos".
// - Los juegos que necesitan sala ofrecen crearla ahí mismo y,
//   cuando entran los amigos, "¡A jugar!" abre ese juego.
// - Los juegos por turnos piden quiénes juegan solo si faltan; se
//   puede seguir sin nombres ("Jugador 1", "Jugador 2"…).
// - Cada tarjeta dice para cuántos es: data-players="3-12" o "3+".
//   Con data-cap el juego no admite más; sin él, es lo recomendado.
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
  function isTv() { return document.body.classList.contains('is-tv'); }
  function online() { return document.body.classList.contains('room-online'); }

  /* ------------------------------------------------- para cuántos es */
  function rangeOf(card) {
    var p = card.getAttribute('data-players').split(/[-+]/);
    return { min: +p[0], max: p[1] ? +p[1] : Infinity };
  }
  function rangeText(r) { return r.max === Infinity ? r.min + ' o más' : r.min + ' a ' + r.max; }
  document.querySelectorAll('#game-grid .game-card').forEach(function (card) {
    var chip = document.createElement('span');
    chip.className = 'game-card__players';
    chip.innerHTML = T.icon('people') + '<span></span><span class="visually-hidden"> jugadores</span>';
    chip.children[1].textContent = rangeText(rangeOf(card));
    card.insertBefore(chip, card.querySelector('.game-card__chevron'));
  });
  // Si el grupo ya está anotado y no calza, la tarjeta lo dice sin bloquear
  function renderFit() {
    var count = T.state.players.length;
    document.querySelectorAll('#game-grid .game-card').forEach(function (card) {
      var r = rangeOf(card);
      // Los minijuegos arman su propia sala: esta lista no cuenta ahí
      var off = count > 1 && card.getAttribute('data-tabs') !== 'mini' && (count < r.min || count > r.max);
      card.classList.toggle('is-off-range', off);
    });
  }

  function renderTab() {
    renderFit();
    document.querySelectorAll('.game-tabs button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-tab') === tab ? 'true' : 'false');
    });
    document.querySelectorAll('#game-grid .game-card').forEach(function (c) {
      var tabs = c.getAttribute('data-tabs').split(' ');
      // En la tele van juntos; los minijuegos no, porque abren su propia sala
      c.classList.toggle('hidden', isTv() ? tabs[0] === 'mini' : tabs.indexOf(tab) === -1);
    });
    $('menu-hint').textContent = isTv() ? 'El juego se ve aquí y cada uno juega desde su celular.' : HINTS[tab];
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

  /* ------------------------------------------------- quiénes juegan */
  var MIN_NAMES = 2;
  var howMany = 4;
  function showCount() {
    $('names-count').textContent = howMany;
    $('btn-names-less').disabled = howMany <= MIN_NAMES;
    $('btn-names-more').disabled = howMany >= rangeOf(wanted).max;
  }
  function askNames(card) {
    wanted = card;
    var room = online();
    $('names-modal-title').textContent = gameTitle(card) + ' va por turnos';
    $('names-modal-text').textContent = room ? 'Falta que entre alguien a la sala' : '¿Cuántos son?';
    $('names-modal-note').textContent = room ? 'Que escaneen el QR con su celular.' : (card.hasAttribute('data-cap') ? 'Es para ' : 'Va mejor con ') + rangeText(rangeOf(card)) + ' jugadores. Sin nombres saldrán como Jugador 1, Jugador 2…';
    $('names-stepper').classList.toggle('hidden', room);
    $('btn-names-go').classList.toggle('hidden', room);
    $('btn-names-write').textContent = room ? 'Ver la sala' : 'Poner nombres';
    step(0); // ajusta al tope de este juego
    $('names-modal').classList.remove('hidden');
    $(room ? 'btn-names-write' : 'btn-names-go').focus();
  }
  function closeNames() { $('names-modal').classList.add('hidden'); }
  function step(delta) { howMany = Math.min(rangeOf(wanted).max, Math.max(MIN_NAMES, howMany + delta)); showCount(); }
  $('btn-names-less').addEventListener('click', function () { step(-1); });
  $('btn-names-more').addEventListener('click', function () { step(1); });
  $('btn-names-cancel').addEventListener('click', function () { wanted = null; closeNames(); });
  $('names-modal').addEventListener('click', function (e) { if (e.target === this) $('btn-names-cancel').click(); });
  $('names-modal').addEventListener('keydown', function (e) { if (e.key === 'Escape') $('btn-names-cancel').click(); });
  $('btn-names-go').addEventListener('click', function () {
    var list = T.state.players.slice(); // si había un nombre escrito, se respeta
    for (var n = 1; list.length < howMany; n++) {
      if (list.indexOf('Jugador ' + n) === -1) list.push('Jugador ' + n);
    }
    T.setPlayers(list);
    var card = wanted;
    wanted = null;
    closeNames();
    card.click();
  });
  $('btn-names-write').addEventListener('click', function () {
    closeNames();
    T.showScreen('screen-players');
    $('btn-go-menu').textContent = 'Jugar ' + gameTitle(wanted);
    if (!online()) $('input-player-name').focus();
  });

  // En captura: llega antes que el clic que abre cada juego
  $('game-grid').addEventListener('click', function (e) {
    var card = e.target.closest('.game-card');
    if (!card) return;
    var ask = card.hasAttribute('data-needs-room') && !online() ? askRoom
      : card.hasAttribute('data-needs-names') && T.state.players.length < MIN_NAMES ? askNames : null;
    if (!ask) return;
    e.stopImmediatePropagation();
    ask(card);
  }, true);

  // script.js ya mostró el menú con este mismo clic
  $('btn-go-menu').addEventListener('click', function () {
    var card = wanted;
    wanted = null;
    this.textContent = '¡A jugar!';
    if (card) card.click(); // si aún falta sala o gente, lo vuelve a preguntar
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
