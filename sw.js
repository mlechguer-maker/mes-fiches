/* Service worker : l'appli marche sans réseau (NF-01).
   Changer VERSION à chaque mise à jour pour que l'iPhone reçoive les nouveaux fichiers. */
var VERSION = 'mes-fiches-v0.1.0';
var FICHIERS = [
  './', 'index.html', 'styles.css', 'logic.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FICHIERS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (k) { return k !== VERSION; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Copie gardée d'abord (ouverture instantanée), mise à jour en arrière-plan :
// les changements apparaissent à l'ouverture suivante.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (garde) {
      var reseau = fetch(e.request).then(function (rep) {
        if (rep && rep.ok) c.put(e.request, rep.clone());
        return rep;
      }).catch(function () { return garde || c.match('index.html'); });
      return garde || reseau;
    });
  }));
});
