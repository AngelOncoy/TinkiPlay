// ============================================================
// Navegación del celular
// - El botón o gesto "atrás" vuelve a la pantalla anterior en vez
//   de sacar de la app. Cada pantalla tiene un nivel (jugadores 0,
//   menú 1, juegos 2) y el historial del navegador lo refleja.
// - Mantiene la pantalla encendida mientras se está jugando.
//
// Escucha 'tinki:screen', que script.js emite en cada cambio.
// ============================================================
(function () {
  'use strict';

  var ROOT = 'screen-players';
  var MENU = 'screen-menu';
  var GUEST = 'screen-guest';
  var BOOT = Math.random().toString(36).slice(2); // distingue entradas de antes de recargar
  var pending = false; // hay un history.go() propio en camino
  var fromPop = false; // el cambio de pantalla lo pidió el botón atrás
  var started = false;

  function $(id) { return document.getElementById(id); }
  function activeId() { var s = document.querySelector('.screen.active'); return s ? s.id : ROOT; }

  // La pantalla anterior es la misma a la que lleva la flecha "Volver"
  function parentOf(id) {
    var back = document.querySelector('#' + id + ' .btn-back');
    return back ? back.getAttribute('data-target') : ROOT;
  }
  function pathTo(id) {
    var path = [id];
    while (path[0] !== ROOT) path.unshift(parentOf(path[0]));
    return path;
  }
  function entry() {
    var s = history.state;
    return s && s.tinki ? s : { depth: 0, id: ROOT, boot: BOOT };
  }
  function write(method, id, depth) {
    history[method]({ tinki: true, id: id, depth: depth, boot: BOOT }, '');
  }
  function travel(delta) { pending = true; history.go(delta); }

  function syncHistory(id) {
    var path = pathTo(id), from = entry().depth, to = path.length - 1;
    if (to < from) { travel(to - from); return; }
    if (to === from) { write('replaceState', id, to); return; }
    for (var d = from + 1; d <= to; d++) write('pushState', path[d], d);
  }

  /* ---------------------------------------------------------- botón atrás */
  function openDialog() {
    var open = document.querySelector('.rg-modal:not(.hidden)');
    return open && open.querySelector('[data-dismiss]');
  }

  window.addEventListener('popstate', function () {
    if (pending) {
      pending = false;
      syncHistory(activeId());
      cleanUrl();
      return;
    }
    var now = activeId(), depth = pathTo(now).length - 1, to = entry();

    // Entradas de antes de recargar: ese juego ya no está en memoria
    if (to.boot !== BOOT && to.depth > 0) { travel(depth - to.depth || -to.depth); return; }

    if (to.depth < depth) {
      var dismiss = openDialog();
      if (dismiss) { travel(depth - to.depth); dismiss.click(); return; }
      if (now === GUEST) { travel(depth - to.depth); askLeave(); return; }
    }
    fromPop = true;
    window.TinkiPlay.showScreen(to.id);
    cleanUrl();
  });

  // Al volver al inicio, el link de la sala ya no debe quedar en la dirección
  function cleanUrl() {
    if (activeId() === ROOT && location.search.indexOf('sala=') !== -1) {
      history.replaceState(history.state, '', location.pathname);
    }
  }

  /* ------------------------------------------------- salir de una sala */
  function askLeave() {
    $('leave-modal').classList.remove('hidden');
    $('btn-leave-cancel').focus();
  }
  function closeLeave() { $('leave-modal').classList.add('hidden'); }
  $('btn-leave-cancel').addEventListener('click', closeLeave);
  $('btn-leave-ok').addEventListener('click', function () { closeLeave(); $('btn-g-leave').click(); });
  $('btn-leave-menu').addEventListener('click', function () { closeLeave(); window.TinkiPlay.mp.remote('tv-menu'); });
  $('leave-modal').addEventListener('click', function (e) { if (e.target === this) closeLeave(); });
  $('leave-modal').addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLeave(); });

  /* ------------------------------------------------- pantalla encendida */
  var IDLE = [ROOT, MENU, 'screen-join'];
  var lock = null, asking = false;
  function playing() { return IDLE.indexOf(activeId()) === -1; }
  function updateWake() {
    if (!('wakeLock' in navigator)) return;
    if (!playing()) {
      if (lock) { lock.release().catch(function () {}); lock = null; }
      return;
    }
    if (lock || asking || document.visibilityState !== 'visible') return;
    asking = true;
    navigator.wakeLock.request('screen').then(function (l) {
      asking = false;
      lock = l;
      l.addEventListener('release', function () { if (lock === l) lock = null; });
      if (!playing()) updateWake();
    }).catch(function () { asking = false; }); // batería baja o sin permiso
  }
  document.addEventListener('visibilitychange', updateWake);

  /* -------------------------------------------------------------- inicio */
  // Al volver desde minijuegos.html el navegador recarga la página: se regresa al menú
  function cameBackToMenu() {
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    return nav && nav.type === 'back_forward' && entry().id === MENU;
  }

  document.addEventListener('tinki:screen', function (e) {
    updateWake();
    if (fromPop) { fromPop = false; return; }
    if (!started) {
      started = true;
      if (cameBackToMenu()) {
        setTimeout(function () { if (activeId() === ROOT) window.TinkiPlay.showScreen(MENU); }, 0);
        return;
      }
    }
    if (!pending) syncHistory(e.detail);
  });
})();
