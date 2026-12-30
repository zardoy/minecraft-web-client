import { messageToString } from '../chatUtils'

/** impulse: once for each redstone signal, chain: after the block that points at it, repeat: every tick */
export type CommandBlockMode = 'impulse' | 'chain' | 'repeat'

export interface CommandBlockState {
  command: string
  mode: CommandBlockMode
  /** needs no redstone */
  auto: boolean
  conditional: boolean
  /** what the last command has said, plain text */
  output: string
  /** the last command did what it should */
  success: boolean
  trackOutput: boolean
}

export const MAX_COMMAND_LENGTH = 32_500

const BLOCK_MODES: Record<string, CommandBlockMode> = { command_block: 'impulse', chain_command_block: 'chain', repeating_command_block: 'repeat' }
/** `mode` of the packet */
const MODE_IDS: Record<CommandBlockMode, number> = { chain: 0, repeat: 1, impulse: 2 }

/** the saved text component: JSON, a plain string, or data since 1.21.5 */
const outputToText = (output: any): string => {
  if (typeof output === 'string') {
    try {
      const parsed = JSON.parse(output)
      return typeof parsed === 'object' && parsed ? messageToString(parsed) : typeof parsed === 'string' ? parsed : output
    } catch {
      return output
    }
  }
  return output && typeof output === 'object' ? messageToString(output) : ''
}

/** Nothing when the block is not a command block. `data`: its simplified block entity */
export const readCommandBlock = (block: { name: string, getProperties: () => Record<string, unknown> } | null, data: Record<string, any> = {}): CommandBlockState | undefined => {
  const mode = block && BLOCK_MODES[block.name]
  if (!mode) return
  return {
    command: String(data.Command ?? ''),
    mode,
    auto: !!data.auto,
    conditional: String(block.getProperties().conditional) === 'true',
    output: outputToText(data.LastOutput),
    success: !!data.SuccessCount,
    trackOutput: data.TrackOutput === undefined || !!data.TrackOutput
  }
}

/** `update_command_block` without the location */
export const commandBlockUpdate = ({ command, mode, auto, conditional, trackOutput }: CommandBlockState) => ({
  command: command.slice(0, MAX_COMMAND_LENGTH),
  mode: MODE_IDS[mode],
  flags: (trackOutput ? 1 : 0) | (conditional ? 2 : 0) | (auto ? 4 : 0)
})

export const describeCommandBlock = ({ mode, auto, conditional }: Pick<CommandBlockState, 'mode' | 'auto' | 'conditional'>) => {
  const when = {
    impulse: auto ? 'Runs once when you turn on Always active' : 'Runs once each time it gets redstone power',
    chain: auto ? 'Runs after the command block that points at it' : 'Runs after the command block that points at it, while it has redstone power',
    repeat: auto ? 'Runs 20 times per second' : 'Runs 20 times per second while it has redstone power',
  }[mode]
  return conditional ? `${when}. Only if the command block behind it succeeded` : when
}

/** What to ask the server for at the cursor, like the chat does: everything before the word, the word itself is filtered here. The slash is optional in a command block. */
export const completionAt = (command: string, cursor: number) => {
  const before = command.slice(0, cursor); const start = before.lastIndexOf(' ') + 1; const slash = before.startsWith('/') ? '' : '/'
  // the name of the command: the server lists all of them for a slash
  const first = start === 0
  return { request: first ? '/' : slash + before.slice(0, start), word: first ? before.replace(/^\//, '') : before.slice(start), start: first && !slash ? 1 : start }
}

/** puts the completion in place of the word at the cursor */
export const applyCompletion = (command: string, cursor: number, item: string) => {
  const { start } = completionAt(command, cursor); const end = command.indexOf(' ', cursor)
  const text = command.slice(0, start) + item
  return { command: text + (end === -1 ? '' : command.slice(end)), cursor: text.length }
}
