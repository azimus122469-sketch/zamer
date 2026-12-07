// Собрано build.mjs, руками не править.
// Сначала из памяти (на объекте связь плохая), новая версия подхватывается со следующего запуска.
const CACHE = 'zapp-adb48423e4', FILES = ["./","manifest.json","icon-192.png","icon-512.png","icon-maskable.png"];
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('zapp-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), dir = new URL('./', self.location);
  const key = u.pathname === dir.pathname + 'index.html' ? dir.href : u.origin + u.pathname;
  if (e.request.method !== 'GET' || !FILES.some((f) => new URL(f, dir).href === key)) return;
  // старый «Замер» при обновлении стирает чужую память: нет файла — берём из сети и кладём обратно
  e.respondWith(caches.open(CACHE).then((c) => c.match(key).then((hit) => hit || fetch(key).then((r) => {
    if (r.ok) c.put(key, r.clone());
    return r;
  }))));
});
