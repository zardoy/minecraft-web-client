import { describe, expect, it } from 'vitest'
import { defaultRenderDistance } from './renderDistanceDefault'

const WINDOWS = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/157.0.0.0 Safari/537.36', platform: 'Win32', maxTouchPoints: 10, deviceMemory: 16 }
const MAC_SAFARI = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.2 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 0 }
const IPAD = { ...MAC_SAFARI, maxTouchPoints: 5 }
const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', platform: 'iPhone', maxTouchPoints: 5 }
const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/157.0.0.0 Mobile Safari/537.36', platform: 'Linux armv81', maxTouchPoints: 5, deviceMemory: 8 }
const ANDROID_TABLET = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/157.0.0.0 Safari/537.36', platform: 'Linux armv81', maxTouchPoints: 5, deviceMemory: 8 }

const withWebgpu = { isWeakGpu: false, isWebgpu: true }

describe('defaultRenderDistance', () => {
  it('is 6 on computers with WebGPU, also those with a touch screen', () => {
    expect(defaultRenderDistance(WINDOWS, withWebgpu)).toBe(6)
    expect(defaultRenderDistance(MAC_SAFARI, withWebgpu)).toBe(6)
  })

  it('stays at 3 on WebGL, with little memory, on phones and on tablets', () => {
    expect(defaultRenderDistance(WINDOWS, { isWeakGpu: false, isWebgpu: false })).toBe(3)
    expect(defaultRenderDistance({ ...WINDOWS, deviceMemory: 4 }, withWebgpu)).toBe(3)
    for (const device of [IPAD, IPHONE, ANDROID, ANDROID_TABLET]) expect(defaultRenderDistance(device, withWebgpu)).toBe(3)
  })

  it('is 2 on low-end phones', () => {
    expect(defaultRenderDistance(ANDROID, { isWeakGpu: true, isWebgpu: true })).toBe(2)
  })
})
