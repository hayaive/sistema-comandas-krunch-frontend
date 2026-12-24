/* Krunch · Service worker (PWA instalable, decisión §15.6).
   Limpieza interna (Elis 2026-12-14): al activarse borra TODAS las
   cachés viejas y el manifiesto/iconos van siempre a la red primero,
   para que un cambio de icono se vea sin que el cliente borre nada.
   La caché lleva la versión de la app (auditoría 2026-12-20): cada
   versión estrena caché y la anterior se borra sola al activarse.
   Auditoría 2026-12-24: en producción el SW se servía con el marcador
   sin sustituir (el despliegue pisaba dist/sw.js), así que la versión
   se lee de la propia URL de registro (/sw.js?v=<versión>, ver
   main.tsx) y el marcador del build queda solo de respaldo: funciona
   aunque el servidor copie este archivo tal cual. */
const VERSION_SW =
  new URL(self.location.href).searchParams.get('v') || '__APP_VERSION__'
const CACHE = `krunch-${VERSION_SW}`
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(['/', '/index.html', '/manifest.webmanifest', '/logo-krunch.png', '/icon-k-192.png', '/icon-k-512.png', '/icon-k-maskable-512.png']))
      .then(() => self.skipWaiting()),
  )
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // Manifiesto e iconos: red primero (nunca servir una copia vieja).
  if (url.pathname === '/manifest.webmanifest' || /icon.*\.png$/.test(url.pathname) || url.pathname === '/favicon.svg') {
    e.respondWith(fetch(request).catch(() => caches.match(request)))
    return
  }
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.match('/index.html')))
    return
  }
  e.respondWith(caches.match(request).then((hit) => hit || fetch(request)))
})
