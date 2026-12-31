import { lastConnectOptions } from './appStatus'
import { options } from './optionsStorage'
import { miscUiState } from './globalState'

/**
 * Chunks beyond the render distance are drawn as simple land ("Far land"), also those a server sends: much cheaper than real ones. So a
 * server is asked for more chunks than the render distance. It sends as many as it allows (play.mcraft.fun: 8 chunks).
 *
 * The page has to unpack every chunk packet while the game runs, so the near chunks come first, then one ring after the other.
 */

/** They stay in memory as whole chunks, to be there when the player comes nearer. */
const MAX_DISTANCE = 12
const RING_INTERVAL_MS = 500

/** Beyond the render distance, asked for by now. */
let rings = 0

const wantedRings = () => {
  // the own world has a generator that tells what the land looks like, and would have to make all of these chunks
  if (miscUiState.singleplayer || !options.farLand || !appViewer.backend?.id.startsWith('webgpu')) return 0
  // another player's browser is the server
  if (lastConnectOptions.value?.peerId) return 0
  // no land there: from above the Nether is only bedrock
  if (bot.game?.dimension?.includes('nether')) return 0
  return Math.max(Math.min(options.farLandDistance, MAX_DISTANCE) - options.renderDistance, 0)
}

/** What the server is asked for, in chunks. */
export const getServerViewDistance = () => options.renderDistance + Math.min(rings, wantedRings())

const update = () => {
  const { worldView } = appViewer
  if (!worldView) return
  const wanted = wantedRings()
  if (rings === wanted) return
  if (rings > wanted) rings = wanted
  else if (worldView.inLoading || Object.keys(worldView.loadedChunks).length === 0) return
  else rings++
  bot.setSettings({ viewDistance: getServerViewDistance() })
}

customEvents.on('mineflayerBotCreated', () => {
  rings = 0
  const timer = setInterval(update, RING_INTERVAL_MS)
  bot.on('end', () => clearInterval(timer))
  bot.on('respawn', () => {
    if (rings === 0) return
    rings = 0
    bot.setSettings({ viewDistance: options.renderDistance })
  })
})
