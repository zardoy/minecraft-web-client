import { describe, expect, test } from 'vitest'
import { Vec3 } from 'vec3'
import nbt from 'prismarine-nbt'
import MinecraftData from 'minecraft-data'
import prismarineChunk from 'prismarine-chunk'
import anvil from 'prismarine-provider-anvil/src/chunk'
import { BlockColors, INVISIBLE } from './colors'
import { surfaceOfNbt } from './savedChunks'
import { findSurface, Surface } from './surface'
import { MapTiles } from './tiles'

const solid = (blocks: Record<string, number>, sections = 2) => ({
  minY: 0,
  maxY: sections * 16 - 1,
  isSectionEmpty: (y: number) => !Object.keys(blocks).some(key => Number(key.split(',')[1]) >> 4 === y >> 4),
  color: (x: number, y: number, z: number) => blocks[`${x},${y},${z}`] ?? INVISIBLE
})

describe('surface', () => {
  test('is the highest block, nothing where there is none', () => {
    const { heights, colors } = findSurface(solid({ '1,3,2': 5, '1,20,2': 7 }))
    expect([heights[2 * 16 + 1], colors[2 * 16 + 1]]).toEqual([20, 7])
    expect(colors[0]).toBe(INVISIBLE)
  })

  test('of the nether is the floor below the roof, there is air above the roof', () => {
    const { heights, colors } = findSurface(solid({ '0,31,0': 1, '0,30,0': 1, '0,4,0': 9, '0,3,0': 1 }, 4), true)
    expect([heights[0], colors[0]]).toEqual([4, 9])
  })
})

describe('tiles', () => {
  globalThis.ImageData ??= class { data: Uint8ClampedArray; constructor (w: number, h: number) { this.data = new Uint8ClampedArray(w * h * 4) } } as any
  const createCanvas = () => {
    const drawn = new Map<string, number[]>()
    return { drawn, getContext: () => ({ putImageData ({ data }, x: number, y: number) { drawn.set(`${x},${y}`, [...data]) } }) } as any
  }
  const flat = (height: number): Surface => ({ heights: new Int16Array(256).fill(height), colors: new Int32Array(256).fill(0x64_64_64) })
  const middle = { x: 0, z: 0 }
  const pixel = (tiles: MapTiles, tile: string, chunk: string, x: number, z: number) => (tiles.tiles.get(tile)!.canvas as any).drawn.get(chunk)[(z * 16 + x) * 4]

  test('the picture does not depend on which chunk came first, also over the border of a tile', () => {
    const pictures = [[-1, 0], [0, -1]].map(order => {
      const tiles = new MapTiles(4, createCanvas)
      for (const x of order) tiles.set(x, 0, flat(x === 0 ? 70 : 64), middle)
      return [pixel(tiles, '-1,0', '240,0', 15, 5), pixel(tiles, '0,0', '0,0', 0, 5), pixel(tiles, '0,0', '0,0', 1, 5)]
    })
    expect(pictures[0]).toEqual(pictures[1])
    // the step up is lighter, flat ground is not
    expect(pictures[0][1]).toBeGreaterThan(pictures[0][2])
    expect(pictures[0][0]).toBe(100)
  })

  test('knows heights, also negative places, and nothing about the rest', () => {
    const tiles = new MapTiles(4, createCanvas)
    tiles.set(-3, -20, flat(-12), middle)
    expect(tiles.heightAt(-48, -320)).toBe(-12)
    expect(tiles.heightAt(-49, -320)).toBeUndefined()
    expect(tiles.hasChunk(-3, -20)).toBe(true)
  })

  test('never holds more than the limit, the far ones go first and do not come back', () => {
    const tiles = new MapTiles(3, createCanvas)
    for (let x = 0; x < 10; x++) tiles.set(x * 16, 0, flat(60), { x: 128, z: 128 })
    expect([...tiles.tiles.keys()]).toEqual(['0,0', '1,0', '2,0'])
    tiles.set(9 * 16, 0, flat(60), { x: 9 * 256, z: 128 })
    expect(tiles.tiles.has('9,0')).toBe(true)
    expect(tiles.tiles.has('0,0')).toBe(false)
    expect(tiles.tiles.size).toBe(3)
  })
})

describe('saved chunks', () => {
  // three ways of packing: with palettes and without gaps, the same with gaps, plain ids
  test.each(['1.21.4', '1.16.5', '1.14.4', '1.12.2'])('%s', version => {
    const data = MinecraftData(version)
    const Chunk = (prismarineChunk as any)(version)
    const chunk = new Chunk({ minY: 0, worldHeight: 256 })
    const names = ['stone', 'dirt', 'sand', 'gravel', 'bedrock', 'glowstone', 'obsidian', 'clay', 'ice', 'bookshelf', 'sponge', 'mossy_cobblestone', 'netherrack', 'tnt', 'cactus', 'pumpkin', 'melon_block', 'bricks', 'brick_block', 'gold_block', 'iron_block']
      .map(name => data.blocksByName[name]).filter(Boolean)
    const at = (x: number, z: number) => ({ block: names[(x * 7 + z * 3) % names.length], y: 40 + (x * 5 + z) % 30 })
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        const { block, y } = at(x, z)
        for (const [height, { id, defaultState }] of [[3, names[0]], [y, block]] as const) {
          const place = new Vec3(x, height, z)
          if (version === '1.12.2') chunk.setBlockType(place, id)
          else chunk.setBlockStateId(place, defaultState)
        }
      }
    }
    const bytes = nbt.writeUncompressed((anvil as any)(version).prismarineChunkToNbt(chunk, 0, 0))
    const colors = new BlockColors(version, () => undefined)
    const surface = surfaceOfNbt(new Uint8Array(bytes), colors, false)!
    for (let x = 0; x < 16; x++) {
      for (let z = 0; z < 16; z++) {
        const { block, y } = at(x, z)
        expect(surface.heights[z * 16 + x]).toBe(y)
        if (version !== '1.12.2') expect(surface.colors[z * 16 + x]).toBe(colors.ofName(block.name))
      }
    }
  })
})
