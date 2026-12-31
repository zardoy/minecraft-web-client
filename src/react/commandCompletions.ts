let last: Promise<unknown> = Promise.resolve()
let newest = 0

const request = async (text: string): Promise<string[]> => {
  try {
    const items: Array<string | { match: string }> = await bot.tabComplete(text, true, true)
    return items.map(item => (typeof item === 'string' ? item : item.match)).filter(Boolean)
  } catch {
    return []
  }
}

/**
 * What the server offers after this text (it starts with a slash), empty when it does not answer.
 * One request at a time: mineflayer takes the first answer for all that are waiting. Those that a newer one has overtaken before they were sent are left out.
 */
export const fetchServerCompletions = async (text: string): Promise<string[]> => {
  const id = ++newest
  const result = last.then(async () => (id === newest ? request(text) : []))
  last = result
  return result
}
