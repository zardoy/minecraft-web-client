import { subscribeKey } from 'valtio/utils'
import { preventThrottlingWithSound } from '../core/timers'
import { keepScreenOn } from '../core/keepScreenOn'
import { options } from '../optionsStorage'
import { showNotification } from '../react/NotificationProvider'

customEvents.on('mineflayerBotCreated', () => {
  const abortController = new AbortController()

  const maybeGoBackgroundKickPrevention = () => {
    if (options.preventBackgroundTimeoutKick && !bot.backgroundKickPrevention) {
      const unsub = preventThrottlingWithSound()
      bot.on('end', unsub)
      bot.backgroundKickPrevention = true
    }
  }
  maybeGoBackgroundKickPrevention()
  subscribeKey(options, 'preventBackgroundTimeoutKick', (value) => {
    maybeGoBackgroundKickPrevention()
  })

  const currentBot = bot
  const screenLock = keepScreenOn({
    isWanted: () => options.preventSleep && !!navigator.wakeLock,
    request: async () => navigator.wakeLock.request('screen'),
    onChange (lock) {
      currentBot.wakeLock = lock
    },
    onRefused (err) {
      console.warn('Screen wake lock refused', err)
      showNotification('The screen may turn off', 'The browser did not allow "Prevent Device Sleep". Low power mode can be the reason.')
    },
    gestures: document,
    signal: abortController.signal,
  })
  screenLock.update()
  document.addEventListener('visibilitychange', () => {
    // the browser releases the lock of a hidden tab
    if (document.visibilityState === 'visible') screenLock.update()
  }, {
    signal: abortController.signal,
  })
  const unsubscribePreventSleep = subscribeKey(options, 'preventSleep', () => screenLock.update())

  bot.on('end', () => {
    unsubscribePreventSleep()
    abortController.abort()
  })
})

declare module 'mineflayer' {
  interface Bot {
    backgroundKickPrevention?: boolean
    wakeLock?: WakeLockSentinel
  }
}
