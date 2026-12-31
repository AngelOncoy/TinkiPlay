/* ==========================================================================
   TinkiPlay · juegos de un celular: Papa Caliente, Reto/Verdad/Shot,
   Toman los que… y el modo Regla global (sirve para cualquier juego).
   Usa la API mínima de script.js (window.TinkiPlay) y los mazos de
   party-decks.js.
   ========================================================================== */
(function () {
  'use strict';

  var T = window.TinkiPlay;
  if (!T) return;
  var $ = function (id) { return document.getElementById(id); };
  var hide = function (el, h) { el.classList.toggle('hidden', !!h); };

  function safeGet(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  }
  function safeSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  /* ------------------------------------------------------------------------
     Mazo sin repetir: no repite cartas hasta mostrarlas todas. `source`
     devuelve el arreglo vigente (así el modo picante puede sumar cartas).
     ------------------------------------------------------------------------ */
  function makeDeck(key, source) {
    var storeKey = 'tinkiplay_shown_' + key;
    return {
      draw: function () {
        var base = source(), own = window.TinkiFrases ? window.TinkiFrases.of(key) : [], pool = base.concat(own);
        var shown = safeGet(storeKey, []).filter(function (t) { return pool.indexOf(t) > -1; });
        var left = pool.filter(function (t) { return shown.indexOf(t) === -1; });
        if (!left.length) { shown = []; left = pool.slice(); }
        // Las que agregó el grupo salen seguido, cerca de una de cada tres
        var ours = left.filter(function (t) { return own.indexOf(t) > -1; }), rest = left.filter(function (t) { return own.indexOf(t) === -1; });
        if (!rest.length) { shown = shown.filter(function (t) { return base.indexOf(t) === -1; }); rest = base.slice(); }
        left = ours.length && Math.random() < 0.35 ? ours : rest;
        var pick = left[Math.floor(Math.random() * left.length)];
        shown.push(pick);
        safeSet(storeKey, shown);
        return pick;
      }
    };
  }
  // El modo picante (si existe) puede ampliar cada mazo
  function pack(name, base) {
    return function () {
      var extra = window.TinkiPicante && window.TinkiPicante.extra(name);
      return extra && extra.length ? base.concat(extra) : base;
    };
  }

  var decks = {
    papa: makeDeck('papa', pack('papa', PAPA_CATEGORIES)),
    verdad: makeDeck('verdad', pack('verdad', RVS_VERDADES)),
    reto: makeDeck('reto', pack('reto', RVS_RETOS)),
    toman: makeDeck('toman', pack('toman', TOMAN_LOS_QUE)),
    regla: makeDeck('regla', pack('regla', REGLAS_GLOBALES))
  };

  function tick() { if (T.turnTick) T.turnTick(); }

  /* ========================================================================
     SONIDO · tic-tac y explosión con WebAudio (sin archivos)
     ======================================================================== */
  var audio = null;
  function ctx() {
    if (!audio) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio = new AC();
    }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  function tickSound(high) {
    var a = ctx(); if (!a) return;
    var t = a.currentTime;
    var o = a.createOscillator(), g = a.createGain();
    o.type = 'square';
    o.frequency.value = high ? 1500 : 1100;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + 0.06);
  }
  function boomSound() {
    var a = ctx(); if (!a) return;
    var t = a.currentTime, len = Math.floor(a.sampleRate * 0.9);
    var buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    var src = a.createBufferSource(); src.buffer = buf;
    var f = a.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.8);
    var g = a.createGain(); g.gain.value = 0.9;
    src.connect(f).connect(g).connect(a.destination);
    src.start(t);
    var o = a.createOscillator(), og = a.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.5);
    og.gain.setValueAtTime(0.6, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(og).connect(a.destination); o.start(t); o.stop(t + 0.62);
  }

  /* ========================================================================
     PAPA CALIENTE
     ======================================================================== */
  var papa = { timer: null, start: 0, total: 0, phase: 'idle' };

  function papaOpen() {
    papaStop();
    papa.phase = 'idle';
    $('papa-category').textContent = decks.papa.draw();
    $('screen-papa').classList.remove('is-burning', 'is-boom');
    $('papa-status').textContent = 'Lean la categoría. Al encender, di algo de la categoría y pasa el celular a tu izquierda.';
    hide($('papa-result'), true);
    hide($('papa-idle-buttons'), false);
    hide($('btn-papa-again'), true);
    document.documentElement.style.setProperty('--papa-heat', '0');
    T.showScreen('screen-papa');
  }

  function papaStart() {
    ctx(); // el audio se habilita con este toque
    papa.phase = 'burning';
    papa.total = 15000 + Math.random() * 30000; // 15 a 45 s, oculto
    papa.start = performance.now();
    $('screen-papa').classList.add('is-burning');
    $('papa-status').textContent = 'Di una palabra y pasa el celular. ¡Rápido!';
    hide($('papa-idle-buttons'), true);
    papaLoop(true);
  }

  function papaLoop(first) {
    if (papa.phase !== 'burning') return;
    var p = Math.min(1, (performance.now() - papa.start) / papa.total);
    if (p >= 1) { papaBoom(); return; }
    // De ~0,7 s a ~0,12 s entre tics, más rápido al final
    var gap = 700 - 580 * Math.pow(p, 1.6);
    document.documentElement.style.setProperty('--papa-heat', p.toFixed(3));
    document.documentElement.style.setProperty('--papa-beat', Math.round(gap) + 'ms');
    if (!first) tickSound(p > 0.75);
    var stage = $('papa-stage');
    stage.classList.remove('is-beat'); void stage.offsetWidth; stage.classList.add('is-beat');
    papa.timer = setTimeout(papaLoop, gap);
  }

  function papaBoom() {
    papa.phase = 'boom';
    papaStop();
    boomSound();
    if (navigator.vibrate) navigator.vibrate([250, 80, 400]);
    $('screen-papa').classList.remove('is-burning');
    $('screen-papa').classList.add('is-boom');
    $('papa-status').textContent = '¡Explotó la papa!';
    var r = $('papa-result');
    T.paintResult(r, { who: 'Quien tiene el celular', what: 'toma', note: 'Un fondito o un shot', drink: true });
    T.keepInView(r);
    hide($('btn-papa-again'), false);
    tick();
  }

  function papaStop() { clearTimeout(papa.timer); papa.timer = null; }

  $('btn-papa-start').addEventListener('click', papaStart);
  $('btn-papa-other').addEventListener('click', function () { $('papa-category').textContent = decks.papa.draw(); });
  $('btn-papa-again').addEventListener('click', papaOpen);

  /* ========================================================================
     RETO, VERDAD O SHOT
     ======================================================================== */
  var rvs = { index: 0, phase: 'choose' };

  function rvsOpen() {
    if (rvs.who === undefined || T.state.players[rvs.index] !== rvs.who) { rvs.index = 0; rvsTurn(); } // volver del menú no reinicia
    T.showScreen('screen-rvs');
  }
  // Alguien entró o salió a media partida: el turno sigue siendo de la misma persona
  document.addEventListener('tinki:players', function () {
    var players = T.state.players;
    if (rvs.who === undefined || !players.length) return;
    var at = players[rvs.index] === rvs.who ? rvs.index : players.indexOf(rvs.who);
    if (at === -1) { rvsTurn(); return; }
    rvs.index = at;
    T.renderTurnRing($('rvs-ring'), players.length, at);
  });

  function rvsTurn() {
    var players = T.state.players;
    if (rvs.index >= players.length) rvs.index = 0;
    rvs.phase = 'choose';
    rvs.who = players[rvs.index];
    $('rvs-player').textContent = players[rvs.index];
    T.renderTurnRing($('rvs-ring'), players.length, rvs.index);
    hide($('rvs-card'), true);
    hide($('rvs-result'), true);
    $('rvs-status').textContent = players[rvs.index] + ', ¿verdad o reto?';
    rvsButtons();
  }

  function rvsButtons() {
    hide($('rvs-choose'), rvs.phase !== 'choose');
    hide($('rvs-answer'), rvs.phase !== 'card');
    hide($('btn-rvs-next'), rvs.phase !== 'done');
  }

  function rvsPick(kind) {
    if (rvs.phase !== 'choose') return;
    rvs.phase = 'card';
    var card = $('rvs-card');
    card.setAttribute('data-category', kind);
    $('rvs-label').textContent = kind === 'verdad' ? 'Verdad' : 'Reto';
    $('rvs-text').textContent = decks[kind].draw();
    hide(card, false);
    card.classList.remove('is-dealt'); void card.offsetWidth; card.classList.add('is-dealt');
    $('rvs-status').textContent = kind === 'verdad'
      ? 'Responde con la verdad o tómate el shot.'
      : 'Cúmplelo o tómate el shot.';
    rvsButtons();
  }

  function rvsShot() {
    if (rvs.phase !== 'card') return;
    rvs.phase = 'done';
    var r = $('rvs-result');
    T.showResult(r, { who: T.state.players[rvs.index], what: 'toma un shot', note: 'No quiso', drink: true });
    $('rvs-status').textContent = '';
    rvsButtons();
  }

  function rvsNext() {
    rvs.index = (rvs.index + 1) % T.state.players.length;
    tick();
    rvsTurn();
  }

  $('btn-rvs-verdad').addEventListener('click', function () { rvsPick('verdad'); });
  $('btn-rvs-reto').addEventListener('click', function () { rvsPick('reto'); });
  $('btn-rvs-shot').addEventListener('click', rvsShot);
  $('btn-rvs-done').addEventListener('click', function () { if (rvs.phase === 'card') rvsNext(); });
  $('btn-rvs-next').addEventListener('click', rvsNext);

  /* ========================================================================
     TOMAN LOS QUE…
     ======================================================================== */
  function tomanDraw(count) {
    var card = $('toman-card');
    $('toman-text').textContent = decks.toman.draw();
    card.classList.remove('is-dealt'); void card.offsetWidth; card.classList.add('is-dealt');
    if (count) tick();
  }
  function tomanOpen() { tomanDraw(false); T.showScreen('screen-toman'); }
  $('toman-card').addEventListener('click', function () { tomanDraw(true); });
  $('btn-toman-next').addEventListener('click', function () { tomanDraw(true); });

  /* ========================================================================
     MODO REGLA GLOBAL
     Botón flotante en cualquier juego y una regla nueva cada 5 turnos.
     Cada regla dura 10 minutos o hasta que salga la siguiente.
     ======================================================================== */
  var RULE_MS = 10 * 60 * 1000;
  var RULE_EVERY = 5;
  var MODE_KEY = 'tinkiplay_regla_global';
  var RULE_KEY = 'tinkiplay_regla_actual';
  var NO_FAB = ['screen-players', 'screen-menu', 'screen-guest', 'screen-join'];
  var rg = { on: !!safeGet(MODE_KEY, false), turns: 0, rule: safeGet(RULE_KEY, null) };

  var fab = $('rg-fab'), banner = $('rg-banner'), modal = $('rg-modal');

  function ruleActive() { return rg.rule && rg.rule.until > Date.now(); }
  function activeScreenId() { var s = document.querySelector('.screen.active'); return s ? s.id : ''; }

  function minutesLeft() { return Math.max(1, Math.ceil((rg.rule.until - Date.now()) / 60000)); }

  function renderRg() {
    if (rg.rule && !ruleActive()) { rg.rule = null; safeSet(RULE_KEY, null); }
    var screen = activeScreenId();
    var inGame = rg.on && NO_FAB.indexOf(screen) === -1 && !document.body.classList.contains('is-guest');
    hide(fab, !inGame);
    fab.classList.toggle('has-rule', !!ruleActive());
    var showBanner = inGame && ruleActive();
    hide(banner, !showBanner);
    if (showBanner) {
      $('rg-banner-text').textContent = rg.rule.text;
      $('rg-banner-time').textContent = minutesLeft() + ' min';
      var content = document.querySelector('#' + screen + ' .content');
      if (content && banner.parentNode !== content) content.insertBefore(banner, content.firstChild);
    }
    $('mode-regla').setAttribute('aria-checked', rg.on ? 'true' : 'false');
  }

  function openModal(isNew) {
    var active = ruleActive();
    $('rg-modal-title').textContent = isNew ? 'Nueva regla global' : 'Regla global';
    $('rg-modal-text').textContent = active ? rg.rule.text : 'No hay ninguna regla activa.';
    $('rg-modal-time').textContent = active ? 'Dura ' + minutesLeft() + ' min o hasta la siguiente regla.' : 'Saca una y vale para todos durante 10 minutos.';
    $('btn-rg-new').textContent = active ? 'Otra regla' : 'Sacar regla';
    hide(modal, false);
    $('btn-rg-ok').focus();
  }

  function drawRule(isNew) {
    rg.rule = { text: decks.regla.draw(), until: Date.now() + RULE_MS };
    safeSet(RULE_KEY, rg.rule);
    renderRg();
    openModal(isNew !== false);
  }

  T.turnTick = function () {
    if (!rg.on) return;
    rg.turns++;
    if (rg.turns % RULE_EVERY === 0) drawRule(true);
  };
  T.globalRule = function () { return rg.on && ruleActive() ? { text: rg.rule.text, min: minutesLeft() } : null; };

  fab.addEventListener('click', function () { openModal(false); });
  $('btn-rg-new').addEventListener('click', function () { drawRule(true); });
  $('btn-rg-ok').addEventListener('click', function () { hide(modal, true); });
  modal.addEventListener('click', function (e) { if (e.target === modal) hide(modal, true); });
  $('mode-regla').addEventListener('click', function () {
    rg.on = !rg.on;
    rg.turns = 0;
    safeSet(MODE_KEY, rg.on);
    if (!rg.on) { rg.rule = null; safeSet(RULE_KEY, null); }
    renderRg();
  });

  document.addEventListener('tinki:screen', renderRg);
  setInterval(renderRg, 20000);

  /* ========================================================================
     MENÚ Y SALIDA
     ======================================================================== */
  $('game-grid').addEventListener('click', function (e) {
    var card = e.target.closest('.game-card');
    if (!card) return;
    var game = card.getAttribute('data-game');
    if (game === 'papa') papaOpen();
    else if (game === 'rvs') rvsOpen();
    else if (game === 'toman') tomanOpen();
  });
  // Al salir de Papa Caliente se apaga el temporizador
  document.addEventListener('tinki:screen', function (e) {
    if (e.detail !== 'screen-papa' && papa.phase === 'burning') { papa.phase = 'idle'; papaStop(); }
  });

  renderRg();
})();
