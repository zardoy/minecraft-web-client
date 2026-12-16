import { expect, test } from 'vitest'
import { mergePixels } from './mapPixels'

test('survey updates replace only the requested rectangle', () => {
  const tile = new Uint8Array(128 * 128)
  const full = { columns: 128, rows: 128, data: new Uint8Array(tile.length).fill(4) }
  expect(mergePixels(tile, full)).toBe(true)
  expect(mergePixels(tile, full)).toBe(false)
  const patch = { x: 126, y: 126, columns: 2, rows: 2, data: Uint8Array.of(1, 2, 3, 4) }
  expect(mergePixels(tile, patch)).toBe(true)
  expect(tile.slice(-3)).toEqual(Uint8Array.of(4, 3, 4))
  expect(tile[126 * 128 + 126]).toBe(1)
  expect(mergePixels(tile, { ...patch, x: 127 })).toBe(false)
})
