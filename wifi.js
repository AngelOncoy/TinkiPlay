// ============================================================
// WiFi de la sala: un QR para que todos entren a la misma red.
// - Una web no puede leer la red ni su clave: el anfitrión las da una vez,
//   escaneando el QR que muestra un celular, con una captura o a mano.
// - Los amigos lo leen con la cámara de su celular, que es la que conecta.
// - La clave se queda en este aparato: no viaja por la sala y se borra al
//   cerrarla.
// ============================================================
(function () {
  'use strict';
  var KEY = 'tinkiplay_mp_wifi';
  var net = null; // { type, name, pass, hidden }

  function $(id) { return document.getElementById(id); }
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

  function render() {
    $('mp-room').classList.toggle('has-wifi', !!net);
    show('mp-wifi-step', !!net);
    show('mp-room-step', !!net);
    show('mp-wifi-form', false);
    show('mp-wifi-actions', true);
    show('btn-wifi-remove', !!net);
    $('btn-wifi-open').textContent = net ? 'Cambiar WiFi' : 'Agregar mi WiFi';
    if (!net) { $('mp-wifi-qr').textContent = ''; return; }
    $('mp-wifi-name').textContent = net.name;
    $('mp-wifi-pass').textContent = net.pass ? 'Clave: ' + net.pass : 'Sin clave';
    window.TinkiPlay.mp.loadQR().then(function () { if (net) drawQR(); }).catch(function () {
      $('mp-wifi-qr').textContent = 'No se pudo dibujar el QR. Usen el nombre y la clave.';
    });
  }

  function save(n) {
    net = n;
    try { if (n) sessionStorage.setItem(KEY, JSON.stringify(n)); else sessionStorage.removeItem(KEY); } catch (e) { /* sin almacenamiento */ }
    render();
    if (n) $('mp-wifi-step').scrollIntoView({ block: 'center' }); // que no quede bajo la cabecera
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
    $('input-wifi-name').value = net ? net.name : '';
    $('input-wifi-pass').value = net ? net.pass : '';
    fail('');
    show('mp-wifi-actions', false);
    show('mp-wifi-form', true);
  }

  $('btn-wifi-open').addEventListener('click', openForm);
  $('btn-wifi-cancel').addEventListener('click', render);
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
    window.TinkiScan.readImage(file).then(function (text) {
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

  window.TinkiWifi = { parse: parse, format: format, clear: function () { save(null); } };
})();
