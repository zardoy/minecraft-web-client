import BlockData from 'minecraft-renderer/src/lib/moreBlockDataGenerated.json'
import { INVISIBLE_BLOCKS } from 'minecraft-renderer/src/mesher-shared/worldConstants'
import { getRenamedData } from 'flying-squid/dist/blockRenames'
import preflatMap from '../preflatMap.json'

/** 0xRRGGBB of what the map shows for a block. INVISIBLE: the map looks through it. */
export const INVISIBLE = -1

/** more than INVISIBLE_BLOCKS: small things that would hide the ground */
const SEE_THROUGH = new Set([...INVISIBLE_BLOCKS, 'glass', 'structure_void', 'tripwire', 'redstone_wire', 'rail', 'powered_rail', 'detector_rail', 'activator_rail'])
const UNKNOWN = 0x70_70_70

const parse = (color: string) => {
  const [r, g, b] = color.match(/\d+/g)!.map(Number)
  return r << 16 | g << 8 | b
}

/** Colors by block name, for the names of one version. Every name is looked up once. */
export class BlockColors {
  private readonly known = new Map<string, number>()
  private readonly resolved = new Map<string, number>()
  private readonly states: number[] = []

  constructor (private readonly version: string, private readonly nameOfState: (stateId: number) => string | undefined) {
    for (const [name, color] of Object.entries(BlockData.colors as Record<string, string>)) {
      this.known.set(name, parse(color))
      this.known.set(getRenamedData('blocks', name, '1.20.2', version) as string, parse(color))
    }
  }

  ofName (name: string): number {
    let color = this.resolved.get(name)
    if (color === undefined) {
      color = SEE_THROUGH.has(name) ? INVISIBLE : this.known.get(name) ?? this.similar(name)
      this.resolved.set(name, color)
    }
    return color
  }

  ofState (stateId: number): number {
    this.states[stateId] ??= this.ofName(this.nameOfState(stateId) ?? 'air')
    return this.states[stateId]
  }

  /** blocks without a color of their own look like the one that shares the most words with them: cherry_stairs like cherry_planks */
  private similar (name: string) {
    const words = name.split('_')
    let best = UNKNOWN
    let most = 0
    for (const [other, color] of this.known) {
      const others = other.split('_')
      const shared = words.reduce((n, word, i) => n + (others.includes(word) ? words.length - i : 0), 0)
      if (shared > most) [best, most] = [color, shared]
    }
    return best
  }
}

/** names of the blocks from before 1.13 */
export const legacyName = (id: number, metadata: number): string | undefined => {
  const blocks = preflatMap.blocks as Record<string, string>
  return (blocks[`${id}:${metadata}`] ?? blocks[`${id}:0`])?.replace(/\[.*/, '')
}
