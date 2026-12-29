import { expect, test } from 'vitest'
import { addMouseButtons } from './keybindingsMigration'

test('changed keys of attack, use and pick block keep the click', () => {
  expect(addMouseButtons({
    general: { attackDestroy: { keys: ['KeyR'], gamepad: ['Y'] }, selectItem: { keys: ['', 'KeyG'] }, interactPlace: { gamepad: ['X'] }, zoom: { keys: ['KeyZ'] } },
    ui: { toggleMap: { keys: ['KeyN'] } },
  })).toEqual({
    general: { attackDestroy: { keys: ['KeyR', 'Mouse0'], gamepad: ['Y'] }, selectItem: { keys: ['KeyG', 'Mouse1'] }, interactPlace: { gamepad: ['X'] }, zoom: { keys: ['KeyZ'] } },
    ui: { toggleMap: { keys: ['KeyN'] } },
  })
  expect(addMouseButtons({})).toEqual({})
})
