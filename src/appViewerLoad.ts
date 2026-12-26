import { subscribeKey } from 'valtio/utils'
import { createGraphicsBackendSingleThread, createGraphicsBackendOffThread } from 'minecraft-renderer/src'
import { beforeRenderFrame } from './beforeRenderFrame'
import { options } from './optionsStorage'
import { appViewer, modalStackUpdateChecks } from './appViewer'
import { miscUiState } from './globalState'
import { watchOptionsAfterViewerInit } from './watchOptions'
import { showNotification } from './react/NotificationProvider'

export const appGraphicBackends = [
  createGraphicsBackendSingleThread,
  createGraphicsBackendOffThread,
]

export const getCurrentGraphicsBackend = () => {
  const saved = options.activeRenderer
  const found = appGraphicBackends.find(backend => backend.id === saved)
  // settings are shared between builds on sibling subdomains, so the saved renderer may not exist in this one (e.g. webgpu)
  const backend = found ?? appGraphicBackends[0]
  return {
    id: backend.id,
    name: backend.displayName ?? backend.id,
    backend,
    unavailable: saved && saved !== 'auto' && !found ? saved : undefined
  }
}

const loadBackend = async () => {
  const { backend, name, unavailable } = getCurrentGraphicsBackend()
  // the setting is kept as is: the build that has that renderer still uses it
  if (unavailable) {
    showNotification(`Renderer "${unavailable}" is not available here`, `Using ${name}`)
  }
  if (appViewer.backend) {
    appViewer.disconnectBackend()
  }
  await appViewer.loadBackend(backend)
  modalStackUpdateChecks()
}
window.loadBackend = loadBackend

export const appLoadBackend = async () => {
  if (process.env.SINGLE_FILE_BUILD_MODE) {
    const unsub = subscribeKey(miscUiState, 'fsReady', () => {
      if (miscUiState.fsReady) {
        // don't do it earlier to load fs and display menu faster
        void loadBackend()
        unsub()
      }
    })
  } else {
    setTimeout(() => {
      void loadBackend()
    })
  }

  watchOptionsAfterViewerInit()

  // reset backend when renderer changes
  subscribeKey(options, 'activeRenderer', async () => {
    if (appViewer.currentDisplay === 'world' && bot) {
      appViewer.resetBackend(true)
      await loadBackend()
      const { renderDistance } = options
      void appViewer.startWithBot(bot, renderDistance)
    }
  })
}

const animLoop = () => {
  for (const fn of beforeRenderFrame) fn()
  requestAnimationFrame(animLoop)
}
requestAnimationFrame(animLoop)
