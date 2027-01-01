import { afterEach, expect, test, vi } from 'vitest'
import { isWindowFocused, watchWindowFocus } from './windowFocus'

class FakePage extends EventTarget {
  visibilityState = 'visible'
  focus = true
  hasFocus = () => this.focus
}

class FakeWindow extends EventTarget {
  matchMedia = () => ({ matches: false })
}

const setup = (touch: boolean) => {
  const page = new FakePage()
  const win = new FakeWindow()
  win.matchMedia = () => ({ matches: touch })
  vi.stubGlobal('window', win)
  vi.stubGlobal('document', page)
  vi.stubGlobal('navigator', { userAgent: '' })
  const calls: string[] = []
  watchWindowFocus(() => calls.push('focus'), () => calls.push('blur'))
  const show = (visible: boolean) => {
    page.visibilityState = visible ? 'visible' : 'hidden'
    page.dispatchEvent(new Event('visibilitychange'))
  }
  const send = (name: string) => win.dispatchEvent(new Event(name))
  return { page, calls, show, send }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('iPhone: back in the tab without a focus event', () => {
  const { page, calls, show, send } = setup(true)
  page.focus = false
  send('blur')
  show(false)
  show(true)
  expect(calls).toEqual(['blur', 'focus'])
  expect(isWindowFocused()).toBe(true)
})

test('iPhone: blur that comes when the tab is shown again', () => {
  const { page, calls, show, send } = setup(true)
  page.focus = false
  show(false)
  show(true)
  send('blur')
  expect(calls).toEqual(['blur', 'focus'])
})

test('computer: another window in front of the visible page stays in the background', () => {
  const { page, calls, show, send } = setup(false)
  page.focus = false
  send('blur')
  show(true)
  expect(calls).toEqual(['blur'])
  expect(isWindowFocused()).toBe(false)
  send('focus')
  expect(calls).toEqual(['blur', 'focus'])
})

test('a click or a key ends the background state', () => {
  for (const name of ['pointerdown', 'keydown']) {
    const { page, calls, send } = setup(false)
    page.focus = false
    send('blur')
    send(name)
    expect(calls).toEqual(['blur', 'focus'])
  }
})
