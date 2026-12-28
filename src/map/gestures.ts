import { mapEventCoordinates } from '../react/utils'

/** All positions are in CSS pixels from the top left corner of the element, which covers the whole screen. */
export type Gestures = {
  pan: (dx: number, dy: number) => void
  /** what is at x, y stays there */
  zoom: (factor: number, x: number, y: number) => void
  /** a click or a short touch */
  tap: (x: number, y: number) => void
  /** a right click or a long touch */
  press: (x: number, y: number) => void
  /** the mouse, undefined when it leaves */
  hover: (position?: { x: number, y: number }) => void
  /** all fingers and buttons are up again, or the wheel stands still */
  end: () => void
}

const LONG_TOUCH = 500
/** a finger never stays exactly where it is */
const MOVED = 6
const WHEEL_END = 150

/** Mouse, touch, pen and trackpad: one finger or button moves, two fingers move and zoom. Returns how to stop. */
export const listenGestures = (element: HTMLElement, on: Gestures) => {
  const pointers = new Map<number, { x: number, y: number }>()
  let start: { x: number, y: number } | undefined
  let longTouch: ReturnType<typeof setTimeout> | undefined
  let wheelEnd: ReturnType<typeof setTimeout> | undefined

  const at = (e: MouseEvent) => {
    const { clientX, clientY } = mapEventCoordinates(e)
    return { x: clientX, y: clientY }
  }
  const middle = () => {
    const all = [...pointers.values()]
    const x = all.reduce((sum, p) => sum + p.x, 0) / all.length
    const y = all.reduce((sum, p) => sum + p.y, 0) / all.length
    return { x, y, size: all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0 }
  }
  const noTap = () => {
    clearTimeout(longTouch)
    start = undefined
  }

  const down = (e: PointerEvent) => {
    if (e.button > 1) return
    element.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, at(e))
    noTap()
    if (pointers.size > 1) return
    const position = at(e)
    start = position
    if (e.pointerType === 'mouse') return
    longTouch = setTimeout(() => {
      noTap()
      pointers.clear()
      on.press(position.x, position.y)
    }, LONG_TOUCH)
  }
  const move = (e: PointerEvent) => {
    const now = at(e)
    if (e.pointerType === 'mouse') on.hover(now)
    if (!pointers.has(e.pointerId)) return
    if (start) {
      if (Math.hypot(now.x - start.x, now.y - start.y) < MOVED) return
      noTap()
    }
    const before = middle()
    pointers.set(e.pointerId, now)
    const after = middle()
    on.pan(after.x - before.x, after.y - before.y)
    if (before.size > 0 && after.size > 0) on.zoom(after.size / before.size, after.x, after.y)
  }
  const up = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return
    const tapped = e.type === 'pointerup' && start
    noTap()
    if (tapped) on.tap(tapped.x, tapped.y)
    if (pointers.size === 0) on.end()
  }
  const wheel = (e: WheelEvent) => {
    e.preventDefault()
    const { x, y } = at(e)
    const pixels = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1)
    // a pinch on a trackpad is a wheel with ctrl, in small steps
    on.zoom(Math.exp(-Math.max(-150, Math.min(150, pixels)) * (e.ctrlKey ? 0.01 : 0.002)), x, y)
    clearTimeout(wheelEnd)
    wheelEnd = setTimeout(on.end, WHEEL_END)
  }
  const menu = (e: MouseEvent) => {
    e.preventDefault()
    // a long touch opens the menu on Android too
    if ((e as PointerEvent).pointerType && (e as PointerEvent).pointerType !== 'mouse') return
    const { x, y } = at(e)
    on.press(x, y)
  }
  const leave = () => { on.hover() }
  // the click that follows a touch would go to the dialog that the touch has opened
  const noClick = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }

  element.style.touchAction = 'none'
  element.addEventListener('pointerdown', down)
  element.addEventListener('pointermove', move)
  element.addEventListener('pointerup', up)
  element.addEventListener('pointercancel', up)
  element.addEventListener('pointerleave', leave)
  element.addEventListener('wheel', wheel, { passive: false })
  element.addEventListener('contextmenu', menu)
  element.addEventListener('touchend', noClick)
  return () => {
    noTap()
    clearTimeout(wheelEnd)
    element.removeEventListener('pointerdown', down)
    element.removeEventListener('pointermove', move)
    element.removeEventListener('pointerup', up)
    element.removeEventListener('pointercancel', up)
    element.removeEventListener('pointerleave', leave)
    element.removeEventListener('wheel', wheel)
    element.removeEventListener('contextmenu', menu)
    element.removeEventListener('touchend', noClick)
  }
}
