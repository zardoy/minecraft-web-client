import { EventEmitter } from 'events'
import { afterEach, expect, test, vi } from 'vitest'
import MinecraftData from 'minecraft-data'
import PrismarineChunk from 'prismarine-chunk'
import { Vec3 } from 'vec3'
import { findOtherCommandBlocks } from './commandBlockList'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('the other command blocks with their commands, also when the server does not answer for all', async () => {
  vi.useFakeTimers()
  const here = new Vec3(1, 2, 3); const near = new Vec3(1, 2, 5); const far = new Vec3(-4, -50, 3)
  const data = MinecraftData('1.21.4'); const Chunk = PrismarineChunk('1.21.4') as any
  const columns = [new Chunk({ minY: -64, worldHeight: 384 }), new Chunk({ minY: -64, worldHeight: 384 })]
  const put = (column: any, position: Vec3, name: string) => column.setBlockStateId(new Vec3(position.x & 15, position.y, position.z & 15), data.blocksByName[name].defaultState)
  put(columns[0], here, 'command_block')
  put(columns[0], new Vec3(5, 5, 5), 'stone')
  put(columns[0], near, 'repeating_command_block')
  put(columns[1], far, 'chain_command_block')
  const asked: Array<{ transactionId: number, location: Vec3 }> = []
  const client = new EventEmitter() as EventEmitter & { write: (name: string, params: any) => void }
  client.write = (name, params) => asked.push(params)
  const world = { getColumns: () => [{ chunkX: '-1', chunkZ: '0', column: columns[1] }, { chunkX: '0', chunkZ: '0', column: columns[0] }] }
  vi.stubGlobal('loadedData', data)
  vi.stubGlobal('bot', { _client: client, world, blockAt: () => ({ name: 'command_block', getProperties: () => ({}) }) })
  const found = findOtherCommandBlocks(here)
  expect(asked.map(({ location }) => location)).toEqual([near, far])
  // of somebody else
  client.emit('nbt_query_response', { transactionId: -5, nbt: undefined })
  const value = { Command: { type: 'string', value: '/say test' }, LastOutput: { type: 'string', value: '"test"' } }
  client.emit('nbt_query_response', { transactionId: asked[1].transactionId, nbt: { type: 'compound', name: '', value } })
  await vi.advanceTimersByTimeAsync(5000)
  expect(await found).toEqual([
    { position: near, relative: new Vec3(0, 0, 2), command: undefined, hasOutput: false },
    { position: far, relative: new Vec3(-5, -52, 0), command: '/say test', hasOutput: true }
  ])
  expect(client.listenerCount('nbt_query_response')).toBe(0)
})
