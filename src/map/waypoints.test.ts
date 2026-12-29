import { expect, test } from 'vitest'
import { readStored } from './storedWaypoints'

const storage = (content: Record<string, string>) => ({ getItem: (key: string) => content[key] ?? null })
const waypoints = (name: string) => JSON.stringify([{ name, x: 1, y: 2, z: 3 }])

test('waypoints of a server are found, also under the names of the version before', () => {
  expect(readStored(storage({}), 'mc.example.com', 'me')).toEqual([])
  expect(readStored(storage({ 'warps: me mc.example.com': waypoints('old') }), 'mc.example.com', 'me')[0].name).toBe('old')
  expect(readStored(storage({ 'warps: me mc.example.com': waypoints('old'), 'waypoints: mc.example.com': '[]' }), 'mc.example.com', 'me')).toEqual([])
  expect(readStored(storage({ 'waypoints: mc.example.com': 'broken' }), 'mc.example.com', 'me')).toEqual([])
})
