import { subscribeKey } from 'valtio/utils'
import type { ConnectOptions } from './connect'
import { lastConnectOptions } from './appStatus'
import { miscUiState } from './globalState'
import { disabledSettings, options } from './optionsStorage'
import { getWorldsPath } from './react/SingleplayerProvider'
import { draftToKeep, renderDistanceAfterCrash, stableRenderDistance } from './crashRecovery'
import { currentDeviceInfo } from './worldgen/lowMemoryDevice'

// The browser kills a page that takes too much memory. Safari on iPhones then loads it again by itself, which looks like a random restart.
// While a world is open and visible, sessionStorage (it survives the kill) says which one. Leaving in any normal way removes the mark, so
// finding it on page load means the page was killed: the player is asked to reconnect (CrashRecoveryProvider) and gets the unsent chat
// text back. On devices with a known limit the render distance also goes down a step, or the next try would end the same way.
const MARK = 'openWorld'

type OpenWorldMark = {
  /** the Web Lock the page holds as long as it lives: a duplicated tab copies sessionStorage, but its original is still there */
  lock: string
  renderDistance: number
  stableRenderDistance?: number
  connect?: ConnectOptions
  /** singleplayer world stored in the browser */
  savePath?: string
  chatDraft?: string
}

export type CrashedSession = Pick<OpenWorldMark, 'connect' | 'savePath' | 'chatDraft'> & {
  /** set when it was lowered */
  renderDistance?: { from: number, to: number }
}

const lock = `openWorld-${Math.random().toString(36).slice(2)}`
let playing = false
let chatDraft = ''

const getSession = (): Pick<OpenWorldMark, 'connect' | 'savePath'> => {
  const connect = lastConnectOptions.value
  if (connect?.singleplayer) {
    const { worldFolder } = connect.serverOverrides ?? {}
    // others are only in memory, or in a folder the player has to open again
    return worldFolder?.startsWith(`${getWorldsPath()}/`) ? { savePath: worldFolder } : {}
  }
  // a packets replay holds the whole file
  return connect && !connect.worldStateFileContents ? { connect } : {}
}

const updateMark = () => {
  // the system may drop a page in the background at any time: nothing to recover from
  if (!playing || document.visibilityState === 'hidden') {
    sessionStorage.removeItem(MARK)
    return
  }
  const mark: OpenWorldMark = {
    lock,
    renderDistance: options.renderDistance,
    stableRenderDistance: stableRenderDistance(currentDeviceInfo(), appViewer.backend?.id),
    chatDraft: draftToKeep(chatDraft),
    ...getSession()
  }
  try {
    sessionStorage.setItem(MARK, JSON.stringify(mark))
  } catch (err) {
    console.warn('Could not save the open world for recovery', err)
  }
}

/** The world starts to load: that is when most memory is taken. */
export const markWorldOpen = () => {
  playing = true
  // held until the page is gone. Not there on plain http
  void navigator.locks?.request(lock, async () => new Promise(() => {}))
  updateMark()
}

/** The text in the open chat, '' when it is closed. */
export const setChatDraft = (text: string) => {
  if (text === chatDraft) return
  chatDraft = text
  if (playing) updateMark()
}

const isPageAlive = async (lockName: string) => {
  const isHeld = async () => !!(await navigator.locks?.query())?.held?.some(({ name }) => name === lockName)
  if (!await isHeld()) return false
  // a page killed just now may not be cleaned up yet
  await new Promise(resolve => { setTimeout(resolve, 500) })
  return isHeld()
}

export const hasCrashedSession = () => sessionStorage.getItem(MARK) !== null

/** What was open when the page was killed; undefined when it was not. Lowers the render distance where the device has a known limit. */
export const takeCrashedSession = async (): Promise<CrashedSession | undefined> => {
  const saved = sessionStorage.getItem(MARK)
  sessionStorage.removeItem(MARK)
  if (!saved) return
  const mark: OpenWorldMark = JSON.parse(saved)
  if (await isPageAlive(mark.lock)) return
  const { connect, savePath, chatDraft, renderDistance: from, stableRenderDistance: stable } = mark
  const session: CrashedSession = { connect, savePath, chatDraft }
  // set by the page link or the server: not ours to change
  if (stable !== undefined && !disabledSettings.value.has('renderDistance')) {
    const to = renderDistanceAfterCrash(from, stable)
    if (to < options.renderDistance) {
      options.renderDistance = to
      session.renderDistance = { from, to }
    }
  }
  return session
}

subscribeKey(miscUiState, 'gameLoaded', loaded => {
  playing = loaded
  updateMark()
})
subscribeKey(options, 'renderDistance', updateMark)
document.addEventListener('visibilitychange', updateMark)
window.addEventListener('pagehide', () => sessionStorage.removeItem(MARK))
// back from the page cache
window.addEventListener('pageshow', () => {
  if (playing) updateMark()
})
