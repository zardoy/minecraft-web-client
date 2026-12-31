import { proxy } from 'valtio'
import { subscribeKey } from 'valtio/utils'
import {
  createGraphicsBackendSingleThread,
  createGraphicsBackendOffThread,
  createGraphicsBackendAuto,
  createGraphicsBackendWebGPU,
  createGraphicsBackendWebGPUOffThread
} from 'minecraft-renderer/src'
import { beforeRenderFrame } from './beforeRenderFrame'
import { options, setRendererForDefaults } from './optionsStorage'
import { appViewer, modalStackUpdateChecks } from './appViewer'
import { miscUiState } from './globalState'
import { watchOptionsAfterViewerInit } from './watchOptions'
import { pixelartIcons } from './react/PixelartIcon'
import { showNotification } from './react/NotificationProvider'
import { showMiniNotification } from './react/MiniNotification'

// the first one is the default ('auto' option): WebGPU where the browser has it, three.js/WebGL otherwise
export const appGraphicBackends = [
  createGraphicsBackendAuto,
  createGraphicsBackendWebGPU,
  // the offscreen ones need their worker, and a single html file has only the workers rsbuild.config.ts puts into it
  ...(process.env.SLIM_BUILD === 'true' ? [] : [createGraphicsBackendWebGPUOffThread]),
  createGraphicsBackendSingleThread,
  ...(process.env.SINGLE_FILE_BUILD_MODE ? [] : [createGraphicsBackendOffThread]),
]

/** WebGPU lost its device: WebGL until the page is reloaded, whatever the setting says. */
let isWebgpuLost = false

/** What the renderer that runs now draws with. The setting alone does not tell: Auto decides when it loads. */
export const activeGraphics = proxy({ api: undefined as 'WebGPU' | 'WebGL' | undefined })

export const getCurrentGraphicsBackend = () => {
  const saved = options.activeRenderer
  const found = appGraphicBackends.find(backend => backend.id === saved)
  // settings are shared between builds on sibling subdomains, so the saved renderer may not exist in this one (e.g. webgpu)
  const chosen = found ?? appGraphicBackends[0]
  const backend = isWebgpuLost && !chosen.id.startsWith('threejs') ? createGraphicsBackendSingleThread : chosen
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
  activeGraphics.api = undefined
  await appViewer.loadBackend(backend)
  const activeId = appViewer.backend?.id
  activeGraphics.api = activeId ? (activeId.startsWith('webgpu') ? 'WebGPU' : 'WebGL') : undefined
  if (activeId) setRendererForDefaults(activeGraphics.api === 'WebGPU')
  modalStackUpdateChecks()
}
window.loadBackend = loadBackend

const restartWorldRenderer = async () => {
  if (appViewer.currentDisplay !== 'world' || !bot) return
  appViewer.resetBackend(true)
  await loadBackend()
  const { renderDistance } = options
  await appViewer.startWithBot(bot, renderDistance)
  // the new world view sends its render distance and the loaded chunks only from init (same as on join)
  void appViewer.worldView?.init(bot.entity.position, bot)
}

/**
 * The graphics driver crashed or was reset (WebGPU): the picture would stay frozen, so the game goes on in WebGL. Not in WebGPU again: in
 * Chrome that crashed the whole tab (tested by crashing its GPU process).
 */
const recoverGraphics = async (reason: string) => {
  console.warn('The graphics device was lost, using WebGL from here on:', reason)
  // phones take it away in the background
  if (document.visibilityState === 'hidden') {
    await new Promise(resolve => { document.addEventListener('visibilitychange', resolve, { once: true }) })
  }
  isWebgpuLost = true
  await restartWorldRenderer()
  showNotification('Switched to WebGL', 'The graphics driver was reset. Reload the page to use WebGPU again')
}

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
    // without this a renderer picked in the main menu was used only after a page reload
    if (appViewer.currentDisplay === 'menu') await loadBackend()
    else await restartWorldRenderer()
  })
  customEvents.on('gameLoaded', () => {
    if (activeGraphics.api === 'WebGPU') showMiniNotification('WebGPU active', pixelartIcons.zap)
  })
  appViewer.onGraphicsLost = reason => {
    void recoverGraphics(reason)
  }
}

const animLoop = () => {
  for (const fn of beforeRenderFrame) fn()
  requestAnimationFrame(animLoop)
}
requestAnimationFrame(animLoop)
