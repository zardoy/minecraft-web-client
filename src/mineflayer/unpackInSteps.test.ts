import { randomBytes } from 'crypto'
import { createCompressor, createDecompressor } from 'minecraft-protocol/src/transforms/compression'
import { expect, test, vi } from 'vitest'
import { unpackInSteps } from './unpackInSteps'

/** Everything that is done in one go, before anything else gets its turn. */
const endOfTask = async () => {
  for (let i = 0; i < 100; i++) await new Promise<void>(resolve => { process.nextTick(resolve) })
}

const unpackedInOneGo = async (sizes: number[], inSteps: boolean) => {
  const packets = sizes.map(size => randomBytes(size).toString('hex'))
  const compressor = createCompressor(100)
  const decompressor = createDecompressor(100, false)
  if (inSteps) unpackInSteps(decompressor)
  compressor.pipe(decompressor)
  const got: string[] = []
  decompressor.on('data', (packet: Buffer) => got.push(packet.toString('hex')))
  for (const packet of packets) compressor.write(Buffer.from(packet, 'hex'))
  await endOfTask()
  const inOneGo = got.length
  await vi.waitFor(() => { expect(got.length).toBe(packets.length) })
  expect(got).toEqual(packets)
  return inOneGo
}

test('gives the browser a break after every big packet and keeps their order', async () => {
  expect(await unpackedInOneGo([5000, 30, 4000, 200, 3000], false)).toBe(5)
  expect(await unpackedInOneGo([5000, 30, 4000, 200, 3000], true)).toBe(1)
  expect(await unpackedInOneGo([30, 200, 5000, 40, 4000], true)).toBe(3)
})
