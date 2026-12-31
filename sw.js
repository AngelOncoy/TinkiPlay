// ============================================================
// Service worker de TinkiPlay
// - Precachea el "app shell" para que la app funcione offline.
// - HTML: red primero (para recibir siempre la última versión de
//   Vercel) y caché como respaldo sin conexión.
// - CSS/JS/íconos: caché primero y se actualiza en segundo plano.
// Al publicar cambios, sube CACHE_VERSION para limpiar cachés viejas.
// ============================================================
const CACHE_VERSION = 'v51';
const CACHE_NAME = 'tinkiplay-' + CACHE_VERSION;

const APP_SHELL = [
  '/',
  '/index.html',
  '/styles.css',
  '/script.js',
  '/navegacion.js',
  '/toma.js',
  '/sonido.js',
  '/menu.js',
  '/tele.js',
  '/pwa.js',
  '/asientos.js',
  '/multiplayer.js',
  '/sala.js',
  '/supabase-config.js',
  '/supabase-transport.js',
  '/frases.js',
  '/escaner.js',
  '/wifi.js',
  '/mesa.js',
  '/tinkuno.js',
  '/golpeado.js',
  '/blackjack.js',
  '/carta-party.js',
  '/picante.js',
  '/party-decks.js',
  '/party-games.js',
  '/tablero-data.js',
  '/tablero.js',
  '/tablero3d.js',
  '/mg-base.js',
  '/mg-chela.js',
  '/precios.js',
  '/mg-cuesta.js',
  '/mg-huaico.js',
  '/mg-combis.js',
  '/mg-soga.js',
  '/mg-torre.js',
  '/tablero3d-fichas.js',
  '/vendor/three.module.min.js',
  '/cards/dorso.svg',
  '/tablero/ruta-tinki.svg',
  '/tablero/lima-de-noche.svg',
  '/tablero/vuelta-al-peru.svg',
  '/tablero/vaso.svg',
  '/tablero/fichas/huaco-erotico.svg',
  '/tablero/fichas/cabeza-clava.svg',
  '/tablero/fichas/mototaxi.svg',
  '/tablero/fichas/combi.svg',
  '/tablero/fichas/llama.svg',
  '/tablero/fichas/carretilla.svg',
  '/tablero/fichas/rata-con-terno.svg',
  '/tablero/fichas/cuy-con-chullo.svg',
  '/icons/isotipo.svg',
  '/icons/favicon.svg',
  '/icons/logo-vertical.svg',
  '/fonts/BricolageGrotesque-Bold.woff2',
  '/fonts/BricolageGrotesque-Regular.woff2',
  '/yo-nunca-nunca.js',
  '/mas-probable.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('tinkiplay-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// La página pide activar la nueva versión cuando el usuario acepta actualizar.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Solo manejamos archivos propios; lo externo (p. ej. PeerJS) va directo a la red.
  if (url.origin !== self.location.origin) return;

  // Solo la app principal; las demás páginas van aparte, más abajo
  if (req.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Otras páginas: primero la red, para que los cambios lleguen a la primera
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
