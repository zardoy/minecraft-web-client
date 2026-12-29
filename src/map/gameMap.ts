import { Vec3 } from 'vec3'
import { versionToNumber } from 'minecraft-renderer/src/lib/utils'
import { isMobile } from 'minecraft-renderer/src/lib/simpleUtils'
import { fsState } from '../loadSave'
import { BlockColors, legacyName } from './colors'
import { SavedChunks, surfaceOfNbt } from './savedChunks'
import { findSurface, Surface } from './surface'
import { MapTiles, TILE } from './tiles'

/** ms of work in one frame while a map is on the screen, and in one idle moment while there is none */
const BUDGET = 2
/** ms until changed blocks are drawn: machines and farms change the same chunk all the time */
const CHANGES_PAUSE = 500
/** chunks that are read from the disk ahead of drawing */
const AHEAD = 16

type Bot = typeof bot
type Point = { x: number, z: number }
export type Bounds = { minX: number, minZ: number, maxX: number, maxZ: number }

/**
 * What the player has seen of the world, for the minimap and the full map. All work goes through `work`, a few milliseconds at a time.
 * It does nothing until a map is shown for the first time.
 */
export class GameMap {
  readonly tiles = new MapTiles(isMobile() ? 24 : 64)
  /** changes with every change of the picture */
  version = 0
  /** a map is on the screen */
  private views = 0
  /** loaded chunks to draw */
  private readonly queue = new Set<string>()
  private readonly changed = new Set<string>()
  private changesTimer?: ReturnType<typeof setTimeout>
  private readonly read: Array<{ x: number, z: number, nbt: Uint8Array }> = []
  /** the last request for saved chunks, older ones stop */
  private request = 0
  private wakeReader?: () => void
  private saved?: SavedChunks
  private readonly broken = new Set<string>()
  private readonly colors: BlockColors
  private readonly listeners = new Set<() => void>()
  private scheduled = false
  private started = false
  /** where the player looks: tiles far from there go first when there are too many */
  center: Point

  constructor (private readonly bot: Bot) {
    const old = versionToNumber(bot.version) < versionToNumber('1.13')
    this.colors = new BlockColors(bot.version, id => (old ? legacyName(id >> 4, id & 15) : bot.registry.blocksByStateId[id]?.name))
    this.center = bot.entity.position
  }

  /** `change` is called when there is something new to draw. Returns how to stop. */
  show (change: () => void) {
    this.start()
    this.views++
    this.listeners.add(change)
    this.schedule()
    return () => {
      this.views--
      this.listeners.delete(change)
      if (this.views === 0) {
        this.center = this.bot.entity.position
        this.request++
        this.wakeReader?.()
      }
    }
  }

  /** y of the highest block, undefined where nothing is known */
  heightAt (x: number, z: number): number | undefined {
    const loaded = this.surfaceOfLoaded(x >> 4, z >> 4)
    return loaded ? loaded.heights[(z & 15) * 16 + (x & 15)] : this.tiles.heightAt(x, z)
  }

  /** Local worlds: shows the chunks in this area that are saved, from the middle outwards. The last request counts. */
  async showSaved (bounds: Bounds) {
    const request = ++this.request
    this.wakeReader?.()
    // a file of a world that is loaded from the internet would be downloaded as a whole
    if (!localServer || fsState.remoteBackend) return
    this.saved ??= SavedChunks.of(localServer.players.find(p => p.username === this.bot.username)?.world)
    const { saved, center } = this
    if (!saved) return
    saved.refresh()
    const tiles: Point[] = []
    for (let z = Math.floor(bounds.minZ / TILE); z * TILE < bounds.maxZ; z++) {
      for (let x = Math.floor(bounds.minX / TILE); x * TILE < bounds.maxX; x++) tiles.push({ x, z })
    }
    const distance = ({ x, z }: Point) => Math.hypot((x + 0.5) * TILE - center.x, (z + 0.5) * TILE - center.z)
    tiles.sort((a, b) => distance(a) - distance(b))
    for (const { x: tileX, z: tileZ } of tiles.slice(0, this.tiles.limit)) {
      const chunks = await saved.inTile(tileX, tileZ)
      for (const [x, z] of chunks) {
        while (this.read.length >= AHEAD && request === this.request) await new Promise<void>(resolve => { this.wakeReader = resolve })
        if (request !== this.request) return
        const key = `${x},${z}`
        if (this.tiles.hasChunk(x, z) || this.broken.has(key)) continue
        try {
          const nbt = await saved.read(x, z)
          if (request !== this.request) return
          if (nbt) this.read.push({ x, z, nbt })
          this.schedule()
        } catch (err) {
          // it can be in the middle of being saved
          this.broken.add(key)
          console.warn(`[map] cannot read the saved chunk ${key}`, err)
        }
      }
    }
  }

  private start () {
    if (this.started) return
    this.started = true
    const { bot } = this
    bot.on('chunkColumnLoad', ({ x, z }: Vec3) => { this.add(x >> 4, z >> 4) })
    bot.on('blockUpdate', (before, after) => {
      const position = after?.position ?? before?.position
      if (!position) return
      this.changed.add(`${position.x >> 4},${position.z >> 4}`)
      this.changesTimer ??= setTimeout(() => {
        this.changesTimer = undefined
        for (const key of this.changed) this.queue.add(key)
        this.changed.clear()
        this.schedule()
      }, CHANGES_PAUSE)
    })
    bot.on('worldSwitch' as any, () => { this.reset() })
    for (const { chunkX, chunkZ } of (bot.world as any).getColumns()) this.add(Number(chunkX), Number(chunkZ))
  }

  private reset () {
    this.queue.clear()
    this.changed.clear()
    this.read.length = 0
    this.broken.clear()
    this.request++
    this.wakeReader?.()
    this.saved = undefined
    this.tiles.clear()
    this.version++
  }

  private add (x: number, z: number) {
    this.queue.add(`${x},${z}`)
    this.schedule()
  }

  private schedule () {
    if (this.scheduled || this.queue.size + this.read.length === 0) return
    this.scheduled = true
    const run = () => {
      this.scheduled = false
      this.work()
      this.schedule()
    }
    if (this.views > 0) requestAnimationFrame(run)
    else if (typeof requestIdleCallback === 'undefined') setTimeout(run, 100)
    else requestIdleCallback(run)
  }

  private work () {
    const end = performance.now() + BUDGET
    const { version } = this
    do {
      const [key] = this.queue
      if (key === undefined) {
        const next = this.read.shift()
        if (!next) break
        const { x, z, nbt } = next
        if (this.tiles.hasChunk(x, z)) continue
        try {
          const surface = surfaceOfNbt(nbt, this.colors, this.underRoof)
          if (surface) this.set(x, z, surface)
          else this.broken.add(`${x},${z}`)
        } catch (err) {
          this.broken.add(`${x},${z}`)
          console.warn(`[map] cannot read the saved chunk ${x},${z}`, err)
        }
      } else {
        this.queue.delete(key)
        const [x, z] = key.split(',').map(Number)
        const surface = this.surfaceOfLoaded(x, z)
        if (surface) this.set(x, z, surface)
      }
    } while (performance.now() < end)
    if (this.read.length < AHEAD) this.wakeReader?.()
    if (version !== this.version) for (const change of this.listeners) change()
  }

  private set (x: number, z: number, surface: Surface) {
    this.tiles.set(x, z, surface, this.center)
    this.version++
  }

  private get underRoof () { return !!this.bot.game.dimension?.includes('nether') }

  private surfaceOfLoaded (chunkX: number, chunkZ: number): Surface | undefined {
    const column = (this.bot.world as any).getColumn(chunkX, chunkZ)
    if (!column?.sections) return
    const { sections } = column
    const minY: number = column.minY ?? 0
    const position = new Vec3(0, 0, 0)
    return findSurface({
      minY,
      maxY: minY + sections.length * 16 - 1,
      isSectionEmpty (y) {
        const section = sections[(y - minY) >> 4]
        return !section || section.solidBlockCount === 0
      },
      color: (x, y, z) => {
        position.x = x
        position.y = y
        position.z = z
        return this.colors.ofState(column.getBlockStateId(position))
      }
    }, this.underRoof)
  }
}

let current: { bot: Bot, map: GameMap } | undefined
/** the map of the world that is open now */
export const getGameMap = () => {
  if (current?.bot !== bot) {
    current?.map.tiles.clear()
    current = { bot, map: new GameMap(bot) }
  }
  return current.map
}
