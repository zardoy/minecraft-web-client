import { expect, it } from 'vitest'
import { isWebgpuUnstable } from './webgpuLosses'

const HOUR = 60 * 60 * 1000

it('needs two losses within a day', () => {
  expect(isWebgpuUnstable([], 0)).toBe(false)
  expect(isWebgpuUnstable([100 * HOUR], 101 * HOUR)).toBe(false)
  expect(isWebgpuUnstable([100 * HOUR, 130 * HOUR], 131 * HOUR)).toBe(false)
  expect(isWebgpuUnstable([100 * HOUR, 101 * HOUR], 102 * HOUR)).toBe(true)
})

it('tries again after a week', () => {
  expect(isWebgpuUnstable([0, HOUR], 6 * 24 * HOUR)).toBe(true)
  expect(isWebgpuUnstable([0, HOUR], 8 * 24 * HOUR)).toBe(false)
})
