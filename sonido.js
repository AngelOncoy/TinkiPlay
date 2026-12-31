// ============================================================
// Sonidos de la app, generados en el momento (sin archivos)
// - Suena una sola pantalla: la tele, o el celular del anfitrión.
//   En el de un invitado solo suena el aviso de que le toca.
// - Tinki Party: se compara cada estado con el anterior y de ahí sale
//   qué suena (tinki). Los demás juegos llaman a play('…').
// - El silencio se comparte con los minijuegos (minijuegos-look.js).
// ============================================================
(function () {
  'use strict';

  var T = window.TinkiPlay = window.TinkiPlay || {};
  var KEY = 'mini_mute', VOLUME = 0.9;
  var ctx = null, out = null, recent = {};
  var muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}

  /* ==========================================================================
     INSTRUMENTOS: k = { c: contexto, to: salida, t: cuándo empieza }
     ========================================================================== */
  function env(k, at, len, vol) {
    var g = k.c.createGain(), t = k.t + at;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, len / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(k.to);
    return g;
  }
  function tone(k, at, freq, len, vol, type, slide) {
    var o = k.c.createOscillator(), t = k.t + at;
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
    o.connect(env(k, at, len, vol));
    o.start(t); o.stop(t + len + 0.02);
  }
  function noise(k, at, len, vol, freq, slide, kind, q) {
    var n = Math.ceil(k.c.sampleRate * len), b = k.c.createBuffer(1, n, k.c.sampleRate), d = b.getChannelData(0), t = k.t + at;
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var s = k.c.createBufferSource(), f = k.c.createBiquadFilter();
    s.buffer = b;
    f.type = kind || 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(freq, t);
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + len);
    s.connect(f); f.connect(env(k, at, len, vol));
    s.start(t);
  }
  function glass(k, at, vol) { // dos vasos que chocan
    [[2093, 1], [3322, 0.6], [4699, 0.35], [2217, 0.7]].forEach(function (p, i) { tone(k, at + (i === 3 ? 0.03 : 0), p[0], 0.55 - i * 0.07, vol * p[1], 'sine'); });
    noise(k, at, 0.03, vol, 5200, 0, 'highpass');
  }
  function gulp(k, at) { tone(k, at, 260, 0.13, 0.5, 'sine', 95); noise(k, at + 0.02, 0.08, 0.12, 500, 220); }
  function tune(k, notes, len, vol, type) { notes.forEach(function (n) { tone(k, n[1], n[0], n[2] || len, vol, type); }); }
  function clack(k, at, vol) { noise(k, at, 0.045, vol, 1500 + Math.random() * 1400, 700, 'bandpass', 2.2); tone(k, at, 300 + Math.random() * 160, 0.04, vol * 0.5, 'square'); }

  var SOUNDS = {
    // Tinki Party
    turno: function (k) { tune(k, [[587, 0], [880, 0.11]], 0.22, 0.3); },
    dado: function (k) { for (var i = 0; i < 9; i++) clack(k, i * 0.085 + Math.random() * 0.03, 0.35 - i * 0.012); },
    cae: function (k) { clack(k, 0, 0.7); clack(k, 0.09, 0.35); tone(k, 0.1, 784, 0.25, 0.22); },
    paso: function (k, n) { tone(k, 0, 330 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][Math.min(11, n || 0)] / 12), 0.1, 0.34); noise(k, 0, 0.03, 0.16, 900); },
    soles: function (k, n) { for (var i = 0; i < Math.max(1, Math.min(5, Math.ceil((n || 1) / 3))); i++) { tone(k, i * 0.09, 1319, 0.07, 0.16, 'square'); tone(k, i * 0.09 + 0.06, 1760, 0.22, 0.16, 'square'); } },
    pierde: function (k) { tune(k, [[523, 0], [440, 0.1], [349, 0.2]], 0.16, 0.26, 'triangle'); },
    toma: function (k) { glass(k, 0, 0.22); gulp(k, 0.34); gulp(k, 0.56); },
    vaso: function (k) { tune(k, [[523, 0], [659, 0.09], [784, 0.18], [1047, 0.27, 0.5]], 0.14, 0.26, 'square'); glass(k, 0.36, 0.2); },
    ruleta: function (k) { for (var i = 0, at = 0; i < 15; i++) { tone(k, at, 1100, 0.03, 0.22, 'square'); at += 0.045 + i * 0.0105; } },
    bodega: function (k) { tune(k, [[1568, 0], [1245, 0.17]], 0.5, 0.2, 'sine'); },
    mision: function (k) { tune(k, [[440, 0], [554, 0.12], [659, 0.24], [831, 0.36, 0.6]], 0.3, 0.2, 'sine'); },
    voto: function (k) { tune(k, [[494, 0], [494, 0.16], [740, 0.32]], 0.13, 0.24); },
    duelo: function (k) { tune(k, [[196, 0], [196, 0.16], [294, 0.32, 0.45]], 0.14, 0.3, 'sawtooth'); },
    evento: function (k) { tune(k, [[659, 0], [622, 0.09], [659, 0.18], [988, 0.27, 0.4]], 0.12, 0.24); },
    temblor: function (k) { noise(k, 0, 1.3, 0.8, 170, 60, 'lowpass'); for (var i = 0; i < 6; i++) tone(k, i * 0.17, 62 + (i % 2) * 9, 0.2, 0.4, 'sine'); },
    ganar: function (k) { tune(k, [[523, 0], [523, 0.14], [523, 0.28], [698, 0.42, 0.42], [659, 0.84], [698, 0.98], [880, 1.12], [1047, 1.28, 0.9]], 0.13, 0.24, 'square'); tune(k, [[262, 0.42, 0.4], [349, 0.84, 0.4], [349, 1.28, 0.9], [440, 1.28, 0.9]], 0.4, 0.2); glass(k, 1.5, 0.18); },
    // Minijuegos
    minijuego: function (k) { tune(k, [[392, 0], [523, 0.1], [392, 0.2], [659, 0.3, 0.35]], 0.12, 0.26, 'square'); },
    cuenta: function (k) { tone(k, 0, 440, 0.14, 0.32, 'square'); },
    ya: function (k) { tone(k, 0, 880, 0.4, 0.32, 'square'); },
    reloj: function (k) { tone(k, 0, 1250, 0.045, 0.24, 'square'); },
    golpe: function (k) { noise(k, 0, 0.25, 0.6, 700, 120, 'lowpass'); tone(k, 0, 150, 0.22, 0.6, 'sine', 55); },
    derrumbe: function (k) { for (var i = 0; i < 12; i++) clack(k, i * 0.06 + Math.random() * 0.05, 0.6 - i * 0.03); noise(k, 0, 0.9, 0.6, 320, 80, 'lowpass'); },
    bloque: function (k) { clack(k, 0, 0.5); },
    bocina: function (k) { [0, 0.2].forEach(function (at) { tone(k, at, 392, 0.14, 0.16, 'sawtooth'); tone(k, at, 494, 0.14, 0.16, 'sawtooth'); }); },
    servido: function (k) { noise(k, 0, 0.3, 0.25, 900, 2600); },
    pum: function (k) { noise(k, 0, 0.9, 1, 2400, 110, 'lowpass'); tone(k, 0, 140, 0.55, 0.7, 'sine', 40); },
    // Cartas y frases
    carta: function (k) { noise(k, 0, 0.09, 0.4, 2600, 900); tone(k, 0.05, 190, 0.05, 0.3, 'sine'); },
    robar: function (k) { noise(k, 0, 0.12, 0.26, 1500, 3400); },
    bien: function (k) { tune(k, [[659, 0], [988, 0.09]], 0.16, 0.26); },
    regla: function (k) { tune(k, [[784, 0], [587, 0.14], [784, 0.28]], 0.22, 0.24); },
    entra: function (k) { tone(k, 0, 480, 0.12, 0.3, 'sine', 960); }
  };

  // Los cortos se oyen más bajo: se nivelan aquí
  var BOOST = { servido: 3.5, robar: 3, carta: 1.5, bloque: 1.6, cae: 1.4, bocina: 1.4 };
  function perform(c, to, name, arg, at) {
    var g = c.createGain();
    g.gain.value = BOOST[name] || 1;
    g.connect(to);
    SOUNDS[name]({ c: c, to: g, t: at }, arg);
  }

  /* ==========================================================================
     SALIDA
     ========================================================================== */
  // El navegador solo deja sonar después del primer toque
  function wake() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || muted) return;
    if (!ctx) {
      ctx = new AC();
      out = chain(ctx);
      ctx.onstatechange = paint;
    }
    if (ctx.state !== 'running') ctx.resume().catch(function () {});
  }
  function chain(c) {
    var g = c.createGain(), lim = c.createDynamicsCompressor();
    g.gain.value = VOLUME;
    lim.threshold.value = -6; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002;
    g.connect(lim); lim.connect(c.destination);
    return g;
  }
  ['pointerdown', 'keydown', 'touchend'].forEach(function (e) { document.addEventListener(e, wake, { capture: true, passive: true }); });
  document.addEventListener('visibilitychange', function () { if (ctx && document.visibilityState === 'visible') wake(); });

  function guest() { return !!(T.mp && T.mp.isGuest()); }
  function sound(name, arg, wait) {
    if (muted || !ctx || ctx.state !== 'running' || document.hidden) return;
    var now = performance.now() + (wait || 0);
    if (recent[name] !== undefined && Math.abs(now - recent[name]) < 50) return; // el mismo aviso por dos caminos
    recent[name] = now;
    log.push(name); if (log.length > 60) log.shift();
    perform(ctx, out, name, arg, ctx.currentTime + 0.005 + (wait || 0) / 1000);
  }
  var log = [];
  function play(name, arg, wait) { if (!guest()) sound(name, arg, wait); }

  /* ==========================================================================
     TINKI PARTY
     ========================================================================== */
  var was = null, steps = 0, fuse = null;
  function tinki(pub, myTurn) {
    var p = was;
    if (!pub || pub.phase === 'lobby') { was = null; burn(false); return; }
    var mg = pub.mg, x = mg && mg.x;
    var now = was = {
      phase: pub.phase, current: pub.current, round: pub.round, event: pub.event, mg: mg ? mg.id + pub.round + pub.turn : null, step: mg && mg.step, left: mg && mg.remaining, go: !!(mg && mg.go),
      people: pub.players.map(function (q) { return [q.name, q.soles, q.vasos, q.sorbos, q.node]; }),
      hits: !x ? 0 : mg.id === 'huaico' ? Object.keys(x.out).length : mg.id === 'combis' ? Object.keys(x.fin).length : mg.id === 'chela' ? Object.keys(x.fills).length : mg.id === 'torre' ? x.gone.length : 0,
      show: !!(x && x.phase === 'show'), fell: !!(x && x.fell)
    };
    burn(mg && mg.id === 'papa' && mg.step === 'play');
    if (!p) return; // recién se entra: no suena lo que ya pasó
    if (now.phase === 'roll' && (p.phase !== 'roll' || p.current !== now.current) && p.current + p.round !== now.current + now.round) {
      if (guest()) { if (myTurn) sound('turno'); } else play('turno');
    }
    if (guest()) return;

    if (now.phase !== p.phase) {
      if (now.phase === 'rolling') play('dado');
      else if (now.phase === 'spinning') play('ruleta');
      else if (now.phase === 'shop') play('bodega');
      else if (now.phase === 'mission') play('mision');
      else if (now.phase === 'vote') play('voto');
      else if (now.phase === 'duel') play('duelo');
      else if (now.phase === 'over') play('ganar');
      if (p.phase === 'rolling') { steps = 0; play('cae'); }
    }
    if (now.event && now.event !== p.event && now.phase !== 'mg' && now.phase !== 'duel') play(/temblor|huaico/i.test(now.event) ? 'temblor' : 'evento');

    var won = 0, lost = 0, drank = false, cup = false;
    now.people.forEach(function (q) {
      var b = p.people.filter(function (o) { return o[0] === q[0]; })[0];
      if (!b) return;
      if (now.phase === 'moving' && q[0] === now.current && q[4] !== b[4]) play('paso', steps++);
      won = Math.max(won, q[1] - b[1]); lost = Math.max(lost, b[1] - q[1]);
      if (q[2] > b[2]) cup = true;
      if (q[3] > b[3]) drank = true;
    });
    if (now.phase !== 'over') {
      if (cup) play('vaso'); else if (won) play('soles', won); else if (lost) play('pierde');
      if (drank) play('toma', 0, cup || won || lost ? 450 : 0);
    }

    if (!now.mg) return;
    if (now.mg !== p.mg) { play(mg.duel ? 'duelo' : 'minijuego'); return; }
    if (now.step === 'ready' && now.left > 0 && now.left !== p.left) play('cuenta');
    else if (now.step === 'play' && now.left > 0 && now.left <= 5 && now.left !== p.left) play('reloj');
    if ((now.step === 'play' && p.step === 'ready') || (now.go && !p.go)) play('ya');
    if (mg.id === 'papa' && now.step === 'pick' && p.step === 'play') play('pum');
    if (now.show && !p.show) play('soles', 4);
    if (now.fell && !p.fell) play('derrumbe');
    else if (now.hits > p.hits) play({ huaico: 'golpe', combis: 'bocina', chela: 'servido', torre: 'bloque' }[mg.id]);
  }
  document.addEventListener('tinki:screen', function () { was = null; burn(false); });
  // La mecha de la papa caliente: no apura al final, para no avisar cuándo explota
  function burn(on) {
    if (!on === !fuse) return;
    if (!on) { clearInterval(fuse); fuse = null; return; }
    fuse = setInterval(function () { play('reloj'); }, 420);
  }

  /* ==========================================================================
     BOTONES DE SILENCIO: cualquier elemento con data-sonido
     ========================================================================== */
  function ready() { return !!ctx && ctx.state === 'running'; }
  function toggle() {
    muted = !muted;
    try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {}
    if (!muted) { wake(); setTimeout(function () { sound('bien'); }, 60); }
    paint();
  }
  function button(cls, words) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.setAttribute('data-sonido', words ? 'texto' : 'icono');
    paintOne(b);
    return b;
  }
  function paintOne(b) {
    var kind = b.getAttribute('data-sonido');
    if (kind === 'modo') { b.setAttribute('aria-checked', muted ? 'false' : 'true'); return; }
    var label = muted ? 'Activar sonido' : 'Silenciar';
    if (kind === 'texto') { b.textContent = label; return; }
    b.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-' + (muted ? 'mute' : 'sound') + '"/></svg>';
    b.setAttribute('aria-label', label);
  }
  function paint() {
    document.querySelectorAll('[data-sonido]').forEach(paintOne);
    var hint = document.getElementById('tv-sound'); // la tele recargada necesita un toque para poder sonar
    if (hint) hint.classList.toggle('hidden', muted || ready());
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-sonido]')) toggle();
  });
  document.addEventListener('keydown', function (e) { // en la tele o la compu
    if ((e.key === 'm' || e.key === 'M') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '')) toggle();
  });
  window.addEventListener('storage', function (e) { if (e.key === KEY) { muted = e.newValue === '1'; paint(); } });

  T.sound = {
    play: play,
    turn: function () { sound('turno'); }, // en el celular de quien le toca
    tinki: tinki,
    button: button,
    audio: function () { wake(); return muted ? null : ctx; },
    names: Object.keys(SOUNDS), _log: log,
    // Para revisar un sonido sin parlantes (pruebas)
    _render: function (name, arg) {
      var c = new OfflineAudioContext(1, 44100 * 3, 44100);
      perform(c, chain(c), name, arg, 0.5); // el limitador necesita un momento para asentarse
      return c.startRendering();
    }
  };
  document.addEventListener('DOMContentLoaded', function () {
    // En los títulos cortos hay sitio para tenerlo a la mano
    ['screen-tinki', 'screen-papa', 'screen-todito', 'screen-carta-mayor'].forEach(function (id) {
      var h = document.querySelector('#' + id + ' .app-header'), invite = h.querySelector('.btn-invite');
      h.insertBefore(button('btn-invite btn-sound'), invite);
    });
    paint();
  });
})();
