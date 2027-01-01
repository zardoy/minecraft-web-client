const modifiers = {
  Control: 'ctrlKey',
  Alt: 'altKey',
  Shift: 'shiftKey',
  Meta: 'metaKey',
} as const

const modifierOf = (code: string) => /^(Control|Alt|Shift|Meta)(Left|Right)?$/.exec(code)?.[1]

const swallow = (e: Event) => {
  e.preventDefault()
  e.stopImmediatePropagation()
}

/** The key that ended the capture may still be held: its repeats must not type into or close the screen below */
const swallowRepeats = (code: string) => {
  const stop = () => {
    window.removeEventListener('keydown', onKeyDown, true)
    window.removeEventListener('keyup', stop, true)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat && e.code === code) swallow(e)
    else stop()
  }
  window.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('keyup', stop, true)
}

/** The click event that follows the bound mouse button must not press something in the screen below */
const swallowClick = () => {
  const events = ['click', 'auxclick', 'contextmenu']
  for (const event of events) window.addEventListener(event, swallow, true)
  setTimeout(() => {
    for (const event of events) window.removeEventListener(event, swallow, true)
  })
}

/**
 * Reads the next key, key with a modifier (`Control+KeyF`) or mouse button (`Mouse0`) straight from the browser, before the
 * game controls and the screens get it: those skip keys typed into a focused input and can hold keys whose release they missed.
 * With `keyboard: false` only Escape is handled. Clicks on a button (Cancel) and taps work as usual. Returns a function that stops reading.
 */
export const captureBinding = ({ keyboard, onBinding, onCancel }: {
  keyboard: boolean
  onBinding: (code: string) => void
  onCancel: () => void
}) => {
  // a modifier is bound by itself only when it is released with no other key pressed
  let loneModifier: string | undefined

  const onKeyDown = (e: KeyboardEvent) => {
    swallow(e)
    // a repeat is a key held since before the capture started
    if (e.repeat || !e.code) return
    if (e.code === 'Escape') {
      swallowRepeats(e.code)
      onCancel()
      return
    }
    if (!keyboard) return
    if (modifierOf(e.code)) {
      loneModifier = e.code
      return
    }
    const modifier = Object.keys(modifiers).find(name => e[modifiers[name]])
    swallowRepeats(e.code)
    onBinding(modifier ? `${modifier}+${e.code}` : e.code)
  }
  const onKeyUp = (e: KeyboardEvent) => {
    // not swallowed: the controls still have to see the release of a key pressed before the capture
    if (loneModifier && e.code === loneModifier) onBinding(e.code)
  }
  // taps also send mouse events
  let isTouch = false
  const onPointerDown = (e: PointerEvent) => {
    isTouch = e.pointerType === 'touch'
  }
  let pressedButton: number | undefined
  const onMouseDown = (e: MouseEvent) => {
    const isSideButton = e.button > 2
    if (!isSideButton && (!keyboard || isTouch || (e.target as Element).closest?.('button'))) return
    swallow(e)
    pressedButton = e.button
  }
  const onMouseUp = (e: MouseEvent) => {
    // a release alone belongs to a press from before the capture
    if (e.button !== pressedButton) return
    pressedButton = undefined
    swallow(e) // also keeps the browser from going back
    if (!keyboard) return
    swallowClick()
    onBinding(`Mouse${e.button}`)
  }

  window.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('keyup', onKeyUp, true)
  window.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('mousedown', onMouseDown, true)
  window.addEventListener('mouseup', onMouseUp, true)
  return () => {
    window.removeEventListener('keydown', onKeyDown, true)
    window.removeEventListener('keyup', onKeyUp, true)
    window.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('mousedown', onMouseDown, true)
    window.removeEventListener('mouseup', onMouseUp, true)
  }
}
