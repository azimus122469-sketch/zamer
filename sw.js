/* Старое приложение убрано: корень ведёт в app/. Этот service worker стирает свой кэш и снимает себя,
   чтобы больше не перехватывать страницы нового приложения (app/ — у него свой service worker). */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('zapp-') !== 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.registration.unregister(); }));
});
