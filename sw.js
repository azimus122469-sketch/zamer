/* ============================================================
   Service worker для «Замер потолка»
   Задача: приложение открывается без интернета,
   но НЕ залипает на старой версии при обновлении.

   Стратегия:
   - HTML (сама страница)  → сначала сеть, при её отсутствии кэш
   - иконки и манифест     → сначала кэш, обновление в фоне

   При выкладке новой версии подними CACHE — старые кэши сотрутся сами.
   ============================================================ */

var CACHE = 'zamer-v20';

var SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (k) {
          return k === CACHE ? null : caches.delete(k);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  var isPage = req.mode === 'navigate' ||
               (req.headers.get('accept') || '').indexOf('text/html') > -1;

  if (isPage) {
    // сначала сеть, но ждём её не дольше 3 секунд:
    // на объекте связь бывает еле живая, а приложение должно открыться сразу
    e.respondWith(
      new Promise(function (resolve) {
        var settled = false;
        var done = function (r) { if (!settled && r) { settled = true; resolve(r); } };

        var timer = setTimeout(function () {
          caches.match('./index.html').then(function (hit) { done(hit); });
        }, 3000);

        fetch(req)
          .then(function (res) {
            clearTimeout(timer);
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
            done(res);
          })
          .catch(function () {
            clearTimeout(timer);
            caches.match('./index.html')
              .then(function (hit) { return hit || caches.match('./'); })
              .then(function (hit) {
                done(hit || new Response(
                  '<meta charset="utf-8"><body style="background:#0E1116;color:#E9EEF4;' +
                  'font:16px system-ui;padding:40px">Приложение ещё не сохранилось в память телефона. ' +
                  'Открой его один раз с интернетом.</body>',
                  { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
                ));
              });
          });
      })
    );
    return;
  }

  // остальное: кэш сразу, обновление тихо в фоне
  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
