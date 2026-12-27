import { INVISIBLE } from './colors'
import type { Surface } from './surface'

/** blocks along the side of a tile */
export const TILE = 256
const CHUNKS = TILE / 16
const UNKNOWN = -32_768

export type Tile = {
  x: number
  z: number
  heights: Int16Array
  colors: Int32Array
  canvas: HTMLCanvasElement
  context: CanvasRenderingContext2D
  /** one for each of its chunks: 1 when the map has it */
  chunks: Uint8Array
}

const clamp = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : n)

/** The picture of a world, in tiles of 16x16 chunks. It never holds more than `limit` of them: the ones farthest from where the player looks go first. */
export class MapTiles {
  readonly tiles = new Map<string, Tile>()
  private readonly pixels = new ImageData(16, 16)

  constructor (readonly limit: number, private readonly createCanvas = () => document.createElement('canvas')) { }

  tileOf (chunkX: number, chunkZ: number) {
    return this.tiles.get(`${chunkX >> 4},${chunkZ >> 4}`)
  }

  hasChunk (chunkX: number, chunkZ: number) {
    return !!this.tileOf(chunkX, chunkZ)?.chunks[(chunkZ & 15) * CHUNKS + (chunkX & 15)]
  }

  /** undefined where the map knows nothing. In blocks */
  heightAt (x: number, z: number): number | undefined {
    const tile = this.tiles.get(`${x >> 8},${z >> 8}`)
    if (!tile) return undefined
    const height = tile.heights[(z & 255) * TILE + (x & 255)]
    return height === UNKNOWN ? undefined : height
  }

  /** `center`: where the player looks, in blocks */
  set (chunkX: number, chunkZ: number, surface: Surface, center: { x: number, z: number }) {
    const tile = this.tileOf(chunkX, chunkZ) ?? this.addTile(chunkX >> 4, chunkZ >> 4, center)
    if (!tile) return
    const left = (chunkX & 15) * 16
    const top = (chunkZ & 15) * 16
    for (let z = 0; z < 16; z++) {
      const from = z * 16
      const to = (top + z) * TILE + left
      for (let x = 0; x < 16; x++) {
        const color = surface.colors[from + x]
        tile.heights[to + x] = color === INVISIBLE ? UNKNOWN : surface.heights[from + x]
        tile.colors[to + x] = color
      }
    }
    tile.chunks[(chunkZ & 15) * CHUNKS + (chunkX & 15)] = 1
    this.paint(chunkX, chunkZ)
    // the shadows at the border of these two depend on this one
    if (this.hasChunk(chunkX + 1, chunkZ)) this.paint(chunkX + 1, chunkZ)
    if (this.hasChunk(chunkX, chunkZ + 1)) this.paint(chunkX, chunkZ + 1)
  }

  clear () {
    // iOS frees the memory of a canvas only when it has no size
    for (const { canvas } of this.tiles.values()) canvas.width = canvas.height = 0
    this.tiles.clear()
  }

  /** of a tile, squared, from its middle */
  private distance (x: number, z: number, center: { x: number, z: number }) {
    return ((x + 0.5) * TILE - center.x) ** 2 + ((z + 0.5) * TILE - center.z) ** 2
  }

  /** is there room for this tile, or does one that is farther away have to go? */
  fits (tileX: number, tileZ: number, center: { x: number, z: number }) {
    if (this.tiles.size < this.limit || this.tiles.has(`${tileX},${tileZ}`)) return true
    const distance = this.distance(tileX, tileZ, center)
    for (const { x, z } of this.tiles.values()) if (this.distance(x, z, center) > distance) return true
    return false
  }

  private addTile (x: number, z: number, center: { x: number, z: number }): Tile | undefined {
    if (!this.fits(x, z, center)) return
    let canvas: HTMLCanvasElement | undefined
    if (this.tiles.size >= this.limit) {
      const [key, farthest] = [...this.tiles].reduce((a, b) => (this.distance(b[1].x, b[1].z, center) > this.distance(a[1].x, a[1].z, center) ? b : a))
      this.tiles.delete(key)
      canvas = farthest.canvas
    }
    canvas ??= this.createCanvas()
    // this also empties one that was used before
    canvas.width = canvas.height = TILE
    const tile: Tile = {
      x, z, canvas,
      context: canvas.getContext('2d')!,
      heights: new Int16Array(TILE * TILE).fill(UNKNOWN),
      colors: new Int32Array(TILE * TILE).fill(INVISIBLE),
      chunks: new Uint8Array(CHUNKS * CHUNKS)
    }
    this.tiles.set(`${x},${z}`, tile)
    return tile
  }

  /** Light comes from the north west: what is higher than the blocks there is lighter, what is lower is in the shadow. */
  private paint (chunkX: number, chunkZ: number) {
    const tile = this.tileOf(chunkX, chunkZ)!
    const { data } = this.pixels
    const left = (chunkX & 15) * 16
    const top = (chunkZ & 15) * 16
    for (let z = 0; z < 16; z++) {
      for (let x = 0; x < 16; x++) {
        const at = (top + z) * TILE + left + x
        const to = (z * 16 + x) * 4
        const color = tile.colors[at]
        if (color === INVISIBLE) {
          data[to + 3] = 0
          continue
        }
        const height = tile.heights[at]
        const north = top + z > 0 ? tile.heights[at - TILE] : this.heightAt(chunkX * 16 + x, chunkZ * 16 - 1) ?? UNKNOWN
        const west = left + x > 0 ? tile.heights[at - 1] : this.heightAt(chunkX * 16 - 1, chunkZ * 16 + z) ?? UNKNOWN
        const slope = (north === UNKNOWN ? 0 : height - north) + (west === UNKNOWN ? 0 : height - west)
        const light = 1 + (slope > 4 ? 4 : slope < -4 ? -4 : slope) * 0.06
        data[to] = clamp((color >> 16) * light)
        data[to + 1] = clamp((color >> 8 & 255) * light)
        data[to + 2] = clamp((color & 255) * light)
        data[to + 3] = 255
      }
    }
    tile.context.putImageData(this.pixels, left, top)
  }
}
