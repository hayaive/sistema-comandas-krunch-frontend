/* Krunch · Service worker mínimo (PWA instalable, decisión §15.6).
   Cachea el cascarón de la app para que abra rápido en los equipos del
   puesto. Los datos viven en localStorage; este SW no los toca. */
const CACHE = 'krunch-v1'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/','/index.html','/manifest.webmanifest','/logo-krunch.png'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET') return
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.match('/index.html')))
    return
  }
  e.respondWith(caches.match(request).then((hit) => hit || fetch(request)))
})
