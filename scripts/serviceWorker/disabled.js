// This build has no service worker (ENABLE_SERVICE_WORKER is not set). Browsers that got one from an earlier build check this file for
// updates: it takes over and removes itself, so the next visit loads the app from the network. Without this file they would keep the old build.
// A page of the old build may still be open and needs its files: they stay readable until the new page deletes them (src/serviceWorker.ts).

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', event => {
  event.waitUntil(self.registration.unregister())
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope + 'static/')) return
  event.respondWith(caches.match(request, { ignoreVary: true }).then(response => response ?? fetch(request)))
})
