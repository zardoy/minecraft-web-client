import { proxy, subscribe } from 'valtio/vanilla'
import { subscribeKey } from 'valtio/utils'
import { omitObj } from '@zardoy/utils'
import { migrateRendererOptions } from 'minecraft-renderer/src/graphicsBackend/rendererDefaultOptions'
import { detectGpuRenderer, isWeakMobileGpu } from 'minecraft-renderer/src/graphicsBackend/gpuTier'
import { appQueryParams, appQueryParamsArray } from './appParams'
import type { AppConfig } from './appConfig'
import { appStorage } from './react/appStorageProvider'
import { miscUiState } from './globalState'
import { defaultOptions } from './defaultOptions'
import { defaultRenderDistance } from './renderDistanceDefault'
import { currentDeviceInfo } from './worldgen/lowMemoryDevice'

const isDev = process.env.NODE_ENV === 'development'
const initialAppConfig = process.env?.INLINED_APP_CONFIG as AppConfig ?? {}

// const qsOptionsRaw = new URLSearchParams(location.search).getAll('setting')
const qsOptionsRaw = appQueryParamsArray.setting ?? []
export const qsOptions = Object.fromEntries(qsOptionsRaw.map(o => {
  const [key, value] = o.split(':')
  return [key, JSON.parse(value)]
}))

// Track which settings are disabled (controlled by QS or forced by config)
export const disabledSettings = proxy({
  value: new Set<string>(Object.keys(qsOptions))
})
export const serverChangedSettings = proxy({
  value: new Set<string>()
})

const isDeepEqual = (a: any, b: any): boolean => {
  if (a === b) return true
  if (typeof a !== typeof b) return false
  if (typeof a !== 'object') return false
  if (a === null || b === null) return a === b
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false
    return a.every((item, index) => isDeepEqual(item, b[index]))
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) return false
  return keysA.every(key => isDeepEqual(a[key], b[key]))
}

/** the touch button layout that was the default until the layout moved jump / sneak up (it was saved for everyone, see below) */
const PREVIOUS_DEFAULT_TOUCH_POSITIONS = { action: [70, 76], sneak: [84, 76], break: [70, 57], jump: [84, 57] }

const migrateOptions = (options: Partial<AppOptions & Record<string, any>>) => {
  // `options` are the saved changes: this used to copy the default layout into them for every player, which froze it (a new default never
  // reached anyone). A saved layout that is just a default (empty, or the previous default) is dropped, so the current default applies.
  if (Object.keys(options.touchControlsPositions ?? {}).length === 0 || isDeepEqual(options.touchControlsPositions, PREVIOUS_DEFAULT_TOUCH_POSITIONS)) {
    delete options.touchControlsPositions
  }
  if (options.jeiEnabled) {
    options.inventoryJeiEnabled = options.jeiEnabled
    delete options.jeiEnabled
  }
  // a layout saved before the jump button existed
  if (options.touchControlsPositions && options.touchControlsPositions.jump === undefined) {
    options.touchControlsPositions.jump = defaultOptions.touchControlsPositions.jump
  }
  if (options.touchControlsType === 'joystick-buttons') {
    options.touchInteractionType = 'buttons'
  }
  if (options.lowMemoryMode) {
    options.rendererWorldPerformance = 'low-energy'
    delete options.lowMemoryMode
  }
  // the music switch is gone, volume 0 turns music off
  if (options.enableMusic === false) options.musicVolume = 0
  delete options.enableMusic
  if (typeof options.multiplayerRenderDistance === 'number') {
    const mp = options.multiplayerRenderDistance
    options.renderDistance = Math.max(options.renderDistance ?? 0, mp)
    delete options.multiplayerRenderDistance
  }

  if (options.renderDistance !== undefined && !(Number.isFinite(options.renderDistance) && options.renderDistance >= 1)) {
    delete options.renderDistance
  }
  // from June to December 2026 the default (3) was saved for every player at the first start, so no later default reached anyone
  if (!appStorage.renderDistanceIsChosen) {
    if (options.renderDistance === 3) delete options.renderDistance
    appStorage.renderDistanceIsChosen = true
  }

  migrateRendererOptions(options)

  return options
}

export type AppOptions = typeof defaultOptions

export const getChangedSettings = () => {
  return Object.fromEntries(
    Object.entries(appStorage.changedSettings).filter(([key, value]) => !isDeepEqual(defaultOptions[key], value))
  )
}

export const options: AppOptions = proxy({
  ...defaultOptions,
  ...initialAppConfig.defaultSettings,
  ...migrateOptions(appStorage.changedSettings),
  ...qsOptions
})

window.options = window.settings = options

/** the settings as the page loaded them: a setting that applies after a reload is still pending while it differs from this */
export const optionsAtPageLoad: Readonly<AppOptions> = JSON.parse(JSON.stringify(options))

/** Some defaults depend on the renderer, and only a running one tells whether it is WebGPU. What the player chose stays. */
export const setRendererForDefaults = (isWebgpu: boolean) => {
  const isWeakGpu = isWeakMobileGpu(detectGpuRenderer())
  defaultOptions.renderDistance = defaultRenderDistance(currentDeviceInfo(), { isWeakGpu, isWebgpu })
  if ('renderDistance' in (initialAppConfig.defaultSettings ?? {}) || 'renderDistance' in appStorage.changedSettings) return
  if (disabledSettings.value.has('renderDistance') || serverChangedSettings.value.has('renderDistance')) return
  options.renderDistance = defaultOptions.renderDistance
}

export const resetOptions = () => {
  Object.assign(options, defaultOptions)
  appStorage.changedSettings = {}
}

export const resetSelectedOptions = (keys: Iterable<string>) => {
  for (const key of keys) {
    if (!(key in defaultOptions)) continue
    if (disabledSettings.value.has(key) || serverChangedSettings.value.has(key)) continue
    const defaultValue = defaultOptions[key as keyof typeof defaultOptions]
    options[key as any] = defaultValue
    delete appStorage.changedSettings[key]
  }
}

Object.defineProperty(window, 'debugChangedOptions', {
  get () {
    return getChangedSettings()
  },
})

subscribe(options, (ops) => {
  if (appQueryParams.freezeSettings === 'true') return
  for (const op of ops) {
    const [type, path, value] = op
    // let patch
    // let accessor = options
    // for (const part of path) {
    // }
    const key = path[0] as string
    if (disabledSettings.value.has(key) || serverChangedSettings.value.has(key)) continue
    // a value equal to the default is not a change: keeping it saved would freeze today's default for this player (a later default
    // would never reach them, which happened to the touch button layout)
    const defaults = initialAppConfig.defaultSettings as Record<string, unknown> | undefined
    const defaultValue = defaults && key in defaults ? defaults[key] : defaultOptions[key as keyof typeof defaultOptions]
    if (isDeepEqual(options[key], defaultValue)) {
      delete appStorage.changedSettings[key]
      continue
    }
    appStorage.changedSettings[key] = options[key]
  }
})

type WatchValue = <T extends Record<string, any>>(proxy: T, callback: (p: T, isChanged: boolean) => void) => () => void

export const watchValue: WatchValue = (proxy, callback) => {
  const watchedProps = new Set<string>()
  callback(new Proxy(proxy, {
    get (target, p, receiver) {
      watchedProps.add(p.toString())
      return Reflect.get(target, p, receiver)
    },
  }), false)
  const unsubscribes = [] as Array<() => void>
  for (const prop of watchedProps) {
    unsubscribes.push(
      subscribeKey(proxy, prop, () => {
        callback(proxy, true)
      })
    )
  }

  return () => {
    for (const unsubscribe of unsubscribes) {
      unsubscribe()
    }
  }
}

watchValue(options, o => {
  globalThis.excludeCommunicationDebugEvents = o.excludeCommunicationDebugEvents
})

watchValue(options, o => {
  document.body.classList.toggle('disable-assets', o.disableAssets)
})
watchValue(options, o => {
  document.body.style.setProperty('--touch-movement-buttons-opacity', (o.touchButtonsOpacity / 100).toString())
})
watchValue(options, o => {
  document.body.style.setProperty('--touch-movement-buttons-position', (o.touchButtonsPosition * 2) + 'px')
})

export const useOptionValue = (setting, valueCallback) => {
  valueCallback(setting)
  subscribe(setting, valueCallback)
}

export const getAppLanguage = () => {
  if (options.language === 'auto') {
    return miscUiState.appConfig?.defaultLanguage ?? navigator.language
  }
  return options.language
}

export { defaultOptions } from './defaultOptions'
