import { isCypress } from './standaloneUtils'

const getState = async (worker: ServiceWorker) => new Promise<ServiceWorkerState>(resolve => {
  const check = () => {
    if (worker.state === 'activated' || worker.state === 'redundant') resolve(worker.state)
  }
  worker.addEventListener('statechange', check)
  check()
})

/** Removes the service worker of an earlier build (or of a production build on the same port in development) and its files */
const removeServiceWorker = async () => {
  const scope = new URL('./', location.href).href
  const registration = await navigator.serviceWorker.getRegistration(scope)
  // other apps can live on the same domain
  if (registration?.scope === scope) await registration.unregister()
  for (const name of await caches.keys()) {
    if (/^(mwc-app|workbox-)/.test(name) && name.endsWith(scope)) await caches.delete(name) // eslint-disable-line no-await-in-loop
  }
}

/**
 * Registers the offline worker (scripts/serviceWorker/worker.js) in builds made with ENABLE_SERVICE_WORKER=true.
 * Resolves to true when the current version is saved for offline use, which can take a while.
 */
export const setupServiceWorker = async (): Promise<boolean> => {
  if (!('serviceWorker' in navigator) || process.env.SINGLE_FILE_BUILD) return false
  try {
    if (!process.env.ENABLE_SERVICE_WORKER || process.env.NODE_ENV === 'development' || isCypress()) {
      await removeServiceWorker()
      return false
    }

    // the app first
    if (document.readyState !== 'complete') {
      await new Promise(resolve => { window.addEventListener('load', resolve, { once: true }) })
    }
    const registration = await navigator.serviceWorker.register('./service-worker.js')
    // look for a new version now. Offline this fails and the saved version stays
    if (!registration.installing) await registration.update().catch(() => {})
    const newWorker = registration.installing ?? registration.waiting
    return newWorker ? await getState(newWorker) === 'activated' : !!registration.active
  } catch (err) {
    console.warn('Service worker is not available:', err)
    return false
  }
}
