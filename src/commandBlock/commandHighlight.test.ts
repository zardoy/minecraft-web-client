import { expect, test } from 'vitest'
import { highlightCommand, type CommandNames } from './commandHighlight'

const names: CommandNames = {
  commands: new Set(['setblock', 'say', 'tell', 'execute', 'give', 'fill', 'title', 'tp', 'effect', 'summon', 'data', 'scoreboard']),
  ids: new Set(['stone', 'zombie', 'diamond_sword', 'chest'])
}
/** `type:text` of every part */
const parts = (command: string, known = names) => highlightCommand(command, known).map(({ type, text }) => `${type}:${text.trim()}`)

test('command, place, block with its state and data, option', () => {
  expect(parts('/setblock ~ ~2 ~-1.5 stone[facing=up,lit=true]{Command:"say \\"hi\\"",auto:1b} replace')).toEqual([
    'punctuation:/', 'command:setblock', 'coordinate:~ ~2 ~-1.5', 'id:stone',
    'punctuation:[', 'key:facing', 'punctuation:=', 'word:up', 'punctuation:,', 'key:lit', 'punctuation:=', 'number:true', 'punctuation:]{',
    'key:Command', 'punctuation::', String.raw`string:"say \"hi\""`, 'punctuation:,', 'key:auto', 'punctuation::', 'number:1b', 'punctuation:}', 'word:replace'
  ])
})
test('three numbers are a place, others are numbers', () => {
  expect(parts('fill 1 2 3 -4 5 6.5 minecraft:stone')).toEqual(['command:fill', 'coordinate:1 2 3 -4 5 6.5', 'id:minecraft:stone'])
  expect(parts('give @p stone 64')).toEqual(['command:give', 'selector:@p', 'id:stone', 'number:64'])
  expect(parts('tp @s 1 ~ 3 90 0')).toEqual(['command:tp', 'selector:@s', 'coordinate:1 ~ 3', 'number:90 0'])
  expect(parts('title @a times 10 70 20')).toEqual(['command:title', 'selector:@a', 'word:times', 'number:10 70 20'])
})
test('selectors with filters', () => {
  expect(parts('tp @e[type=minecraft:zombie, distance=..5,tag=!old,scores={a=1..}] Steve')).toEqual([
    'command:tp', 'selector:@e', 'punctuation:[', 'key:type', 'punctuation:=', 'id:minecraft:zombie', 'punctuation:,', 'key:distance', 'punctuation:=', 'number:..5',
    'punctuation:,', 'key:tag', 'punctuation:=!', 'word:old', 'punctuation:,', 'key:scores', 'punctuation:={', 'key:a', 'punctuation:=', 'number:1..', 'punctuation:}]', 'word:Steve'
  ])
})
test('the command after run is a command too', () => {
  expect(parts('execute as @a at @s if block ~ ~-1 ~ #logs run say you are @s!')).toEqual([
    'command:execute', 'word:as', 'selector:@a', 'word:at', 'selector:@s', 'word:if block', 'coordinate:~ ~-1 ~', 'id:#logs', 'word:run', 'command:say', 'text:you are', 'selector:@s', 'text:!'
  ])
  expect(parts('say run 1 2 3 stone')).toEqual(['command:say', 'text:run 1 2 3 stone'])
  expect(parts('tell Steve run home')).toEqual(['command:tell', 'word:Steve', 'text:run home'])
})
test('JSON, paths and operations', () => {
  expect(parts('tellraw @a ["",{"text":"hi","bold":true}]', {})).toEqual([
    'command:tellraw', 'selector:@a', 'punctuation:[', 'string:""', 'punctuation:,{', 'key:"text"', 'punctuation::', 'string:"hi"', 'punctuation:,', 'key:"bold"', 'punctuation::', 'number:true', 'punctuation:}]'
  ])
  expect(parts('data get block ~ ~ ~ Items[0].id')).toEqual(['command:data', 'word:get block', 'coordinate:~ ~ ~', 'word:Items', 'punctuation:[', 'number:0', 'punctuation:]', 'word:.id'])
  expect(parts('scoreboard players operation a b += c d')).toEqual(['command:scoreboard', 'word:players operation a b', 'punctuation:+=', 'word:c d'])
})
test('mistakes: an unknown command, brackets and quotes without a partner', () => {
  expect(parts('stblock 1')).toEqual(['error:stblock', 'number:1'])
  expect(parts('execute run nothing here')).toEqual(['command:execute', 'word:run', 'error:nothing', 'word:here'])
  // still typing it
  expect(parts('setb')).toEqual(['command:setb'])
  expect(parts('setb ')).toEqual(['error:setb'])
  // no list of the server
  expect(parts('stblock 1', {})).toEqual(['command:stblock', 'number:1'])
  expect(parts('setblock ~ ~ ~ chest{Items:[{id:"stone"}')).toContain('error:{')
  expect(parts('give @p stone[a=1}')).toEqual(['command:give', 'selector:@p', 'id:stone', 'error:[', 'key:a', 'punctuation:=', 'number:1', 'error:}'])
  expect(parts('tellraw @a "hi', {})).toEqual(['command:tellraw', 'selector:@a', 'error:"', 'string:hi'])
})
test('no text is lost or changed, whatever is typed', () => {
  const pieces = ['/', ' ', '  ', 'say', 'execute', 'run', '@', '@e', '[', ']', '{', '}', '(', ')', '"', '\'', '\\', ':', '=', ',', ';', '!', '~', '^', '1', '..', '#', 'stone', '\t', 'ü', '😀', '$(x)']
  let seed = 1
  const random = (max: number) => { seed = seed * 48_271 % 2_147_483_647; return seed % max }
  for (let i = 0; i < 5000; i++) {
    const command = Array.from({ length: random(14) }, () => pieces[random(pieces.length)]).join('')
    expect(highlightCommand(command, names).map(({ text }) => text).join('')).toBe(command)
  }
})
test('the longest command takes no time', () => {
  const item = '{id:"minecraft:stone",Count:1b,tag:{display:{Name:\'"x"\'}}},'
  const command = `setblock ~ ~ ~ chest{Items:[${item.repeat(Math.floor(32_000 / item.length))}]}`
  highlightCommand(command, names)
  const start = performance.now()
  highlightCommand(command, names)
  expect(performance.now() - start).toBeLessThan(50)
})
