import { expect, test } from 'vitest'
import { areLineNumbers } from './scoreboardItems'

const rows = (names: string[], values: number[]) => names.map((name, i) => ({ name, value: values[i] }))

test('numbers that only order the lines', () => {
  expect(areLineNumbers(rows(['Welcome', ' ', 'Ping: 20ms', 'play.mcraft.fun'], [4, 3, 2, 1]))).toBe(true)
  expect(areLineNumbers(rows(['Welcome', ' ', 'Ping: 20ms'], [2, 1, 0]))).toBe(true)
})

test('real scores stay', () => {
  expect(areLineNumbers(rows(['Steve', 'Alex', 'Zoe_1'], [3, 2, 1]))).toBe(false)
  expect(areLineNumbers(rows(['Red team', 'Blue team', 'Green team'], [12, 7, 1]))).toBe(false)
  expect(areLineNumbers(rows(['Red team', 'Blue team', 'Green team'], [2, 1, 1]))).toBe(false)
  expect(areLineNumbers(rows(['Red team', 'Blue team', 'Green team'], [9, 8, 7]))).toBe(false)
  expect(areLineNumbers(rows(['Red team', 'Blue team'], [2, 1]))).toBe(false)
  expect(areLineNumbers([])).toBe(false)
})
