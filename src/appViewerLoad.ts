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
import { forgetWebgpuLosses, isWebgpuUnstableHere, rememberWebgpuLoss } from './webgpuLosses'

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
  const isWebgpuOut = (isWebgpuLost && !chosen.id.startsWith('threejs')) || (chosen.id === 'auto' && isWebgpuUnstableHere())
  return {
    id: chosen.id,
    name: chosen.displayName ?? chosen.id,
    backend: isWebgpuOut ? createGraphicsBackendSingleThread : chosen,
    /** set when WebGPU was left out, for the settings */
    webglReason: isWebgpuOut ? 'WebGPU stopped working here, choose it by hand to try it again' : undefined,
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
  appViewer.disconnectBackend(true)
  await loadBackend()
  const { renderDistance } = options
  await appViewer.startWithBot(bot, renderDistance)
  // the new world view sends its render distance and the loaded chunks only from init (same as on join)
  void appViewer.worldView?.init(bot.entity.position, bot)
}

let pageShownAt = -Infinity
document.addEventListener('visibilitychange', () => { pageShownAt = performance.now() })

const hasWebgl = () => {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl || gl.isContextLost()) return false
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return true
}

/**
 * After a driver reset there is no WebGL for a while either: the driver needs a moment, and Chrome then keeps the site from using it for up
 * to two minutes. The world stayed empty for good when it was asked for only once.
 */
const waitForWebgl = async () => {
  if (hasWebgl()) return true
  showNotification('The graphics driver was reset', 'The picture comes back in up to 2 minutes', true, undefined, undefined, false)
  for (let i = 0; i < 130; i++) {
    // eslint-disable-next-line no-await-in-loop
    await new Promise(resolve => { setTimeout(resolve, 1000) })
    if (hasWebgl()) return true
  }
  return false
}

/**
 * The graphics driver crashed or was reset (WebGPU): the picture would stay frozen, so the game goes on in WebGL. Not in WebGPU again: in
 * Chrome that crashed the whole tab (tested by crashing its GPU process).
 */
const recoverGraphics = async (reason: string) => {
  console.warn('The graphics device was lost, using WebGL from here on:', reason)
  // phones take it away in the background, that is no crash (the page may hear of it only when it is back)
  if (document.visibilityState === 'hidden') {
    await new Promise(resolve => { document.addEventListener('visibilitychange', resolve, { once: true }) })
  } else if (performance.now() - pageShownAt > 10_000) {
    rememberWebgpuLoss()
  }
  isWebgpuLost = true
  if (!await waitForWebgl()) {
    showNotification('The graphics driver stopped', 'Restart the browser to get the picture back', true, undefined, undefined, false)
    return
  }
  // in Safari the block textures are gone with the graphics process
  await appViewer.resourcesManager.restorePictures().catch(err => console.error('Could not make the textures again', err))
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
    forgetWebgpuLosses()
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
