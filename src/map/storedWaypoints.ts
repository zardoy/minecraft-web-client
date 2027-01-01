import type { WorldWarp } from 'flying-squid/dist/lib/modules/warps'

export const storageKey = (server: string) => `waypoints: ${server}`

/** The version before saved them under one name and looked for them under another one */
export const readStored = (storage: Pick<Storage, 'getItem'>, server: string, username: string): WorldWarp[] => {
  for (const key of [storageKey(server), `warps: ${username} ${server}`, `warps: ${server} ${username}`]) {
    try {
      const found = JSON.parse(storage.getItem(key) ?? 'null')
      if (Array.isArray(found)) return found
    } catch { }
  }
  return []
}
