// ============================================================
// WiFi de la sala: un QR para que todos entren a la misma red.
// - Una web no puede leer la red ni su clave: el anfitrión las da una vez,
//   escaneando el QR que muestra un celular, con una captura o a mano.
// - Los amigos lo leen con la cámara de su celular, que es la que conecta.
// - La clave se queda en este aparato: no viaja por la sala y se borra al
//   cerrarla. El nombre y la clave salen ocultos: basta con el QR.
// ============================================================
(function () {
  'use strict';
  var KEY = 'tinkiplay_mp_wifi';
  var net = null; // { type, name, pass, hidden, shown }; shown: nombre y clave a la vista

  function $(id) { return document.getElementById(id); }
  var box = $('wifi'), tabs = Array.prototype.slice.call($('mp-tabs').children);
  function show(id, on) { $(id).classList.toggle('hidden', !on); }

  // Lee "WIFI:T:WPA;S:MiRed;P:clave;;". Devuelve null si no es un QR de WiFi
  function parse(text) {
    text = String(text).trim();
    if (!/^WIFI:/i.test(text)) return null;
    var fields = {}, part = '', key = null;
    for (var i = 5; i < text.length; i++) {
      var c = text[i];
      if (c === '\\' && i + 1 < text.length) part += text[++i];
      else if (c === ':' && key === null) { key = part.toUpperCase(); part = ''; }
      else if (c === ';') {
        if (key !== null && !(key in fields)) fields[key] = part;
        key = null; part = '';
      } else part += c;
    }
    if (key !== null && !(key in fields)) fields[key] = part;
    if (!fields.S) return null;
    return {
      type: fields.P ? (fields.T || 'WPA') : 'nopass',
      name: fields.S, pass: fields.P || '', hidden: /^true$/i.test(fields.H || '')
    };
  }
  function esc(s) { return s.replace(/([\\;,:"])/g, '\\$1'); }
  function format(n) {
    return 'WIFI:T:' + esc(n.type) + ';S:' + esc(n.name) + ';' + (n.pass ? 'P:' + esc(n.pass) + ';' : '') + (n.hidden ? 'H:true;' : '') + ';';
  }

  function drawQR() {
    var lib = window.qrcode, before = lib.stringToBytes;
    lib.stringToBytes = lib.stringToBytesFuncs['UTF-8']; // redes con ñ, tildes o emojis
    try {
      var qr = lib(0, 'M');
      qr.addData(format(net));
      qr.make();
      $('mp-wifi-qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } finally { lib.stringToBytes = before; }
  }

  function eye(button, on) {
    button.setAttribute('aria-pressed', String(on));
    button.querySelector('use').setAttribute('href', on ? '#i-eye-off' : '#i-eye');
  }
  function peek(on) { $('input-wifi-pass').type = on ? 'text' : 'password'; eye($('btn-wifi-peek'), on); }

  // Qué QR se ve en el celular: 'wifi' o 'room'
  function step(name) {
    $('mp-steps').setAttribute('data-step', name);
    tabs.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-step') === name)); });
  }

  function render() {
    $('mp-room').classList.toggle('has-wifi', !!net);
    ['mp-tabs', 'mp-wifi-step', 'mp-room-step', 'btn-wifi-show', 'btn-wifi-remove'].forEach(function (id) { show(id, !!net); });
    show('mp-room-help', !net);
    $('mp-wifi-title').textContent = net ? 'WiFi listo' : 'Se juega más fluido en la misma red WiFi';
    $('mp-wifi-sub').textContent = !net ? '¿No hay? Que uno comparta sus datos.' : net.shown ? 'Clave a la vista' : 'Clave oculta';
    $('btn-wifi-open').textContent = net ? 'Cambiar' : 'Compartir mi WiFi';
    if (!net) { $('mp-wifi-qr').textContent = $('mp-wifi-name').textContent = $('mp-wifi-pass').textContent = ''; return; }
    show('mp-wifi-net', !!net.shown);
    eye($('btn-wifi-show'), !!net.shown);
    $('mp-wifi-name').textContent = net.shown ? net.name : '';
    $('mp-wifi-pass').textContent = !net.shown ? '' : net.pass ? 'Clave: ' + net.pass : 'Sin clave';
    window.TinkiPlay.mp.loadQR().then(function () { if (net) drawQR(); }).catch(function () {
      $('mp-wifi-qr').textContent = 'No se pudo dibujar el QR. Muestra el nombre y la clave con el ojo.';
    });
  }

  function store(n) {
    net = n;
    try { if (n) sessionStorage.setItem(KEY, JSON.stringify(n)); else sessionStorage.removeItem(KEY); } catch (e) { /* sin almacenamiento */ }
    render();
  }
  function save(n) {
    store(n);
    step(n ? 'wifi' : 'room');
    if (box.open) box.close();
    if (n) $('mp-steps').scrollIntoView({ block: 'center' }); // que el QR no quede bajo la cabecera
  }
  function fail(text) { $('mp-wifi-error').textContent = text; show('mp-wifi-error', !!text); }

  // Usa el texto de un QR. Devuelve null si sirvió o el motivo si no
  function take(text) {
    var n = parse(text);
    if (!n) return 'Ese QR no es de un WiFi';
    if (/EAP/i.test(n.type)) return 'Esa red pide usuario y no se puede compartir con un QR';
    save(n);
    return null;
  }

  function openForm() {
    // Si están ocultos, el formulario tampoco los muestra
    $('input-wifi-name').value = net && net.shown ? net.name : '';
    $('input-wifi-pass').value = net && net.shown ? net.pass : '';
    peek(false);
    fail('');
    box.showModal();
  }

  var android = 'En Android: Ajustes > WiFi > Compartir.', iphone = 'En iPhone: app Contraseñas > Wi-Fi.', ua = navigator.userAgent;
  $('wifi-where').textContent = '¿Dónde está ese QR? ' + (/Android/i.test(ua) ? android : /iPhone|iPad/i.test(ua) ? iphone : android + ' ' + iphone);

  tabs.forEach(function (b) { b.addEventListener('click', function () { step(b.getAttribute('data-step')); }); });
  $('btn-wifi-open').addEventListener('click', openForm);
  $('btn-wifi-cancel').addEventListener('click', function () { box.close(); });
  box.addEventListener('click', function (e) { if (e.target === box) box.close(); }); // tocar fuera
  box.addEventListener('close', function () { $('input-wifi-pass').value = ''; peek(false); });
  $('btn-wifi-show').addEventListener('click', function () { net.shown = !net.shown; store(net); if (net.shown) step('wifi'); });
  $('btn-wifi-peek').addEventListener('click', function () { peek($('input-wifi-pass').type === 'password'); });
  $('btn-wifi-remove').addEventListener('click', function () { save(null); });
  $('btn-wifi-scan').addEventListener('click', function () {
    window.TinkiScan.open({
      label: 'Escanear el QR del WiFi', hint: 'Apunta al QR del WiFi', other: 'Escribir los datos',
      onOther: function () { $('input-wifi-name').focus(); }, take: take
    });
  });
  $('btn-wifi-image').addEventListener('click', function () { $('input-wifi-image').click(); });
  $('input-wifi-image').addEventListener('change', function () {
    var file = this.files[0];
    this.value = '';
    if (!file) return;
    fail('');
    window.TinkiScan.readImage(file, parse).then(function (text) {
      fail(text ? take(text) || '' : 'No encontramos un QR en esa imagen');
    }).catch(function () { fail('No se pudo leer esa imagen'); });
  });
  $('mp-wifi-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('input-wifi-name').value.trim(), pass = $('input-wifi-pass').value;
    if (!name) { fail('Escribe el nombre de la red'); $('input-wifi-name').focus(); return; }
    if (pass && pass.length < 8) { fail('La clave de un WiFi tiene al menos 8 caracteres'); $('input-wifi-pass').focus(); return; }
    var same = net && net.name === name; // conserva el tipo de red que trajo el QR
    save({ type: !pass ? 'nopass' : same && net.pass ? net.type : 'WPA', name: name, pass: pass, hidden: !!same && net.hidden });
  });

  try { net = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { net = null; }
  render();
  step(net ? 'wifi' : 'room');

  window.TinkiWifi = { parse: parse, format: format, clear: function () { save(null); } };
})();
