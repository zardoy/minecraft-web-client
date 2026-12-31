import { expect, it } from 'vitest'
import { isOffscreenRenderer, offscreenRendererLimits } from './offscreenRenderer'

const MAC = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }
const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 }
const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 16)', platform: 'Linux armv81', maxTouchPoints: 5 }

it('knows the renderers that run in a worker', () => {
  expect(['webgpu-off-thread', 'threejs-off-thread'].every(isOffscreenRenderer)).toBe(true)
  expect(['auto', 'webgpu', 'threejs', null, undefined].some(isOffscreenRenderer)).toBe(false)
})

it('tells the limits of the device first', () => {
  const common = offscreenRendererLimits('webgpu-off-thread', MAC)
  expect(offscreenRendererLimits('webgpu-off-thread', IPHONE)).toEqual([expect.stringContaining('iPhone'), ...common])
  expect(offscreenRendererLimits('threejs-off-thread', ANDROID)).toEqual([expect.stringContaining('Android'), ...common])
  expect(offscreenRendererLimits('webgpu-off-thread', ANDROID)).toEqual(common)
})
