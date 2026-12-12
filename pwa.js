// ============================================================
// PWA: registro del service worker, botón "Instalar app" y
// aviso de nueva versión. Script clásico, sin módulos.
// ============================================================
(function () {
  if (!('serviceWorker' in navigator)) return;

  var deferredPrompt = null;
  var installBtn = document.getElementById('btn-install');
  var updateBar = document.getElementById('update-bar');
  var updateBtn = document.getElementById('btn-update');

  // --- Instalar (Chrome / Edge / Android) ---
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.classList.remove('hidden');
  });

  if (installBtn) {
    installBtn.addEventListener('click', function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.finally(function () {
        deferredPrompt = null;
        installBtn.classList.add('hidden');
      });
    });
  }

  window.addEventListener('appinstalled', function () {
    if (installBtn) installBtn.classList.add('hidden');
  });

  // --- Registro y actualizaciones ---
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').then(function (reg) {
      function showUpdate(worker) {
        if (!updateBar || !updateBtn) return;
        updateBar.classList.remove('hidden');
        updateBtn.onclick = function () { worker.postMessage('SKIP_WAITING'); };
      }

      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);

      reg.addEventListener('updatefound', function () {
        var worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', function () {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdate(worker);
          }
        });
      });
    }).catch(function (err) {
      console.warn('[PWA] No se pudo registrar el service worker', err);
    });

    var reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
  });
})();
