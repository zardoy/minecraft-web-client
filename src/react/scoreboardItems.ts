import type { ScoreboardItems } from './Scoreboard'

/** Fewer rows can just as well be real scores */
const MIN_NUMBERED_LINES = 3

/**
 * Servers that write text into the sidebar number the lines 15, 14, 13 ... 1 only to put them in order.
 * These numbers say nothing to the player. Rows that are all player names are real scores (kills 3, 2, 1).
 */
export const areLineNumbers = (items: ScoreboardItems) => {
  if (items.length < MIN_NUMBERED_LINES) return false
  const last = items.at(-1)!.value
  if (last !== 0 && last !== 1) return false
  if (items.some((item, i) => item.value !== last + items.length - 1 - i)) return false
  return items.some(item => !/^\w{1,16}$/.test(item.name))
}
