import { getGameMap } from './gameMap'

const WAIT_FOR_CHUNK = 10_000

const go = (x: number, y: number, z: number) => { bot.chat(`/tp ${x + 0.5} ${y} ${z + 0.5}`) }

/** `y` undefined: onto the ground. When the map does not know that place, the player waits in the sky until it is loaded. */
export const teleport = (x: number, y: number | undefined, z: number) => {
  const height = y ?? getGameMap().heightAt(x, z)
  if (height !== undefined) {
    go(x, y ?? height + 1, z)
    return
  }
  const { minY = 0, height: worldHeight = 256 } = bot.game as any
  go(x, minY + worldHeight, z)
  const currentBot = bot
  const loaded = (corner: { x: number, z: number }) => {
    if (corner.x >> 4 !== x >> 4 || corner.z >> 4 !== z >> 4) return
    stop()
    const ground = getGameMap().heightAt(x, z)
    if (ground !== undefined) go(x, ground + 1, z)
  }
  const stop = () => {
    clearTimeout(timer)
    currentBot.off('chunkColumnLoad', loaded)
  }
  const timer = setTimeout(stop, WAIT_FOR_CHUNK)
  currentBot.on('chunkColumnLoad', loaded)
}
