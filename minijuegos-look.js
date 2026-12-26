// ============================================================
// Identidad de los minijuegos: iconos propios, avatares, reacciones,
// sonidos y el tema de cada juego. Los iconos son trazos en una
// cuadrícula de 24 x 24 y sirven igual en el HTML y en el lienzo.
// ============================================================
(function () {
  'use strict';

  var PATHS = {
    // avatares
    corona: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
    rayo: 'M13 2L4 14h6l-1 8 9-12h-6z',
    estrella: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6-4.5-4.2 6.1-.8z',
    fantasma: 'M5 21V11a7 7 0 0 1 14 0v10l-2.4-2-2.3 2-2.3-2-2.3 2-2.3-2zM9.5 10h.01M14.5 10h.01',
    gato: 'M4 4l5 3a9 9 0 0 1 6 0l5-3v9a8 7 0 0 1-16 0zM9 12h.01M15 12h.01M11 16h2',
    luna: 'M20 14.5A8.5 8.5 0 0 1 9.500 4a8.500 8.500 0 1 0 10.5 10.500z',
    robot: 'M5 8h14v11H5zM12 8V4M10.5 3.500h3M9 13h.01M15 13h.01M9 16.500h6M2.500 12v3M21.500 12v3',
    corazon: 'M12 20C6 16 3 12.500 3 8.800A4.600 4.600 0 0 1 12 7a4.600 4.600 0 0 1 9 1.800c0 3.700-3 7.200-9 11.200z',
    // reacciones
    risa: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20zM7 13h10a5 5 0 0 1-10 0zM7.500 9l2-1 1 1M16.500 9l-2-1-1 1',
    fuego: 'M12 3c1 4 6 5.500 6 11a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5 .2 2 1 3 2 3.500C10 9 10.500 6 12 3z',
    susto: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20zM8.500 9h.01M15.500 9h.01M12 13a2.500 3 0 1 0 0 6 2.500 3 0 1 0 0-6z',
    bravo: 'M7 11v9H4v-9zM7 11l4-8c1.700 0 2.500 1.200 2.200 3L12.500 9H19a2 2 0 0 1 2 2.400l-1.500 7A2 2 0 0 1 17.500 20H7',
    // botones
    sonido: 'M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12',
    mudo: 'M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5',
    ayuda: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .9-1 1.700M12 17h.01',
    pantalla: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    compartir: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
    // poderes de Bombas
    triple: 'M4 12h14M14 8l4 4-4 4M4 5l9-1M4 19l9 1',
    rafaga: 'M3 7h9M3 12h13M3 17h9M17 7l4 5-4 5',
    rebote: 'M3 5l6 12 5-10 6 11M20 13v5h-5',
    veloz: 'M4 6l6 6-6 6M12 6l6 6-6 6',
    patada: 'M7 3v9l-3 4v4h16v-2c0-2-2-3-5-3l-2-3V3z',
    escudo: 'M12 3l8 3v6c0 5-3.500 8-8 9.500C7.500 20 4 17 4 12V6z',
    // juegos
    tanques: 'M3 17a3 3 0 0 0 3 3h12a3 3 0 0 0 0-6H6a3 3 0 0 0-3 3zM7 14v-3a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3M15 11.500h6',
    bombas: 'M10.500 8a6.500 6.500 0 1 0 0 13 6.500 6.500 0 1 0 0-13zM15 10l2.500-2.500M17.500 7.500c0-2 1.500-3.500 3.500-3',
    carrera: 'M5 21V4M5 4h13l-3 4.500 3 4.500H5',
    semaforo: 'M9 2h6a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 7h.01M12 12h.01M12 17h.01',
    ruleta: 'M3 15l11-9 4 5-11 7zM6 20a2.500 2.500 0 1 0 .01 0M19 5l2-2M20 9h2M16 3V1'
  };

  var AVATARS = ['corona', 'rayo', 'estrella', 'fantasma', 'gato', 'luna', 'robot', 'corazon'];
  var AVATAR_NAMES = ['Corona', 'Rayo', 'Estrella', 'Fantasma', 'Gato', 'Luna', 'Robot', 'Corazón'];
  var REACTIONS = ['risa', 'fuego', 'susto', 'bravo'];
  var REACTION_NAMES = ['Risa', 'Fuego', 'Susto', 'Bravo'];
  var REACTION_COLORS = ['#ffd27a', '#ff9f43', '#6ec6ff', '#38d996'];

  var THEMES = {
    carrera: { color: '#ff4d6d', felt: ['#5a1f3d', '#220d1e'], how: 'Toca el botón lo más rápido que puedas. La primera ficha en cruzar la meta gana.' },
    tanques: { color: '#f4b93f', felt: ['#3a2666', '#1c1030'], how: 'Mueve con el pulgar en cualquier parte de la izquierda y dispara. Recoge los poderes de la mesa: triple disparo, ráfaga, velocidad, rebote y escudo. El primero en acertar 5 veces gana.' },
    semaforo: { color: '#38d996', felt: ['#12443c', '#0b1c1e'], how: 'Mantén pulsado solo en verde. Si te mueves en rojo, vuelves al inicio.' },
    bombas: { color: '#6ec6ff', felt: ['#1c3a63', '#0e172c'], how: 'Deja bombas, rompe mazos y no te quemes. Al romperlos salen poderes: explosión más grande, más bombas, velocidad, patear bombas y escudo. Gana quien se lleve 3 rondas.' },
    ruleta: { color: '#b58cff', felt: ['#3d2270', '#180c2e'], how: 'El cañón se carga con corchos y confeti en orden secreto. En tu turno elige a quién le apunta. Corcho: pierde una vida y toma. Confeti: se salva. Si te apuntas a ti y sale confeti, juegas otra vez. Gana el último con vidas.' }
  };

  var cache = {};
  function path(name) { return cache[name] || (cache[name] = new Path2D(PATHS[name])); }

  // Icono como <svg> para botones
  function svg(name) {
    return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + PATHS[name] + '"/></svg>';
  }

  // Icono en el lienzo, centrado en (x, y)
  function icon(g, name, x, y, size, color, fill) {
    g.save();
    g.translate(x - size / 2, y - size / 2);
    g.scale(size / 24, size / 24);
    g.strokeStyle = color; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
    if (fill) { g.fillStyle = fill; g.fill(path(name)); }
    g.stroke(path(name));
    g.restore();
  }

  // La ficha de cada jugador: color propio y su avatar al centro
  function chip(g, x, y, r, color, av) {
    g.save();
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill();
    g.lineWidth = Math.max(3, r / 8); g.strokeStyle = '#241a3d'; g.stroke();
    g.setLineDash([r / 3, r / 3]); g.strokeStyle = '#f6f0e4';
    g.beginPath(); g.arc(x, y, r * 0.8, 0, Math.PI * 2); g.stroke();
    g.restore();
    icon(g, AVATARS[av] || AVATARS[0], x, y, r * 1.15, '#241a3d');
  }

  /* ---- sonido: tonos generados, sin archivos ---- */
  var ctx = null, muted = localStorage.getItem('mini_mute') === '1';
  var TUNES = {
    tap: [[520, 0, 0.05]],
    reaccion: [[660, 0, 0.07], [880, 0.07, 0.07]],
    inicio: [[440, 0, 0.12], [440, 0.18, 0.12], [880, 0.36, 0.25]],
    gana: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.35]],
    pum: [[120, 0, 0.3]],
    turno: [[700, 0, 0.1], [930, 0.12, 0.14]]
  };
  function play(kind) {
    if (muted || !TUNES[kind]) return;
    var Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    ctx = ctx || new Audio();
    if (ctx.state === 'suspended') ctx.resume();
    TUNES[kind].forEach(function (n) {
      var o = ctx.createOscillator(), v = ctx.createGain(), at = ctx.currentTime + n[1];
      o.type = kind === 'pum' ? 'sawtooth' : 'triangle';
      o.frequency.value = n[0];
      v.gain.setValueAtTime(0.12, at);
      v.gain.exponentialRampToValueAtTime(0.001, at + n[2]);
      o.connect(v); v.connect(ctx.destination);
      o.start(at); o.stop(at + n[2]);
    });
  }
  function toggleSound() {
    muted = !muted;
    localStorage.setItem('mini_mute', muted ? '1' : '0');
    if (!muted) play('reaccion');
    return muted;
  }

  window.TinkiLook = {
    AVATARS: AVATARS, AVATAR_NAMES: AVATAR_NAMES, REACTIONS: REACTIONS, REACTION_NAMES: REACTION_NAMES,
    REACTION_COLORS: REACTION_COLORS, THEMES: THEMES,
    svg: svg, icon: icon, chip: chip, play: play, toggleSound: toggleSound,
    isMuted: function () { return muted; }
  };
})();
