import { afterEach, expect, test, vi } from 'vitest'
import { checkWebAssembly, preloadMesherWorkerScripts } from './mesherWorkerPreload'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('a browser with WebAssembly passes', () => {
  expect(checkWebAssembly).not.toThrow()
})

test('without WebAssembly the player is told, before anything is loaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('WebAssembly', undefined)
  await expect(preloadMesherWorkerScripts()).rejects.toThrow('does not allow WebAssembly')
  expect(fetch).not.toHaveBeenCalled()
})
