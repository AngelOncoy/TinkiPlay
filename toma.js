// ============================================================
// Resultado de cada jugada: quién toma, en grande
// Lo usan los juegos de un celular, el panel del anfitrión y la
// vista del invitado. Un resultado es:
//   { text, drink }                 texto simple
//   { who, what, note, drink:true } nombre grande + "toma 2 sorbos" + motivo
// ============================================================
(function () {
  'use strict';

  var T = window.TinkiPlay = window.TinkiPlay || {};

  function line(el, cls, text) {
    if (!text) return;
    var s = document.createElement('span');
    s.className = cls;
    s.textContent = text;
    if (el.childNodes.length) el.appendChild(document.createTextNode(' '));
    el.appendChild(s);
  }

  // me: nombre de quien mira (solo en el celular del invitado)
  T.paintResult = function (el, r, me) {
    var before = el.classList.contains('hidden') ? null : el.textContent;
    var mine = !!me && r.who === me;
    el.textContent = '';
    if (r.who) {
      line(el, 'drink__who', mine ? '¡Tú!' : r.who);
      line(el, 'drink__what', mine ? r.what.replace(/^toma\b/, 'tomas') : r.what);
      line(el, 'drink__note', r.note);
    } else el.textContent = r.text;
    el.classList.toggle('result-box--drink', !!r.drink);
    el.classList.toggle('result-box--big', !!r.who);
    el.classList.remove('hidden');
    el._result = r;
    return before !== el.textContent; // true si es un resultado nuevo
  };

  // Aviso físico (iPhone no permite vibrar desde la web)
  T.buzzDrink = function (strong) {
    T.sound.play('toma');
    if (navigator.vibrate) navigator.vibrate(strong ? [220, 80, 220, 80, 320] : [120, 60, 120]);
  };

  // Espera un momento: la carta recién sacada todavía está tomando su tamaño
  T.keepInView = function (el) {
    setTimeout(function () { el.scrollIntoView({ block: 'nearest' }); }, 150);
  };

  // Muestra el resultado y, si alguien toma, vibra y lo deja a la vista
  T.showResult = function (el, r) {
    var isNew = T.paintResult(el, r);
    if (!r.drink || !isNew) return;
    T.buzzDrink(false);
    T.keepInView(el);
  };
})();
