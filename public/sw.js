// Service worker de FinanControl: hace que la app se pueda instalar y que
// abra sin internet. Solo guarda archivos propios de la app; nunca guarda
// datos de Supabase ni anuncios (todo lo que viene de otro dominio pasa
// directo). Los datos del usuario los guarda la propia app (src/lib/sync.ts).
const CACHE = 'financontrol-v2'
const SHELL = '/index.html'
const PUBLIC_FILES = [
  '/theme-init.js',
  '/favicon.svg',
  '/manifest.webmanifest',
  '/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
]
// Con una conexión muy lenta se abre la copia guardada en vez de esperar.
const NAVIGATION_TIMEOUT_MS = 4000

/**
 * Guarda todos los archivos de la versión publicada (la lista la escribe el
 * build en precache.json) y borra los de versiones anteriores.
 */
async function precacheBuild() {
  const response = await fetch('/precache.json', { cache: 'no-store' })
  if (!response.ok) return
  const files = await response.json()
  const cache = await caches.open(CACHE)
  const cached = await cache.keys()
  const cachedPaths = new Set(cached.map((request) => new URL(request.url).pathname))
  await Promise.all(
    files.filter((file) => !cachedPaths.has(file)).map((file) => cache.add(file).catch(() => {})),
  )
  const current = new Set(files)
  await Promise.all(
    cached
      .filter((request) => {
        const path = new URL(request.url).pathname
        return path.startsWith('/assets/') && !current.has(path)
      })
      .map((request) => cache.delete(request)),
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([SHELL, ...PUBLIC_FILES]))
      .then(() => precacheBuild())
      .catch(() => {}),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

const withTimeout = (promise, ms) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Páginas: primero la red, para recibir siempre la última versión (y con
  // ella se actualizan los archivos guardados). Sin conexión, o si la red
  // tarda demasiado, se abre la copia guardada de la app.
  if (request.mode === 'navigate') {
    const network = fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone()
        event.waitUntil(
          caches
            .open(CACHE)
            .then((cache) => cache.put(SHELL, copy))
            .then(() => precacheBuild())
            .catch(() => {}),
        )
      }
      return response
    })
    event.respondWith(
      withTimeout(network, NAVIGATION_TIMEOUT_MS).catch(async () => (await caches.match(SHELL)) || network),
    )
    return
  }

  // Archivos con hash en el nombre: nunca cambian, se sirven desde la caché.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone()
              caches.open(CACHE).then((cache) => cache.put(request, copy))
            }
            return response
          }),
      ),
    )
    return
  }

  // Resto de archivos propios (ícono, tema...): la copia guardada al instante
  // y se actualiza por detrás.
  if (PUBLIC_FILES.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone()
              caches.open(CACHE).then((cache) => cache.put(request, copy))
            }
            return response
          })
          .catch(() => cached)
        if (cached) event.waitUntil(network.catch(() => {}))
        return cached || network
      }),
    )
  }
})
