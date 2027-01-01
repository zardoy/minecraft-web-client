const BUILD = {"id":"1825d8c3f77872de7e4b7fc52ea2f99d","hashed":["static/assets/mc-gamedata.a3caad95.gamedata","static/assets/mc-worldgen-data.368a0ba9.zip","static/css/672.de90e9fb.css","static/css/index.407360c3.css","static/font/pixelart-icons-font.8e870108.ttf","static/image/blocksAnimationsAtlas.5f5d0cf6.png","static/image/blocksAtlasLatest.1f73a474.png","static/image/blocksAtlasLegacy.5c76823d.png","static/image/isles.91ea480d.png","static/image/itemsAtlasLatest.a6a2c007.png","static/js/672.a88018be.js","static/js/930.ec7b68ab.js","static/js/async/246.5b02bcee.js","static/js/async/474.bd187217.js","static/js/async/494.d3e54ade.js","static/js/async/601.f9c91c08.js","static/js/async/716.ba0d45cb.js","static/js/async/801.6694d233.js","static/js/async/834.78fae016.js","static/js/async/838.8885e119.js","static/js/async/mc-assets.d40a1359.js","static/js/async/mc-data.c8c6d22f.js","static/js/index.26c38607.js","static/js/lib-polyfill.b0fbdb1e.js","static/js/lib-react.2ae75c39.js","worldgen-worker.8dccf328.js"],"plain":["./","favicon.png","loading-bg.jpg","manifest.json","mesherWasm.js","mojangles.ttf","release.json","sounds.js","wasm_mesher_bg.wasm","webgpuWorker.js","worldWorker.js"]}
// Service worker of the app: makes it work offline, online the page always comes from the network.
// The build adds `const BUILD = { hashed, plain, id }` on top (see generate.ts), so every new build is a new worker.
//
//   page (`./`)                    network, the saved copy when the network fails or is too slow
//   hashed files (`static/**`)     saved copy, their content never changes
//   other files of the app         network, the saved copy when the network fails
//   everything else                not touched (proxy api, version.txt, other pages and apps on the same domain, other domains)
//
// The saved files are always one complete build: `./` and the other files without a hash are replaced together, after every hashed file is there.

const SLOW_NETWORK_MS = 3000
/** the user pressed reload: they want the newest page, so give the network more time */
const SLOW_NETWORK_RELOAD_MS = 10_000
/** the browser says there is no network, a server on localhost can still answer. Without a limit iOS waits for tens of seconds */
const OFFLINE_MS = 300

const { scope } = self.registration
const CACHE = `mwc-app ${scope}`
const toUrl = file => new URL(file, scope).href
const hashedFiles = BUILD.hashed.map(toUrl)
const plainFiles = BUILD.plain.map(toUrl)
/** a list of the files of the saved build, stored next to them */
const FILES_LIST = toUrl('__saved-files.json')

/** `cache.match` ignoring Vary: requests of the page have other headers than the ones made here */
const match = (cache, url) => cache.match(url, { ignoreVary: true })
const saved = async url => match(await caches.open(CACHE), url)
const wait = ms => new Promise(resolve => { setTimeout(resolve, ms) })

// #region install and update

self.addEventListener('install', event => {
  event.waitUntil(saveFiles().then(() => self.skipWaiting()))
})

const saveFiles = async () => {
  const cache = await caches.open(CACHE)
  // One by one, the game is loading at the same time. An interrupted install continues here on the next visit.
  for (const url of hashedFiles) {
    if (!await match(cache, url)) await cache.add(url)
  }
  // all or nothing
  await cache.addAll(plainFiles.map(url => new Request(url, { cache: 'no-cache' })))
}

self.addEventListener('activate', event => {
  event.waitUntil(removeOldFiles().then(() => self.clients.claim()))
})

/** Files of the previous build stay until the next update: tabs that still run it load parts of the app later */
const removeOldFiles = async () => {
  const cache = await caches.open(CACHE)
  const list = await cache.match(FILES_LIST)
  const files = [...hashedFiles, ...plainFiles]
  const keep = new Set([...files, ...list ? await list.json() : []])
  await cache.put(FILES_LIST, new Response(JSON.stringify(files)))
  for (const { url } of await cache.keys()) {
    if (!keep.has(url) && url !== FILES_LIST) await cache.delete(url)
  }
  if (!list) return
  // left by the Workbox worker of older versions
  for (const name of await caches.keys()) {
    if (name.startsWith('workbox-') && name.endsWith(scope)) await caches.delete(name)
  }
}

// #endregion

/** Pages and workers that got the saved copy. They get all other files from there too, so they never mix two builds */
const savedClients = new Set()

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || request.headers.has('range')) return
  const { origin, pathname } = new URL(request.url)
  const url = origin + pathname

  if (request.mode === 'navigate') {
    if (url === scope || url === toUrl('index.html')) event.respondWith(getPage(event))
  } else if (url.startsWith(toUrl('static/')) || hashedFiles.includes(url)) {
    event.respondWith(getHashedFile(request, url))
  } else if (plainFiles.includes(url)) {
    event.respondWith(getPlainFile(event, url))
  }
})

const getHashedFile = async (request, url) => {
  // the second one is for tabs opened before the Workbox worker was replaced
  return await saved(url) ?? await match(caches, url) ?? fetch(request)
}

const getPage = async ({ request, resultingClientId }) => {
  const network = fetch(request)
  const copy = await saved(scope)
  if (!copy) return network

  const slow = !navigator.onLine ? OFFLINE_MS : request.cache === 'default' ? SLOW_NETWORK_MS : SLOW_NETWORK_RELOAD_MS
  const response = await Promise.race([network.catch(() => {}), wait(slow)])
  if (response && response.status < 500) return response
  savedClients.add(resultingClientId)
  return copy
}

const getPlainFile = async ({ request, clientId, resultingClientId }, url) => {
  const copy = await saved(url)
  if (copy && (savedClients.has(clientId) || !navigator.onLine)) {
    // a worker script: the files this worker loads
    if (resultingClientId) savedClients.add(resultingClientId)
    return copy
  }
  try {
    const response = await fetch(request)
    if (response.status < 500 || !copy) return response
  } catch (err) {
    if (!copy) throw err
  }
  return copy
}
