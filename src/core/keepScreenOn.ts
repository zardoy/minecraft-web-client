interface KeepScreenOnOptions {
  isWanted: () => boolean
  request: () => Promise<WakeLockSentinel>
  onChange: (lock: WakeLockSentinel | undefined) => void
  /** Refused although the player has just touched the page, so asking again will not help. Called once. */
  onRefused: (error: unknown) => void
  /** Where taps and keys arrive (the document) */
  gestures: EventTarget
  signal: AbortSignal
}

/**
 * Holds a screen wake lock while it is wanted. Browsers may refuse one: Safari does until the player has tapped the page, which is always the
 * case after joining by a link. It is asked for again at the next tap or key then.
 */
export const keepScreenOn = ({ isWanted, request, onChange, onRefused, gestures, signal }: KeepScreenOnOptions) => {
  let lock: WakeLockSentinel | undefined
  let isRequesting = false
  let waitsForGesture = false
  let isRefusalReported = false

  const isNeeded = () => isWanted() && !signal.aborted

  const update = async (isAfterGesture = false) => {
    if (!isNeeded()) {
      void lock?.release()
      return
    }
    if (lock || isRequesting) return
    isRequesting = true
    try {
      const newLock = await request()
      waitsForGesture = false
      if (!isNeeded()) {
        void newLock.release()
        return
      }
      lock = newLock
      newLock.addEventListener('release', () => {
        lock = undefined
        onChange(undefined)
      }, { once: true })
      onChange(newLock)
    } catch (err) {
      waitsForGesture = !isAfterGesture
      if (isAfterGesture && !isRefusalReported) {
        isRefusalReported = true
        onRefused(err)
      }
    } finally {
      isRequesting = false
    }
  }

  // not pointerdown / touchstart: Safari does not count them as a gesture
  const onGesture = () => {
    if (waitsForGesture) void update(true)
  }
  for (const type of ['click', 'touchend', 'keydown']) {
    gestures.addEventListener(type, onGesture, { signal, capture: true, passive: true })
  }
  signal.addEventListener('abort', () => {
    void update()
  })

  return {
    update () {
      void update()
    },
  }
}
