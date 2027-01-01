// not all options are watched here

import { subscribeKey } from 'valtio/utils'
import { detectGpuRenderer, isWeakMobileGpu } from 'minecraft-renderer/src/graphicsBackend/gpuTier'
import { isMobile } from 'minecraft-renderer/src/lib/simpleUtils'
import {
  applyRendererEnableLighting,
  applyRendererWorldViewOptions,
  subscribeRendererOptions
} from 'minecraft-renderer/src/graphicsBackend/rendererOptionsSync'
import { WorldView } from 'minecraft-renderer/src/worldView/worldView'
import { options, watchValue } from './optionsStorage'
import { reloadChunks } from './utils'
import { miscUiState } from './globalState'
import { isCypress } from './standaloneUtils'

subscribeKey(options, 'renderDistance', reloadChunks)

watchValue(options, o => {
  document.documentElement.style.setProperty('--chatScale', `${o.chatScale / 100}`)
  document.documentElement.style.setProperty('--chatWidth', `${o.chatWidth}px`)
  document.documentElement.style.setProperty('--chatHeight', `${o.chatHeight}px`)
  // gui scale is set in scaleInterface.ts
})
const updateTouch = (o) => {
  miscUiState.currentTouch = !o.forceDisableTouchControls && (o.alwaysShowMobileControls || isMobile())
}
watchValue(options, updateTouch)
window.matchMedia('(pointer: coarse)').addEventListener('change', (e) => {
  updateTouch(options)
})

/** happens once */
export const watchOptionsAfterViewerInit = () => {
  subscribeRendererOptions(appViewer, options, {
    isCypress: isCypress(),
    onRegisterFocusHandlers ({ onFocus, onBlur }) {
      window.addEventListener('focus', onFocus)
      window.addEventListener('blur', onBlur)
    },
  })

  // VR prompt X sets inWorldRenderingConfig.vrSupport only; mirror to stored settings so it stays off.
  subscribeKey(appViewer.inWorldRenderingConfig, 'vrSupport', value => {
    if (!value && options.vrSupport) {
      options.vrSupport = false
    }
  })

  // Volume — app-only (not in renderer sync)
  watchValue(options, o => {
    appViewer.inWorldRenderingConfig.volume = Math.max(o.volume / 100, 0)
  })

  subscribeKey(options, 'newVersionsLighting', () => {
    applyRendererEnableLighting(
      appViewer,
      options.newVersionsLighting,
      typeof bot === 'undefined' || !bot ? false : bot.supportFeature('blockStateId')
    )
  })

  customEvents.on('mineflayerBotCreated', () => {
    applyRendererEnableLighting(
      appViewer,
      options.newVersionsLighting,
      bot.supportFeature('blockStateId')
    )

    // play.mcraft.fun can announce rain and never tell its strength. Vanilla shows none then, here it belongs to the look of the spawn. Low-end
    // phones go without: the drops take 1 ms of every frame there
    const showsRainOfUnknownStrength = !isWeakMobileGpu(detectGpuRenderer())
    let isStrengthKnown = false
    const updateRaining = () => {
      if (bot.isRaining !== undefined) {
        //@ts-expect-error - rainState is not in the type definition yet
        const hasStrength = bot.rainState > 0 || (!isStrengthKnown && showsRainOfUnknownStrength)
        appViewer.inWorldRenderingConfig.isRaining = bot.isRaining && hasStrength
      }
    }
    bot._client.on('game_state_change', packet => {
      // a name or its number, depending on the version
      const reason = String(packet.reason)
      if (reason === 'start_raining' || reason === '1') isStrengthKnown = false
      else if (reason === 'rain_level_change' || reason === '7') isStrengthKnown = true
      updateRaining()
    })

    updateRaining()

    //@ts-expect-error - weatherUpdate is not in the type definition yet
    bot.on('weatherUpdate', () => {
      updateRaining()
    })
    bot.on('rain', () => {
      updateRaining()
    })
  })
}

export const watchOptionsAfterWorldViewInit = (worldView: WorldView) => {
  watchValue(options, o => {
    if (!worldView) return
    applyRendererWorldViewOptions(appViewer, worldView, o)
  })
}
