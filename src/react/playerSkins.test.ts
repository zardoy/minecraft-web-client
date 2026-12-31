import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const api = vi.hoisted(() => ({ loadSkinFromUsername: vi.fn(), loadSkinImage: vi.fn(), stevePngUrl: 'steve.png' }))
vi.mock('minecraft-renderer/src/lib/utils/skins', () => api)

let skins: typeof import('./playerSkins')
beforeEach(async () => {
  vi.resetModules()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  api.loadSkinFromUsername.mockReset()
  api.loadSkinImage.mockReset().mockImplementation(async (url: string) => {
    if (url.startsWith('broken')) throw new Error('404')
    return { canvas: url }
  })
  skins = await import('./playerSkins')
})
afterEach(() => {
  vi.restoreAllMocks()
})

test('a name is looked up once and then known without waiting', async () => {
  api.loadSkinFromUsername.mockResolvedValue('alex.png')
  expect(skins.getKnownSkinUrl('Alex')).toBeUndefined()
  expect(await Promise.all([skins.findSkinUrl('Alex'), skins.findSkinUrl('Alex')])).toEqual(['alex.png', 'alex.png'])
  expect(skins.getKnownSkinUrl('Alex')).toBe('alex.png')
  expect(api.loadSkinFromUsername).toHaveBeenCalledTimes(1)
})
test('no skin, or no answer: known at once, but asked again after a while', async () => {
  vi.useFakeTimers()
  for (const [name, answer] of [['nobody', async () => undefined], ['Alex', async () => { throw new Error('offline') }]] as const) {
    api.loadSkinFromUsername.mockReset().mockImplementationOnce(answer).mockResolvedValue('alex.png')
    expect([await skins.findSkinUrl(name), skins.getKnownSkinUrl(name), await skins.findSkinUrl(name)]).toEqual(['', '', ''])
    vi.advanceTimersByTime(61_000)
    const asked = skins.findSkinUrl(name)
    expect(skins.getKnownSkinUrl(name)).toBe('')
    expect([await asked, skins.getKnownSkinUrl(name)]).toEqual(['alex.png', 'alex.png'])
    expect(api.loadSkinFromUsername).toHaveBeenCalledTimes(2)
  }
  vi.useRealTimers()
})
test('pictures are loaded once, Steve is there when there is none', async () => {
  expect(await skins.loadSkin('alex.png')).toBe(await skins.loadSkin('alex.png'))
  expect(api.loadSkinImage).toHaveBeenCalledTimes(1)
  expect(await skins.loadSkin('')).toEqual({ canvas: 'steve.png' })
  expect(await skins.loadSkin('broken.png')).toEqual({ canvas: 'steve.png' })
  // the next time it may work
  api.loadSkinImage.mockResolvedValueOnce({ canvas: 'fixed' })
  expect(await skins.loadSkin('broken.png')).toEqual({ canvas: 'fixed' })
})
