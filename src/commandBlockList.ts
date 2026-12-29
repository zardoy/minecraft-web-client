import nbt from 'prismarine-nbt'
import { Vec3 } from 'vec3'
import { readCommandBlock } from './commandBlock'

export interface ListedCommandBlock {
  position: Vec3
  /** from the opened command block */
  relative: Vec3
  /** nothing: the server did not tell */
  command?: string
  hasOutput: boolean
}

/** how many are listed, the nearest ones */
export const MAX_LISTED = 100
const ANSWER_TIME = 3000

let lastTransaction = 0

/** The data of blocks, in the order of the positions. Servers answer this only to operators, others get nothing. */
const queryBlockData = async (positions: Vec3[]) => {
  const client = bot._client
  const waiting = new Map(positions.map((position, i) => [++lastTransaction, i])); const answers: Array<Record<string, any> | undefined> = positions.map(() => undefined)
  let onAnswer!: (packet: { transactionId: number, nbt?: any }) => void
  const answered = new Promise<void>(resolve => {
    onAnswer = ({ transactionId, nbt: data }) => {
      const i = waiting.get(transactionId)
      if (i === undefined) return
      waiting.delete(transactionId)
      if (data) answers[i] = nbt.simplify(data)
      if (!waiting.size) resolve()
    }
  })
  let timer!: ReturnType<typeof setTimeout>
  const timeout = new Promise<void>(resolve => { timer = setTimeout(resolve, ANSWER_TIME) })
  client.on('nbt_query_response', onAnswer)
  try {
    for (const [transactionId, i] of waiting) client.write('query_block_nbt', { transactionId, location: positions[i] })
    if (waiting.size) await Promise.race([answered, timeout])
  } finally {
    clearTimeout(timer)
    client.off('nbt_query_response', onAnswer)
  }
  return answers
}

/** All command blocks in the loaded chunks. `bot.findBlocks` looks at every block of the sections that are only air, that takes seconds */
const findCommandBlocks = () => {
  const states = new Set<number>()
  for (const name of ['command_block', 'chain_command_block', 'repeating_command_block']) {
    const { minStateId, maxStateId } = loadedData.blocksByName[name]
    for (let state = minStateId; state <= maxStateId; state++) states.add(state)
  }
  // the chunk coordinates are strings, whatever their type says
  const found: Vec3[] = []; const cursor = new Vec3(0, 0, 0)
  for (const { chunkX, chunkZ, column } of bot.world.getColumns()) {
    const { sections, minY = 0 } = column as any
    for (const [i, section] of sections.entries()) {
      if (!section) continue
      // since 1.18 a section of one block has no palette
      const palette: number[] | undefined = section.palette ?? (section.data?.value === undefined ? undefined : [section.data.value])
      if (palette && !palette.some(state => states.has(state))) continue
      const bottom = minY + i * 16
      for (let y = bottom; y < bottom + 16; y++) {
        for (let z = 0; z < 16; z++) {
          for (let x = 0; x < 16; x++) {
            if (states.has(column.getBlockStateId(cursor.set(x, y, z)))) found.push(new Vec3(Number(chunkX) * 16 + x, y, Number(chunkZ) * 16 + z))
          }
        }
      }
    }
  }
  return found
}

/** The other command blocks in the loaded chunks, the nearest first */
export const findOtherCommandBlocks = async (from: Vec3): Promise<ListedCommandBlock[]> => {
  const positions = findCommandBlocks().filter(position => !position.equals(from))
    .sort((a, b) => a.distanceTo(from) - b.distanceTo(from)).slice(0, MAX_LISTED)
  const answers = await queryBlockData(positions)
  return positions.map((position, i) => {
    const state = answers[i] && readCommandBlock(bot.blockAt(position), answers[i])
    return { position, relative: position.minus(from), command: state?.command, hasOutput: !!state?.output }
  })
}
