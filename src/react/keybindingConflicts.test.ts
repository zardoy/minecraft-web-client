import { expect, test } from 'vitest'
import { getBindsMap, getConflicts } from './keybindingConflicts'

const commands = {
  general: { inventory: { keys: ['KeyE'], gamepad: ['X'] }, swapHands: { keys: ['KeyF'], gamepad: [] }, zoom: { keys: ['KeyC'], gamepad: [] } },
  ui: { rightClick: { keys: [], gamepad: ['X'] } },
}
const conflicts = (config: any, type: 'keyboard' | 'gamepad', key: string, group: string, action: string) => (
  getConflicts(getBindsMap(commands, config), type, key, group, action).map(bind => bind.action)
)

test('every action on a shared key gets the warning, also the one with its default key', () => {
  const config = { general: { zoom: { keys: ['KeyF'] } } }
  expect(conflicts(config, 'keyboard', 'KeyF', 'general', 'zoom')).toEqual(['swapHands'])
  expect(conflicts(config, 'keyboard', 'KeyF', 'general', 'swapHands')).toEqual(['zoom'])
  expect(conflicts(config, 'keyboard', 'KeyC', 'general', 'inventory')).toEqual([])
})

test('the alt key and custom commands count, the same action twice does not', () => {
  const config = { general: { zoom: { keys: ['KeyC', 'KeyE'] }, swapHands: { keys: ['KeyF', 'KeyF'] } }, custom: { 1: { keys: ['', 'KeyE'] } } }
  expect(conflicts(config, 'keyboard', 'KeyE', 'general', 'inventory')).toEqual(['zoom', '1'])
  expect(conflicts(config, 'keyboard', 'KeyF', 'general', 'swapHands')).toEqual([])
  expect(conflicts(config, 'keyboard', '', 'custom', '1')).toEqual([])
})

test('gamepad buttons shared by default are fine until one is changed', () => {
  expect(conflicts({}, 'gamepad', 'X', 'general', 'inventory')).toEqual([])
  expect(conflicts({ general: { zoom: { gamepad: ['X'] } } }, 'gamepad', 'X', 'ui', 'rightClick')).toEqual(['inventory', 'zoom'])
})
