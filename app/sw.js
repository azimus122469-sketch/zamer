// Собрано build.mjs, руками не править.
// Страница — сначала из сети (2,5 с ждём), нет связи — из памяти. Остальное сразу из памяти.
const CACHE = 'zapp-srv20261222', FILES = ["./","manifest.json","icon-192.png","icon-512.png","icon-maskable.png"], dir = new URL('./', self.location);
// версии, которые сами обновлялись только со второго запуска: открытые в них окна один раз перезагружаем
const OLD = ['zapp-55ec22c482', 'zapp-adb48423e4', 'zapp-0ba3da117f'];
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const ks = (await caches.keys()).filter((k) => k.startsWith('zapp-') && k !== CACHE);
  await Promise.all(ks.map((k) => caches.delete(k)));
  await self.clients.claim();
  if (ks.some((k) => OLD.includes(k))) (await self.clients.matchAll({ type: 'window' })).forEach((w) => w.url.startsWith(dir.href) && w.navigate(w.url).catch(() => {}));
})()));
async function page(e) {
  const c = await caches.open(CACHE), net = fetch(dir.href, { cache: 'no-cache' }).then((r) => {
    if (r.ok && !r.redirected) { const keep = c.put(dir.href, r.clone()); e.waitUntil(keep); return r; }
    throw new Error(r.status);
  });
  e.waitUntil(net.catch(() => {}));
  const slow = new Promise((ok, no) => setTimeout(no, 2500));
  try { return await Promise.race([net, slow]); } catch { return await c.match(dir.href) || net; }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), key = u.pathname === dir.pathname + 'index.html' ? dir.href : u.origin + u.pathname;
  if (e.request.method !== 'GET' || !FILES.some((f) => new URL(f, dir).href === key)) return;
  if (key === dir.href) return e.respondWith(page(e));
  // старый «Замер» при обновлении стирает чужую память: нет файла — берём из сети и кладём обратно
  e.respondWith(caches.open(CACHE).then((c) => c.match(key).then((hit) => hit || fetch(key).then((r) => {
    if (r.ok) c.put(key, r.clone());
    return r;
  }))));
});
