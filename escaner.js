// ============================================================
// Escáner de QR dentro de la app: abre la cámara y entra a la sala.
// - Usa el lector del navegador (Android) y, si no hay, jsQR (iPhone).
// - Solo acepta códigos de sala de TinkiPlay: nunca abre otros enlaces.
// - La imagen se analiza en el celular; no se guarda ni se envía.
// ============================================================
(function () {
  'use strict';
  var box = null, video = null, stream = null, timer = null, session = 0;

  // Devuelve { code, mini } o null si el QR no es de una sala
  function parse(text) {
    var url;
    try { url = new URL(String(text).trim()); } catch (e) { return null; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    var mini = /^\/(minijuegos|tanques)(\.html)?$/.test(url.pathname);
    if (!mini && url.pathname !== '/' && url.pathname !== '/index.html') return null;
    var code = (url.searchParams.get('sala') || '').toUpperCase();
    return /^[A-Z0-9]{5}$/.test(code) ? { code: code, mini: mini } : null;
  }

  function loadReader() {
    if ('BarcodeDetector' in window) {
      return window.BarcodeDetector.getSupportedFormats().then(function (list) {
        if (list.indexOf('qr_code') === -1) return loadJs();
        var detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        return function (v) { return detector.detect(v).then(function (r) { return r.length ? r[0].rawValue : null; }); };
      }).catch(loadJs);
    }
    return loadJs();
  }
  function loadJs() {
    return new Promise(function (resolve, reject) {
      if (window.jsQR) { resolve(); return; }
      var s = document.createElement('script');
      s.src = '/vendor/jsqr.min.js'; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    }).then(function () {
      var canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
      return function (v) {
        // recorte cuadrado del centro, a un tamaño que un celular modesto lee rápido
        var side = Math.min(v.videoWidth, v.videoHeight), size = Math.min(side, 560);
        canvas.width = canvas.height = size;
        g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, size, size);
        var r = window.jsQR(g.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' });
        return Promise.resolve(r ? r.data : null);
      };
    });
  }

  function build() {
    box = document.createElement('dialog');
    box.className = 'scan';
    box.setAttribute('aria-label', 'Escanear el QR de la sala');
    box.innerHTML = '<video playsinline muted></video><div class="scan__frame" aria-hidden="true"></div>' +
      '<p class="scan__msg" role="status"></p><button type="button" class="btn btn-secondary scan__close">Escribir el código</button>';
    document.body.appendChild(box);
    video = box.querySelector('video');
    box.querySelector('.scan__close').addEventListener('click', function () {
      box.close();
      window.TinkiPlay.mp.openJoin('');
    });
    box.addEventListener('close', stop);
  }
  function say(text) { box.querySelector('.scan__msg').textContent = text; }
  function stop() {
    session++;
    clearTimeout(timer);
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
    video.srcObject = null;
  }

  function open() {
    if (!box) build();
    if (box.open) return;
    var mine = ++session;
    box.classList.remove('is-on');
    say('Abriendo la cámara…');
    box.showModal();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say('Este navegador no deja usar la cámara. Escribe el código.'); return; }
    var reader = loadReader();
    reader.catch(function () {});
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }).then(function (s) {
      if (mine !== session) { s.getTracks().forEach(function (t) { t.stop(); }); return; } // ya cerraron
      stream = s;
      video.srcObject = s;
      return video.play().catch(function () {}).then(function () { return reader; }).then(function (read) {
        if (mine !== session) return;
        box.classList.add('is-on');
        say('Apunta al QR de la sala');
        (function look() {
          if (mine !== session) return;
          (video.readyState >= 2 && video.videoWidth ? read(video) : Promise.resolve(null)).catch(function () { return null; }).then(function (text) {
            if (mine !== session) return;
            var found = text && parse(text);
            if (found) {
              if (navigator.vibrate) navigator.vibrate(60);
              box.close();
              window.TinkiPlay.mp.openJoin(found.code, found.mini);
              return;
            }
            if (text) say('Ese QR no es de una sala de TinkiPlay');
            timer = setTimeout(look, 150);
          });
        })();
      });
    }).catch(function (e) {
      if (mine !== session) return;
      say(e && e.name === 'NotAllowedError' ? 'Falta el permiso de la cámara. Actívalo en el navegador o escribe el código.' : 'No se pudo abrir la cámara. Escribe el código.');
    });
  }

  document.addEventListener('visibilitychange', function () { if (document.hidden && box && box.open) box.close(); });
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-scan]')) open(); });
  window.TinkiScan = { open: open, parse: parse };
})();
