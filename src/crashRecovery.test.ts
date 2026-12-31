import { describe, expect, it } from 'vitest'
import { draftToKeep, renderDistanceAfterCrash, stableRenderDistance } from './crashRecovery'

const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Mobile/15E148 Safari/604.1' }
const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 }
const MAC = { ...IPAD, maxTouchPoints: 0 }

describe('stableRenderDistance', () => {
  it('knows a limit on iPhone and iPad only', () => {
    expect(stableRenderDistance(IPHONE, 'threejs')).toBe(4)
    expect(stableRenderDistance(IPAD, 'threejs')).toBe(4)
    expect(stableRenderDistance(MAC, 'threejs')).toBeUndefined()
  })

  it('is higher with WebGPU, and careful while the renderer is not known', () => {
    expect(stableRenderDistance(IPHONE, 'webgpu')).toBe(6)
    expect(stableRenderDistance(IPHONE, 'webgpu-off-thread')).toBe(6)
    expect(stableRenderDistance(IPHONE, undefined)).toBe(4)
  })
})

describe('renderDistanceAfterCrash', () => {
  it('goes back to the stable distance, or a step below it', () => {
    expect(renderDistanceAfterCrash(12, 6)).toBe(6)
    expect(renderDistanceAfterCrash(6, 6)).toBe(5)
    expect(renderDistanceAfterCrash(3, 4)).toBe(2)
  })

  it('never goes below 2, and never raises a lower one', () => {
    expect(renderDistanceAfterCrash(2, 4)).toBe(2)
    expect(renderDistanceAfterCrash(1, 4)).toBe(1)
  })
})

describe('draftToKeep', () => {
  it('keeps messages and commands', () => {
    expect(draftToKeep('hello, anyone here')).toBe('hello, anyone here')
    expect(draftToKeep('/tp 0 80 0')).toBe('/tp 0 80 0')
    expect(draftToKeep('/list')).toBe('/list')
  })

  it('never keeps a password, nor an empty text', () => {
    expect(draftToKeep('/login hunter2')).toBeUndefined()
    expect(draftToKeep(' /Register a a')).toBeUndefined()
    expect(draftToKeep('/l hunter2')).toBeUndefined()
    expect(draftToKeep('  ')).toBeUndefined()
  })
})
