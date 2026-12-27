import fs from 'fs'
import { BlockColors, INVISIBLE, legacyName } from './colors'
import { findSurface, Surface } from './surface'

/**
 * Chunks of a local world as they are on the disk. Only what the map needs is read: no chunk object, no light, no block entities,
 * and a chunk that is not there is never generated.
 */

const [BYTE, SHORT, INT, LONG, FLOAT, DOUBLE, BYTE_ARRAY, STRING, LIST, COMPOUND, INT_ARRAY, LONG_ARRAY] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
const SIZES: Record<number, number> = { [BYTE]: 1, [SHORT]: 2, [INT]: 4, [LONG]: 8, [FLOAT]: 4, [DOUBLE]: 8 }
const ELEMENTS: Record<number, number> = { [BYTE_ARRAY]: 1, [INT_ARRAY]: 4, [LONG_ARRAY]: 8 }

class NbtReader {
  private at = 0
  readonly view: DataView
  constructor (private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }

  byte () { return this.view.getInt8(this.at++) }
  int () { this.at += 4; return this.view.getInt32(this.at - 4) }
  string () {
    const length = this.view.getUint16(this.at)
    this.at += 2 + length
    let text = ''
    for (let i = this.at - length; i < this.at; i++) text += String.fromCodePoint(this.bytes[i])
    return text
  }

  /** where the elements of an array start, and how many there are */
  array (type: number): [start: number, length: number] {
    const length = this.int()
    const start = this.at
    this.at += length * ELEMENTS[type]
    return [start, length]
  }

  /** reads the tags that have a reader, skips the others */
  compound (readers: Record<string, (type: number) => void>) {
    for (;;) {
      const type = this.byte()
      if (type === 0) return
      const reader = readers[this.string()]
      if (reader) reader(type)
      else this.skip(type)
    }
  }

  list (each: (type: number) => void) {
    const type = this.byte()
    const length = this.int()
    for (let i = 0; i < length; i++) each(type)
  }

  skip (type: number) {
    switch (type) {
      case STRING:
        this.at += 2 + this.view.getUint16(this.at)
        break
      case LIST:
        this.list(inner => { this.skip(inner) })
        break
      case COMPOUND:
        for (let inner = this.byte(); inner !== 0; inner = this.byte()) {
          this.skip(STRING)
          this.skip(inner)
        }
        break
      default:
        if (SIZES[type]) this.at += SIZES[type]
        else if (ELEMENTS[type]) this.array(type)
        else if (type !== 0) throw new Error(`Not NBT: tag ${type}`)
    }
  }
}

type Section = { y: number, colorAt: (index: number) => number }

/** the numbers of a packed array of longs; until 1.15 a number could go on in the next long */
const packed = (view: DataView, start: number, bits: number, spans: boolean) => {
  const mask = (1 << bits) - 1
  const perLong = Math.floor(64 / bits)
  return (index: number) => {
    const bit = spans ? index * bits : Math.floor(index / perLong) * 64 + index % perLong * bits
    const long = start + (bit >> 6) * 8
    const shift = bit & 63
    if (shift >= 32) {
      const value = view.getUint32(long) >>> shift - 32
      return (shift + bits > 64 ? value | view.getUint32(long + 12) << 64 - shift : value) & mask
    }
    const value = view.getUint32(long + 4) >>> shift
    return (shift + bits > 32 ? value | view.getUint32(long) << 32 - shift : value) & mask
  }
}

/** The surface of a chunk from its uncompressed NBT. Worlds of every version. Undefined when it has no blocks yet */
export const surfaceOfNbt = (bytes: Uint8Array, colors: BlockColors, underRoof: boolean): Surface | undefined => {
  const nbt = new NbtReader(bytes)
  const sections: Section[] = []

  const section = () => {
    let y = 0
    let palette: number[] | undefined
    let states: number | undefined
    let count = 0
    let blocks: number | undefined
    let metadata: number | undefined
    const readPalette = () => {
      palette = []
      nbt.list(() => {
        nbt.compound({ Name () { palette!.push(colors.ofName(nbt.string().replace('minecraft:', ''))) } })
      })
    }
    const readStates = (type: number) => { [states, count] = nbt.array(type) }
    nbt.compound({
      Y () { y = nbt.byte() },
      block_states () { nbt.compound({ palette: readPalette, data: readStates }) },
      Palette: readPalette,
      BlockStates: readStates,
      Blocks (type) { [blocks] = nbt.array(type) },
      Data (type) { [metadata] = nbt.array(type) }
    })
    if (palette) {
      const all: number[] = palette
      if (all.every(color => color === INVISIBLE)) return
      if (states === undefined) {
        sections.push({ y, colorAt: () => all[0] })
        return
      }
      const bits = Math.max(4, Math.ceil(Math.log2(all.length)))
      // the length tells how it is packed: without gaps it is exactly as long as the numbers need
      const at = packed(nbt.view, states, bits, count === bits * 64 && 64 % bits !== 0)
      sections.push({ y, colorAt: index => all[at(index)] ?? INVISIBLE })
    } else if (blocks !== undefined) {
      const ids = blocks
      const meta = metadata
      sections.push({
        y,
        colorAt (index) {
          const both = meta === undefined ? 0 : nbt.view.getUint8(meta + (index >> 1))
          return colors.ofName(legacyName(nbt.view.getUint8(ids + index), index & 1 ? both >> 4 : both & 15) ?? 'air')
        }
      })
    }
  }
  const readSections = () => { nbt.list(section) }

  nbt.byte()
  nbt.string()
  nbt.compound({
    sections: readSections,
    Level () { nbt.compound({ Sections: readSections }) }
  })
  if (sections.length === 0) return
  const byY = new Map(sections.map(s => [s.y, s]))
  const minY = Math.min(...byY.keys()) * 16
  return findSurface({
    minY,
    maxY: Math.max(...byY.keys()) * 16 + 15,
    isSectionEmpty: y => !byY.has(y >> 4),
    color: (x, y, z) => byY.get(y >> 4)!.colorAt((y & 15) << 8 | z << 4 | x)
  }, underRoof)
}

const inflate = async (bytes: Uint8Array, format: 'gzip' | 'deflate') => {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** what we use of `RegionFile` of prismarine-provider-anvil */
type Region = {
  ini: Promise<void>
  getOffset: (x: number, z: number) => number
  file: { read: (buffer: Buffer, offset: number, length: number, position: number) => Promise<{ buffer: Buffer }> }
}
const SECTOR = 4096

/** The region files of one dimension. */
export class SavedChunks {
  private files?: Promise<Set<string>>

  constructor (private readonly provider: { path: string, regionFileName: (x: number, z: number) => string, getRegion: (x: number, z: number) => Promise<Region> }) { }

  static of (world: any): SavedChunks | undefined {
    const provider = world?.storageProvider
    return typeof DecompressionStream !== 'undefined' && provider?.getRegion && provider.regionFileName && provider.path ? new SavedChunks(provider) : undefined
  }

  /** the next question looks at the folder again */
  refresh () { this.files = undefined }

  /** undefined when there is no file: opening it would create one */
  private async region (chunkX: number, chunkZ: number) {
    this.files ??= fs.promises.readdir(this.provider.path).then(files => new Set(files), () => new Set())
    const file = this.provider.regionFileName(chunkX, chunkZ).split('/').pop()!
    if (!(await this.files).has(file)) return
    const region = await this.provider.getRegion(chunkX, chunkZ)
    await region.ini
    return region
  }

  /** those of a tile of 16x16 chunks that are saved */
  async inTile (tileX: number, tileZ: number): Promise<Array<[x: number, z: number]>> {
    const region = await this.region(tileX * 16, tileZ * 16)
    const found: Array<[number, number]> = []
    if (!region) return found
    for (let z = tileZ * 16; z < tileZ * 16 + 16; z++) {
      for (let x = tileX * 16; x < tileX * 16 + 16; x++) if (region.getOffset(x & 31, z & 31)) found.push([x, z])
    }
    return found
  }

  /** the NBT of a chunk, uncompressed outside of the main thread */
  async read (chunkX: number, chunkZ: number): Promise<Uint8Array | undefined> {
    const region = await this.region(chunkX, chunkZ)
    const offset = region?.getOffset(chunkX & 31, chunkZ & 31)
    if (!region || !offset) return
    const size = (offset & 255) * SECTOR
    const { buffer } = await region.file.read(Buffer.alloc(size), 0, size, (offset >> 8) * SECTOR)
    const length = buffer.readUInt32BE(0)
    if (length <= 1 || length + 4 > size) return
    const data = buffer.subarray(5, 4 + length)
    const compression = buffer[4]
    return compression === 3 ? data : inflate(data, compression === 1 ? 'gzip' : 'deflate')
  }
}
