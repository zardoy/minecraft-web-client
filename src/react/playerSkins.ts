import { loadSkinFromUsername, loadSkinImage, stevePngUrl } from 'minecraft-renderer/src/lib/utils/skins'

/** ms until a name without a skin is asked for again: the service gives the same answer when it is down */
const ASK_AGAIN = 60_000

/** Skins that were looked up or loaded once stay until the page is closed, so the player in the inventory is there at once the next time */
const urls = new Map<string, { url?: string, time: number, loading: Promise<string> }>()
const images = new Map<string, ReturnType<typeof loadSkinImage>>()

/** The skin that belongs to a name, empty when there is none */
export const findSkinUrl = async (username: string): Promise<string> => {
  const known = urls.get(username)
  if (known && (known.url !== '' || Date.now() - known.time < ASK_AGAIN)) return known.loading
  const entry = {
    url: known?.url,
    time: Date.now(),
    loading: loadSkinFromUsername(username, 'skin').catch(() => undefined).then(url => {
      entry.url = url ?? ''
      return entry.url
    })
  }
  urls.set(username, entry)
  return entry.loading
}

/** The same without waiting, nothing when it is not known yet */
export const getKnownSkinUrl = (username: string) => urls.get(username)?.url

/** The picture of a skin, Steve without an url or when it can not be loaded */
export const loadSkin = async (url: string): ReturnType<typeof loadSkinImage> => {
  const key = url || stevePngUrl
  let image = images.get(key)
  if (!image) {
    image = loadSkinImage(key)
    images.set(key, image)
  }
  try {
    return await image
  } catch (err) {
    images.delete(key)
    if (key === stevePngUrl) throw err
    console.warn('The skin can not be loaded', url, err)
    return loadSkin('')
  }
}
