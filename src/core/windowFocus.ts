import { isMobile } from 'minecraft-renderer/src/lib/simpleUtils'

/**
 * Safari on phones and tablets sends `blur` when the player switches tabs but no `focus` when they come back, and `document.hasFocus()` stays
 * false on the visible page. There a page that can be seen is the one being played.
 */
const isShownOnTouchDevice = () => isMobile() && document.visibilityState === 'visible'

export const isWindowFocused = () => document.hasFocus() || isShownOnTouchDevice()

/** Calls back only when the state changes, it starts as focused. */
export const watchWindowFocus = (onFocus: () => void, onBlur: () => void) => {
  let focused = true
  const set = (value: boolean) => {
    if (focused === value) return
    focused = value
    if (value) onFocus()
    else onBlur()
  }
  const gotInput = () => set(true)

  window.addEventListener('focus', gotInput)
  window.addEventListener('blur', () => set(isShownOnTouchDevice()))
  document.addEventListener('visibilitychange', () => set(isWindowFocused()))
  // whoever presses something is playing, whatever the browser says about focus
  window.addEventListener('pointerdown', gotInput, { capture: true, passive: true })
  window.addEventListener('keydown', gotInput, { capture: true, passive: true })
}
