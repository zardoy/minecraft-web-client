import { afterEach, beforeEach, expect, test, vi } from 'vitest'

vi.mock('./optionsStorage', () => ({ options: { excludeCommunicationDebugEvents: [] } }))

beforeEach(() => { vi.stubGlobal('window', globalThis) })
afterEach(() => { vi.unstubAllGlobals() })

test('packets of the local server arrive in the order they were sent, also when a later timer runs first', async () => {
  const { default: CustomChannelClient } = await import('./customClient')
  const server = new CustomChannelClient(true, '1.21.4')
  const client = new CustomChannelClient(false, '1.21.4')
  const got: number[] = []
  client.on('set_slot', ({ slot }) => got.push(slot))

  const timers: Array<() => void> = []
  vi.stubGlobal('setTimeout', (run: () => void) => timers.push(run))
  for (const slot of [1, 2, 3]) server.write('set_slot', { slot })
  // browsers delay timers that were started by other timers, so the newest can be the first
  for (const run of timers.reverse()) run()

  expect(got).toEqual([1, 2, 3])
})
