import { expect, test } from 'vitest'
import { readItemComponents } from './itemComponents'

const names = { 8: { name: 'efficiency' } }

test('enchantments of tools and books are read by name', () => {
  const data = { enchantments: [{ id: 8, level: 3 }], showTooltip: true }
  expect(readItemComponents([{ type: 'enchantments', data }], names).enchantments).toEqual([{ name: 'efficiency', level: 3 }])
  expect(readItemComponents([{ type: 'stored_enchantments', data }], names).enchantments).toEqual([{ name: 'efficiency', level: 3 }])
  expect(readItemComponents([{ type: 'enchantments', data: { enchantments: [{ id: 99, level: 1 }] } }], names).enchantments).toEqual([{ name: 'enchantment 99', level: 1 }])
})

test('max_damage wins over the default, other items have neither', () => {
  expect(readItemComponents([{ type: 'max_damage', data: 10 }, { type: 'damage', data: 5 }], names)).toEqual({ enchantments: [], maxDurability: 10 })
  expect(readItemComponents([], names)).toEqual({ enchantments: [], maxDurability: undefined })
})
