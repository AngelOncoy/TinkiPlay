// ============================================================
// Modo tele: la compu o el televisor es la pantalla y cada
// celular es un control.
//
// - La tele abre la sala sin ser un jugador. El primer celular que
//   entra (el capitán) elige el juego y maneja lo que en una sala
//   normal toca el anfitrión. Si se va, el control pasa al siguiente.
// - En los juegos de un solo celular, el capitán ve los mismos
//   botones que hay en la tele y al tocarlos los presiona allá.
// - Los minijuegos (minijuegos.html) corren dentro de esta misma página:
//   en la tele el mapa y en cada celular su control. La sala no se corta.
// - Teclado: espacio aprieta el botón principal y Esc vuelve.
// ============================================================
(function () {
  'use strict';

  var T = window.TinkiPlay;
  var MENU = 'screen-menu', LOBBY = 'screen-players';

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function active() { return document.querySelector('.screen.active'); }
  function isTv() { return T.mp.isTv(); }
  function usable(b) { return !b.disabled && b.offsetParent !== null; }
  function list(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

  /* ==========================================================================
     LO QUE VE EL CAPITÁN (viaja en cada foto del estado)
     ========================================================================== */
  // Botones de la tele que el capitán puede tocar: primero los de un aviso abierto
  function pressable() {
    var modal = list(document, '.rg-modal:not(.hidden)')[0];
    if (modal) return list(modal, 'button').filter(usable);
    var s = active();
    if (s.id !== 'screen-statement' && !s.hasAttribute('data-mirror')) return [];
    return list(s, '.app-footer .btn, .content .chip, .content .link-btn').filter(function (b) { return usable(b) && b.id !== 'btn-statement-exit'; });
  }
  function labelOf(b) { return b.textContent.trim(); }
  function cards() { return list($('game-grid'), '.game-card'); }
  function miniOf(card) { return new URLSearchParams((card.getAttribute('href') || '').split('?')[1]).get('juego'); }
  function idOf(card) { return card.getAttribute('data-game') || 'mini-' + miniOf(card); }

  function remote() {
    var modal = list(document, '.rg-modal:not(.hidden)')[0];
    var out = {
      title: modal ? (modal.querySelector('.rg-modal__title') || {}).textContent : null,
      buttons: pressable().map(function (b) { return { label: labelOf(b), main: b.classList.contains('btn-primary') }; })
    };
    var id = active().id;
    if (!modal && (id === MENU || id === LOBBY)) {
      out.games = cards().map(function (c) {
        return { id: idOf(c), mini: !!miniOf(c), title: c.querySelector('.game-card__title').textContent, range: c.querySelector('.game-card__players span').textContent, off: c.classList.contains('is-off-range') };
      });
      out.modes = ['mode-regla', 'mode-picante', 'mode-sonido'].map(function (m) {
        return { id: m, label: $(m).querySelector('.mode-row__title').textContent, on: $(m).getAttribute('aria-checked') === 'true' };
      });
    }
    return out;
  }

  // Lo que toca el capitán en su celular
  function act(action, value) {
    if (action === 'tv-menu') { T.showScreen(MENU); return; }
    if (action === 'tv-open') {
      var card = cards().filter(function (c) { return idOf(c) === value; })[0];
      // Un minijuego es un control por celular: los prestados no cuentan
      var on = T.mp.connected().filter(function (n) { return !card || !miniOf(card) || T.mp.phoneOf(n) === n; });
      if (card && on.length > 1) card.click();
      return;
    }
    if (action === 'tv-mode' && /^mode-(regla|picante|sonido)$/.test(value)) { $(value).click(); return; }
    if (action === 'tv-press') {
      var b = pressable().filter(function (x) { return labelOf(x) === value; })[0];
      if (b) b.click();
    }
  }

  // Panel del capitán en su celular
  function renderRemote(root, s, send) {
    root.textContent = '';
    var r = s.remote;
    var slim = !r.games && !r.buttons.length; // el juego ya tiene sus propios botones
    root.classList.toggle('tv-remote--slim', slim);
    if (!slim) root.appendChild(el('p', 'tv-remote__title', r.title || (r.games ? 'Tú tienes el control: elige el juego' : 'Tú tienes el control')));
    if (r.games) {
      var phones = s.online.length - Object.keys(s.mates).length;
      if (s.online.length < 2) root.appendChild(el('p', 'hint', 'Falta que entre alguien más. Que escanee el QR de la tele.'));
      var grid;
      r.games.forEach(function (g, i) {
        if (!i || g.mini !== r.games[i - 1].mini) {
          if (g.mini) root.appendChild(el('p', 'tv-remote__title', 'Minijuegos'));
          grid = root.appendChild(el('div', 'tv-remote__games'));
        }
        var b = el('button', 'tv-game' + (g.off ? ' is-off-range' : ''));
        b.type = 'button';
        b.disabled = (g.mini ? phones : s.online.length) < 2;
        b.appendChild(el('strong', '', g.title));
        b.appendChild(el('span', '', g.range + ' jugadores'));
        b.addEventListener('click', function () { send('tv-open', g.id); });
        grid.appendChild(b);
      });
      var modes = el('div', 'tv-remote__row');
      r.modes.forEach(function (m) {
        var b = el('button', 'chip' + (m.on ? ' chip--selected' : ''), m.label);
        b.type = 'button';
        b.setAttribute('aria-pressed', m.on ? 'true' : 'false');
        b.addEventListener('click', function () { send('tv-mode', m.id); });
        modes.appendChild(b);
      });
      root.appendChild(modes);
      return;
    }
    var row = el('div', 'tv-remote__row');
    r.buttons.forEach(function (x) {
      var b = el('button', 'btn ' + (x.main ? 'btn-primary' : 'btn-secondary'), x.label);
      b.type = 'button';
      b.addEventListener('click', function () { send('tv-press', x.label); });
      row.appendChild(b);
    });
    root.appendChild(row);
    if (r.title) return;
    var other = el('button', 'link-btn', 'Elegir otro juego');
    other.type = 'button';
    other.addEventListener('click', function () { send('tv-menu'); });
    root.appendChild(other);
  }

  /* ==========================================================================
     LA TELE: panel con el QR y quiénes están
     ========================================================================== */
  function renderSide() {
    if (!isTv()) return;
    var on = T.mp.connected(), cap = T.mp.captain();
    $('tv-code').textContent = $('mp-room-code').textContent;
    var qr = $('mp-qr').innerHTML;
    if ($('tv-qr')._src !== qr) { $('tv-qr')._src = qr; $('tv-qr').innerHTML = qr; }
    var ul = $('tv-players');
    ul.textContent = '';
    T.state.players.forEach(function (n) {
      var li = el('li', on.indexOf(n) === -1 ? 'is-off' : '');
      li.appendChild(el('span', 'tv-players__name', n));
      if (on.indexOf(n) === -1) li.appendChild(el('small', '', 'sin conexión'));
      else if (T.mp.phoneOf(n) !== n) li.appendChild(el('small', '', 'con ' + T.mp.phoneOf(n)));
      else if (n === cap) li.appendChild(el('small', 'is-cap', 'tiene el control'));
      ul.appendChild(li);
    });
    $('tv-wait').textContent = !on.length ? 'Escanea el QR con tu celular para entrar.'
      : on.length < 2 ? 'Falta que entre alguien más.'
      : cap + ' elige el juego desde su celular.';
  }

  /* ==========================================================================
     MINIJUEGOS: la tele es el monitor y cada celular, un control
     ========================================================================== */
  var mini = null; // código de la partida en curso; cambia en cada una
  function frame(query, title) {
    var f = el('iframe', 'mini-frame');
    f.src = '/minijuegos.html?' + new URLSearchParams(query);
    f.title = title;
    f.allow = 'autoplay; fullscreen; screen-wake-lock';
    return f;
  }
  function openMini(card) {
    mini = Math.random().toString(36).slice(2).toUpperCase().replace(/[^A-Z0-9]/g, '').padEnd(5, 'X').slice(0, 5);
    $('mini-stage').replaceChildren(frame({ juego: miniOf(card), sala: mini, tele: $('mp-room-code').textContent }, card.querySelector('.game-card__title').textContent));
    T.showScreen('screen-mini');
  }
  $('game-grid').addEventListener('click', function (e) {
    var card = e.target.closest('a.game-card');
    if (!card || !isTv()) return;
    e.preventDefault();
    openMini(card);
  });
  document.addEventListener('tinki:screen', function (e) {
    if (e.detail === 'screen-mini' && mini) return;
    mini = null;
    $('mini-stage').textContent = '';
  });
  // En el celular: root guarda el control mientras dure la misma partida
  function renderPad(root, code, name, index) {
    if (root._mini === code) return;
    root._mini = code;
    root.replaceChildren(frame({ sala: code, nombre: name, ficha: index }, 'Control del minijuego'));
  }

  /* ==========================================================================
     TECLADO
     ========================================================================== */
  // El botón que haría avanzar el juego: el más visible de la pantalla o del aviso
  function mainButton() {
    var root = list(document, '.rg-modal:not(.hidden)')[0] || active();
    var all = list(root, '.btn').filter(usable);
    return all.filter(function (b) { return b.classList.contains('btn-primary'); }).pop() ||
      all.filter(function (b) { return b.classList.contains('btn-large') && b.id !== 'btn-statement-exit'; }).pop();
  }
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    var onControl = /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test((e.target.tagName || ''));
    if (e.key === ' ' && !onControl) {
      var s = active().id;
      if (s === LOBBY || s === MENU) return; // ahí el espacio solo desplaza
      var b = mainButton();
      if (b) { e.preventDefault(); b.click(); }
    } else if (e.key === 'Escape' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) {
      if (list(document, '.rg-modal:not(.hidden) [data-dismiss]').length || active().id !== LOBBY) history.back();
    }
  });
  // Con mouse, el foco no se queda en el botón: así el espacio sigue al juego
  document.addEventListener('pointerup', function (e) {
    var b = e.pointerType === 'mouse' && e.target.closest && e.target.closest('.btn');
    if (b) setTimeout(function () { b.blur(); }, 0);
  });

  $('btn-tv').addEventListener('click', function () { T.mp.createTv(); });
  $('btn-tv-full').addEventListener('click', function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
  });
  document.addEventListener('tinki:screen', renderSide);

  window.TinkiTele = { remote: remote, act: act, mini: function () { return mini; }, renderPad: renderPad, renderRemote: renderRemote, refresh: renderSide };
})();
