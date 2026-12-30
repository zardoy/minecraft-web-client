export type CommandTokenType =
  /** name of a command, also after `execute … run` */
  | 'command'
  /** an option like `replace`, or a name */
  | 'word'
  /** a block, an item, an entity, `#tag` or anything with a namespace */
  | 'id'
  | 'coordinate'
  /** numbers, ranges, true and false */
  | 'number'
  | 'selector'
  | 'string'
  /** the left side in `[facing=up]` and `{Count:1b}` */
  | 'key'
  | 'punctuation'
  /** a message, it is not split up */
  | 'text'
  /** an unknown command, a bracket or quote without its partner */
  | 'error'

export interface CommandToken {
  type: CommandTokenType
  text: string
}

export interface CommandNames {
  /** all commands of the server, without a slash. Without them no command is an error */
  commands?: ReadonlySet<string>
  /** names of blocks, items and so on, without `minecraft:` */
  ids?: ReadonlySet<string>
}

/** arguments before the message, everything after them is text */
const MESSAGES: Record<string, number> = { say: 0, me: 0, teammsg: 0, tm: 0, msg: 1, tell: 1, w: 1, kick: 1, ban: 1, 'ban-ip': 1 }
/** after `run` comes another command */
const RUNS = new Set(['execute', 'return'])
const CLOSING: Record<string, string> = { '{': '}', '[': ']', '(': ')' }

const COORDINATE = /^[~^][+-]?\d*\.?\d*$/
const PLAIN_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/
// with a unit (10L, 5s, 1b) or a range (1..5, ..5)
const NUMBER = /^([+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?[a-z]?|-?\d+(\.\d+)?\.\.(-?\d+(\.\d+)?)?|\.\.-?\d+(\.\d+)?|true|false)$/i
const ID = /^(#[\w./:-]+|[\w.-]+:[\w./-]+)$/
const OPERATION = /^[%*+/<=>-]+$/

const wordType = (word: string, ids?: ReadonlySet<string>): CommandTokenType => {
  if (COORDINATE.test(word)) return 'coordinate'
  if (NUMBER.test(word)) return 'number'
  if (ID.test(word) || ids?.has(word)) return 'id'
  return OPERATION.test(word) ? 'punctuation' : 'word'
}

/** Splits a command into coloured parts. Their texts together are always the whole command. */
export const highlightCommand = (command: string, { commands, ids }: CommandNames = {}): CommandToken[] => {
  const tokens: CommandToken[] = []
  let at = 0
  /** adds the text from the last token to `end` */
  const add = (type: CommandTokenType, end: number) => {
    const token = { type, text: command.slice(at, end) }
    if (token.text) tokens.push(token)
    at = end
    return token
  }
  /** where the first of these characters is */
  const find = (stop: RegExp, from = at) => {
    const index = command.slice(from).search(stop)
    return index === -1 ? command.length : from + index
  }
  const spaces = () => add('text', find(/\S/))

  const string = (type: CommandTokenType = 'string') => {
    const quote = command[at]; let end = at + 1
    while (end < command.length && command[end] !== quote) end += command[end] === '\\' ? 2 : 1
    if (end < command.length) return add(type, end + 1)
    add('error', at + 1)
    return add(type, command.length)
  }

  /** `[…]` or `{…}` with everything inside */
  const data = () => {
    const open: CommandToken[] = []
    do {
      const char = command[at]; const inside = open.at(-1)?.text
      /** the word or string that ends there is the left side */
      const isKey = (end: number) => (inside === '{' ? /^\s*[:=]/ : /^\s*=/).test(command.slice(end, end + 20))
      if (/\s/.test(char)) { spaces() } else if (char in CLOSING) { open.push(add('punctuation', at + 1)) } else if (char === '}' || char === ']' || char === ')') {
        if (inside && CLOSING[inside] === char) {
          open.pop()
          add('punctuation', at + 1)
        } else { add('error', at + 1) }
      } else if (char === '"' || char === '\'') {
        const token = string()
        if (isKey(at)) token.type = 'key'
      } else if (/[!,:;=]/.test(char)) { add('punctuation', at + 1) } else if (/^@[a-z]/.test(command.slice(at, at + 2))) { add('selector', at + 2) } else {
        // in `{}` a colon ends the key, in `[]` it is a part of the name
        const end = find(inside === '{' ? /[\s!"'(),:;=[\]{}]/ : /[\s!"'(),;=[\]{}]/)
        add(isKey(end) ? 'key' : wordType(command.slice(at, end), ids), end)
      }
    } while (open.length && at < command.length)
    for (const token of open) token.type = 'error'
  }

  /** one argument: a word, a string, a selector, a block with its state and data, a path */
  const argument = () => {
    if (/^@[a-z]/.test(command.slice(at, at + 2))) add('selector', at + 2)
    while (at < command.length && !/\s/.test(command[at])) {
      const char = command[at]
      if (char === '"' || char === '\'') { string() } else if (char === '{' || char === '[') { data() } else {
        const end = find(/[\s"'[{]/)
        add(wordType(command.slice(at, end), ids), end)
      }
    }
  }

  const message = () => {
    while (at < command.length) {
      add('text', find(/@[aenprs]\b/))
      if (at < command.length) {
        add('selector', at + 2)
        if (command[at] === '[') data()
      }
    }
  }

  let more = true
  while (more) {
    more = false
    spaces()
    if (command[at] === '/') add('punctuation', at + 1)
    const end = find(/\s/); const name = command.slice(at, end).replace(/^minecraft:/, '')
    // it is not wrong yet while it is typed
    const known = !commands?.size || commands.has(name) || (end === command.length && [...commands].some(command => command.startsWith(name)))
    add(known ? 'command' : 'error', end)
    /** plain numbers and coordinates in a row */
    let places: CommandToken[] = []
    for (let index = 0; ; index++) {
      spaces()
      if (at >= command.length) break
      if (index >= (MESSAGES[name] ?? Infinity)) {
        message()
        break
      }
      const start = at; const first = tokens.length
      argument()
      const word = command.slice(start, at)
      if (COORDINATE.test(word) || PLAIN_NUMBER.test(word)) {
        places.push(tokens[first])
        // three of them are a place, but for /title they are times
        if (places.length === 3) {
          if (name !== 'title') for (const token of places) token.type = 'coordinate'
          places = []
        }
      } else { places = [] }
      if (word === 'run' && RUNS.has(name)) {
        more = true
        break
      }
    }
  }

  // neighbours of one colour are one piece
  const merged: CommandToken[] = []
  for (const token of tokens) {
    const last = merged.at(-1)
    if (last && (last.type === token.type || !token.text.trim())) last.text += token.text
    else merged.push({ ...token })
  }
  return merged
}
