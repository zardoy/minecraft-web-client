/**
 * In-game "Report Problem": collects what is needed to act on a report (build, device, GPU, frame rate while playing, settings,
 * server / version / proxy, world rendering state for "nothing is visible", changed keybindings and controls, recent errors) and opens the GitHub bug form with it prefilled, see bugReportBody.ts.
 * Nothing is sent anywhere by this module: the player sees the text on GitHub and decides whether to submit it.
 */
import { lastConnectOptions } from './appStatus'
import { miscUiState } from './globalState'
import { currentPhase, readDevice, readSettings } from './core/perfStats'
import { appViewer } from './appViewer'
import { appStorage } from './react/appStorageProvider'
import { options } from './optionsStorage'
import { buildBugReportEmailBody, buildBugReportUrl, describeUserAgent, formatKeybindingOverrides, type BugReportInfo } from './bugReportBody'

// --- recent errors -------------------------------------------------------------------------------------------------------------

const MAX_ERRORS = 15
const recentErrors: string[] = []

const rememberError = (text: string) => {
  if (!text || text.includes('chrome-extension://') || text.includes('moz-extension://')) return
  const stamped = `[${new Date().toISOString().slice(11, 19)}] ${text}`
  if (recentErrors.at(-1)?.endsWith(text)) return // same error in a loop
  recentErrors.push(stamped)
  if (recentErrors.length > MAX_ERRORS) recentErrors.shift()
}

export const errorText = (error: unknown, fallback?: string) => {
  if (error instanceof Error) return `${error.name}: ${error.message}${error.stack ? ` @ ${error.stack.split('\n').slice(1, 3).map(s => s.trim()).join(' ')}` : ''}`
  return String(error ?? fallback ?? 'unknown error')
}

window.addEventListener('error', (e) => rememberError(errorText(e.error, e.message)))
window.addEventListener('unhandledrejection', (e) => rememberError(`Unhandled rejection: ${errorText(e.reason)}`))

// --- frame rate while playing (the last ~20 s of actual play, not the pause screen the report is opened from) ---------------

const MAX_FRAMES = 1200
const frameTimes: number[] = []
let rafId = 0
let lastFrameAt = 0

const onFrame = (time: number) => {
  rafId = requestAnimationFrame(onFrame)
  const dt = time - lastFrameAt
  lastFrameAt = time
  if (dt <= 0 || dt > 5000 || currentPhase() !== 2) return
  frameTimes.push(dt)
  if (frameTimes.length > MAX_FRAMES) frameTimes.shift()
}

customEvents.on('mineflayerBotCreated', () => {
  frameTimes.length = 0
  cancelAnimationFrame(rafId)
  lastFrameAt = 0
  rafId = requestAnimationFrame(onFrame)
  bot.once('end', () => cancelAnimationFrame(rafId))
})

const frameRateSummary = () => {
  if (frameTimes.length < 30) return undefined
  const total = frameTimes.reduce((a, b) => a + b, 0)
  const sorted = [...frameTimes].sort((a, b) => a - b)
  const p95 = sorted[Math.floor(sorted.length * 0.95)]!
  const stutters = frameTimes.filter(dt => dt > 100).length
  return `${Math.round(frameTimes.length * 1000 / total)} FPS average, 95% of frames under ${Math.round(p95)} ms, ${stutters} frames over 100 ms (last ${Math.round(total / 1000)} s of play)`
}

// --- report ---------------------------------------------------------------------------------------------------------------------

const formatBuild = () => {
  const parts = [process.env.RELEASE_TAG, process.env.BUILD_VERSION].filter(Boolean)
  const buildTime = Number(process.env.BUILD_TIME)
  if (process.env.BUILD_TIME && Number.isFinite(buildTime)) {
    const hoursAgo = Math.round((Date.now() - buildTime) / 3_600_000)
    parts.push(`built ${new Date(buildTime).toISOString().slice(0, 16).replace('T', ' ')} UTC, ${hoursAgo < 48 ? `${hoursAgo}h` : `${Math.round(hoursAgo / 24)}d`} ago`)
  }
  return parts.join(' ') || 'dev build'
}

const describeConnection = () => {
  const connect = lastConnectOptions.value
  if (!connect) return 'not connected (main menu)'
  if (connect.singleplayer || miscUiState.singleplayer) return connect.peerId ? 'joined a friend\'s world (p2p)' : 'singleplayer'
  if (connect.viewerWsConnect) return 'viewer'
  return connect.server ?? 'unknown server'
}

const safe = <T>(read: () => T): T | undefined => {
  try {
    return read()
  } catch {
    return undefined
  }
}

/** For "nothing is visible" reports: did chunks arrive from the server, did the renderer mesh them, is it rendering at all */
const describeWorldRendering = () => {
  const display = appViewer.currentDisplay
  if (display !== 'world') return `not showing a world (display: ${display ?? 'none'})`
  const { world } = appViewer.rendererState
  const nonReactive = appViewer.nonReactiveState
  const received = appViewer.worldView ? Object.keys(appViewer.worldView.loadedChunks).length : undefined
  const meshed = Object.keys(world.chunksLoaded).length
  // the main-thread renderer exposes its meshes; with the off-thread renderer this is left out
  const mainThreadWorld = (globalThis as any).world
  const sections = mainThreadWorld?.sectionObjects ? Object.keys(mainThreadWorld.sectionObjects).length : undefined
  return [
    `chunks received from server ${received ?? '?'}, meshed ${meshed}/${nonReactive.world.chunksTotalNumber}${world.allChunksLoaded ? ' (all)' : ''}`,
    sections === undefined ? undefined : `section meshes ${sections}`,
    world.mesherWork ? 'mesher busy' : undefined,
    world.viewDistanceLimit ? `view distance limit ${world.viewDistanceLimit}` : undefined,
    nonReactive.world.chunksFullInfo && nonReactive.world.chunksFullInfo !== '-' ? `[${nonReactive.world.chunksFullInfo}]` : undefined,
    `renderer FPS ${nonReactive.fps}`,
    appViewer.backend ? undefined : 'NO RENDERER BACKEND',
  ].filter(Boolean).join(', ')
}

const describePlayer = () => {
  const entity = (globalThis as any).bot?.entity
  if (!entity?.position) return undefined
  // only height and dimension: enough for "under the world / in the void", without sharing where the player is
  return `y=${Math.round(entity.position.y)}, dimension ${(globalThis as any).bot.game?.dimension ?? '?'}, game mode ${(globalThis as any).bot.game?.gameMode ?? '?'}`
}

const describeControls = () => {
  const gamepads = safe(() => navigator.getGamepads().filter(Boolean).map(g => g!.id.slice(0, 40)))
  return [
    `autoJump=${options.autoJump}`,
    `mouseSensX=${options.mouseSensX}`,
    `mouseSensY=${options.mouseSensY}`,
    `mouseRawInput=${options.mouseRawInput}`,
    `touchMovementType=${options.touchMovementType}`,
    `touchInteractionType=${options.touchInteractionType}`,
    options.alwaysShowMobileControls ? 'alwaysShowMobileControls' : undefined,
    gamepads?.length ? `gamepads: ${gamepads.join(' | ')}` : undefined,
  ].filter(Boolean).join(', ')
}

export const collectBugReportInfo = (): BugReportInfo => {
  const device = (() => {
    try {
      return readDevice()
    } catch {
      return undefined
    }
  })()
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  const connect = lastConnectOptions.value
  const gameVersion = (globalThis as any).bot?.version as string | undefined
  return {
    build: formatBuild(),
    website: location.href,
    deviceLine: describeUserAgent(navigator.userAgent, nav.userAgentData?.platform, device?.model),
    userAgent: navigator.userAgent,
    gpu: device?.gpu,
    facts: [
      ['Connection', describeConnection()],
      ['Game version', gameVersion ?? connect?.botVersion],
      ['Proxy', connect?.proxy],
      ['World was loaded', connect ? lastConnectOptions.hadWorldLoaded : undefined],
      ['World rendering', safe(describeWorldRendering)],
      ['Player', safe(describePlayer)],
      ['Frame rate', frameRateSummary()],
      ['Screen', device ? `${device.screenW}x${device.screenH} @${device.pixelRatio}x, canvas ${device.canvasW ?? '?'}x${device.canvasH ?? '?'}` : undefined],
      ['Touch screen', device?.touch],
      ['CPU cores', device?.cores],
      ['RAM (GB, rounded by the browser)', device?.ramGb],
      ['Settings', Object.entries(readSettings()).map(([key, value]) => `${key}=${value}`).join(', ')],
      ['Controls', safe(describeControls)],
      ['Keybindings', safe(() => formatKeybindingOverrides(appStorage.keybindings as any))],
      ['Language', navigator.language],
    ],
    recentErrors: [...recentErrors]
  }
}

export const openGithubBugReport = () => {
  window.open(buildBugReportUrl(process.env.GITHUB_URL ?? 'https://github.com/zardoy/minecraft-web-client', collectBugReportInfo()), '_blank')
}

export const openEmailBugReport = () => {
  window.location.href = `mailto:support@mcraft.fun?subject=${encodeURIComponent('Bug report')}&body=${encodeURIComponent(buildBugReportEmailBody(collectBugReportInfo()))}`
}
