import { subscribe } from 'valtio'
import { subscribeKey } from 'valtio/utils'
import type { WorldWarp } from 'flying-squid/dist/lib/modules/warps'
import { getThreeJsRendererMethods } from 'minecraft-renderer/src/three/threeJsMethods'
import { lastConnectOptions } from '../appStatus'
import { options } from '../optionsStorage'
import { gameAdditionalState } from '../globalState'
import { watchUnloadForCleanup } from '../gameUnload'
import { readStored, storageKey } from './storedWaypoints'

/** Local worlds keep them on the server, where /warp uses them too. For other servers they are in the storage of the browser. */
export type Waypoint = WorldWarp
export const DEFAULT_COLOR = '#d3d3d3'

/** the names the local server writes into its files */
const SERVER_WORLDS: Partial<Record<string, string>> = { overworld: 'world', the_nether: 'nether', the_end: 'end' }
export const currentWorld = () => SERVER_WORLDS[bot.game.dimension] ?? bot.game.dimension

const serverName = () => lastConnectOptions.value?.server ?? 'server'

const replaceAll = (waypoints: Waypoint[]) => {
  gameAdditionalState.warps = waypoints.map(waypoint => ({ ...waypoint }))
}

const middle = (n: number) => (Number.isInteger(n) ? n + 0.5 : n)
/** the middle of its block. /warp set saves where the player stood, that stays */
export const placeOf = ({ x, z }: Waypoint) => ({ x: middle(x), z: middle(z) })

export const isInWorld = (waypoint: Waypoint, world = currentWorld()) => !waypoint.world || waypoint.world === world

const store = () => {
  if (!localServer) localStorage.setItem(storageKey(serverName()), JSON.stringify(gameAdditionalState.warps))
}

/** `before`: the name it had */
export const saveWaypoint = (waypoint: Waypoint, before = waypoint.name) => {
  if (before !== waypoint.name) removeWaypoint(before)
  replaceAll([...gameAdditionalState.warps.filter(w => w.name !== waypoint.name), waypoint])
  if (localServer) void localServer.setWarp({ ...waypoint })
  store()
}

export const removeWaypoint = (name: string) => {
  replaceAll(gameAdditionalState.warps.filter(w => w.name !== name))
  if (localServer) void localServer.removeWarp(name)
  store()
}

export const newName = () => {
  const names = new Set(gameAdditionalState.warps.map(w => w.name))
  let number = 1
  while (names.has(`Waypoint ${number}`)) number++
  return `Waypoint ${number}`
}

/** what the renderer shows, by id */
const shown = new Map<string, string>()
let shownBy: unknown
const syncWorld = () => {
  const renderer = appViewer.backend
  if (renderer !== shownBy) {
    shown.clear()
    shownBy = renderer
  }
  const methods = getThreeJsRendererMethods()
  if (!methods) return
  const wanted = new Map<string, Waypoint>()
  if (options.waypointsInWorld) {
    for (const waypoint of gameAdditionalState.warps) if (!waypoint.disabled && isInWorld(waypoint)) wanted.set(`map: ${waypoint.name}`, waypoint)
  }
  for (const id of shown.keys()) {
    if (wanted.has(id)) continue
    void methods.removeWaypoint(id)
    shown.delete(id)
  }
  for (const [id, waypoint] of wanted) {
    const { name, y, color } = waypoint
    // the renderer moves them to the middle of the block itself
    const x = Math.floor(waypoint.x)
    const z = Math.floor(waypoint.z)
    const look = JSON.stringify([x, y, z, color])
    if (shown.get(id) === look) continue
    shown.set(id, look)
    void methods.addWaypoint(id, x, y, z, { label: name, color: Number.parseInt((color || DEFAULT_COLOR).slice(1), 16) })
  }
}

/** Loads the waypoints of every world that is opened and keeps the ones in the 3D world up to date. */
customEvents.on('gameLoaded', () => {
  const server = localServer
  const fromServer = () => { replaceAll(server!.warps) }
  if (server) {
    fromServer()
    server.on('warpsLoaded', fromServer)
    server.on('warpsUpdated', fromServer)
  } else {
    replaceAll(readStored(localStorage, serverName(), bot.username))
  }
  // a new renderer has none of them yet
  shown.clear()
  const stop = [subscribe(gameAdditionalState, syncWorld), subscribeKey(options, 'waypointsInWorld', syncWorld)]
  // the renderer forgets its waypoints with every respawn, also after a death. Another listener tells it
  const onRespawn = () => {
    setTimeout(() => {
      shown.clear()
      syncWorld()
    })
  }
  const currentBot = bot
  currentBot.on('respawn', onRespawn)
  // the renderer can be another one after its settings were changed
  const timer = setInterval(() => { if (appViewer.backend !== shownBy) syncWorld() }, 1000)
  syncWorld()
  watchUnloadForCleanup(() => {
    for (const f of stop) f()
    clearInterval(timer)
    currentBot.off('respawn', onRespawn)
    server?.off('warpsLoaded', fromServer)
    server?.off('warpsUpdated', fromServer)
    gameAdditionalState.warps = []
  })
})
