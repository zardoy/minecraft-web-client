import { describe, expect, it, vi } from 'vitest'
import { keepScreenOn } from './keepScreenOn'

const settle = async () => new Promise(resolve => { setTimeout(resolve, 0) })

const createLock = () => {
  const lock = new EventTarget() as WakeLockSentinel
  lock.release = vi.fn(async () => { lock.dispatchEvent(new Event('release')) })
  return lock
}

const setup = (request: () => Promise<WakeLockSentinel>) => {
  const state = { wanted: true }
  const gestures = new EventTarget()
  const abort = new AbortController()
  const spies = { request: vi.fn(request), onChange: vi.fn(), onRefused: vi.fn() }
  const { update } = keepScreenOn({ isWanted: () => state.wanted, gestures, signal: abort.signal, ...spies })
  const tap = async () => {
    gestures.dispatchEvent(new Event('touchend'))
    gestures.dispatchEvent(new Event('click'))
    await settle()
  }
  return { state, abort, update, tap, ...spies }
}

const refuse = async () => { throw new DOMException('Permission was denied', 'NotAllowedError') }

describe('keepScreenOn', () => {
  it('asks again at the first tap when Safari refuses before it, without telling the player', async () => {
    const lock = createLock()
    let hasTapped = false
    const t = setup(async () => (hasTapped ? lock : refuse()))
    t.update()
    await settle()
    expect(t.onChange).not.toHaveBeenCalled()
    hasTapped = true
    await t.tap()
    expect(t.onChange).toHaveBeenLastCalledWith(lock)
    expect(t.onRefused).not.toHaveBeenCalled()
    await t.tap()
    expect(t.request).toHaveBeenCalledTimes(2)
  })

  it('reports a refusal after a tap once and stops asking', async () => {
    const t = setup(refuse)
    t.update()
    await settle()
    await t.tap()
    await t.tap()
    expect(t.onRefused).toHaveBeenCalledTimes(1)
    expect(t.request).toHaveBeenCalledTimes(2)
  })

  it('does not ask while the setting is off', async () => {
    const t = setup(async () => createLock())
    t.state.wanted = false
    t.update()
    await t.tap()
    expect(t.request).not.toHaveBeenCalled()
  })

  it('releases when the setting is turned off and when the player leaves', async () => {
    const locks = [createLock(), createLock()]
    let i = 0
    const t = setup(async () => locks[i++])
    t.update()
    await settle()
    t.state.wanted = false
    t.update()
    expect(locks[0].release).toHaveBeenCalled()
    expect(t.onChange).toHaveBeenLastCalledWith(undefined)
    t.state.wanted = true
    t.update()
    await settle()
    t.abort.abort()
    expect(locks[1].release).toHaveBeenCalled()
  })

  it('releases a lock that arrives after the player has left', async () => {
    const lock = createLock()
    const t = setup(async () => lock)
    t.update()
    t.abort.abort()
    await settle()
    expect(lock.release).toHaveBeenCalled()
    expect(t.onChange).not.toHaveBeenCalled()
  })
})
