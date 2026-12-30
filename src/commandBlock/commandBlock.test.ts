import { expect, test } from 'vitest'
import { applyCompletion, commandBlockUpdate, completionAt, readCommandBlock } from './commandBlock'

const block = (name: string, conditional: unknown = false) => ({ name, getProperties: () => ({ facing: 'up', conditional }) })

test('reads the block and what the server sends for it', () => {
  expect(readCommandBlock(block('chest'), {})).toBeUndefined()
  expect(readCommandBlock(null, {})).toBeUndefined()
  // a new one
  expect(readCommandBlock(block('command_block'), {})).toEqual({ command: '', mode: 'impulse', auto: false, conditional: false, output: '', success: false, trackOutput: true })
  expect(readCommandBlock(block('repeating_command_block', 'true'), { Command: 'say hi', auto: 1, SuccessCount: 1, TrackOutput: 0, LastOutput: '{"extra":[" there"],"text":"hi"}' }))
    .toEqual({ command: 'say hi', mode: 'repeat', auto: true, conditional: true, output: 'hi there', success: true, trackOutput: false })
})

test('output of all versions: text component as JSON, a string in JSON, plain text, data', () => {
  const output = (LastOutput: any) => readCommandBlock(block('command_block'), { LastOutput })!.output
  expect([output('{"text":"done"}'), output('"done"'), output('done'), output('12'), output({ text: 'done' }), output(undefined)]).toEqual(['done', 'done', 'done', '12', 'done', ''])
})

test('the packet: modes and flags of vanilla', () => {
  const state = { command: 'say hi', mode: 'impulse', auto: false, conditional: false, output: '', success: false, trackOutput: true } as const
  expect(commandBlockUpdate(state)).toEqual({ command: 'say hi', mode: 2, flags: 1 })
  expect(commandBlockUpdate({ ...state, mode: 'chain', auto: true })).toMatchObject({ mode: 0, flags: 5 })
  expect(commandBlockUpdate({ ...state, mode: 'repeat', conditional: true, trackOutput: false })).toMatchObject({ mode: 1, flags: 2 })
})

test('completions with and without a slash, also in the middle', () => {
  expect(completionAt('', 0)).toEqual({ request: '/', word: '', start: 0 })
  expect(completionAt('set', 3)).toEqual({ request: '/', word: 'set', start: 0 })
  expect(completionAt('/set', 4)).toEqual({ request: '/', word: 'set', start: 1 })
  expect(completionAt('setblock ~ ~1 ~ sto', 19)).toEqual({ request: '/setblock ~ ~1 ~ ', word: 'sto', start: 16 })
  expect(completionAt('/time set d', 11)).toEqual({ request: '/time set ', word: 'd', start: 10 })
  expect(applyCompletion('set ~ ~1 ~', 3, 'setblock')).toEqual({ command: 'setblock ~ ~1 ~', cursor: 8 })
  expect(applyCompletion('/se', 3, 'setblock')).toEqual({ command: '/setblock', cursor: 9 })
  expect(applyCompletion('setblock ~ ~1 ~ sto', 19, 'stone')).toEqual({ command: 'setblock ~ ~1 ~ stone', cursor: 21 })
})
