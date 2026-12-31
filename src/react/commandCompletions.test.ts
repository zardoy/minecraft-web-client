import { afterEach, expect, test } from 'vitest'
import { fetchServerCompletions } from './commandCompletions'

afterEach(() => { delete (globalThis as any).bot })

test('every text gets its own answer, also when typing is faster than the server', async () => {
  const asked: string[] = []
  // like mineflayer: the first answer that comes is for everybody who waits
  let waiting: Array<(items: any) => void> = []
  ;(globalThis as any).bot = {
    async tabComplete (text: string) {
      asked.push(text)
      setTimeout(() => {
        for (const resolve of waiting) resolve([{ match: `for ${text}` }, { match: '' }])
        waiting = []
      }, 5)
      return new Promise(resolve => { waiting.push(resolve) })
    }
  }
  const answers = [fetchServerCompletions('/')]
  await new Promise(resolve => { setTimeout(resolve, 1) })
  answers.push(fetchServerCompletions('/a '), fetchServerCompletions('/a b '))
  const [first, second, third] = await Promise.all(answers)
  expect(first).toEqual(['for /'])
  expect(second).toEqual([])
  expect(third).toEqual(['for /a b '])
  expect(asked).toEqual(['/', '/a b '])
})

test('a server that does not answer does not stop the next one', async () => {
  let fail = true
  ;(globalThis as any).bot = { async tabComplete () { if (fail) throw new Error('timeout'); return ['x'] } }
  expect(await fetchServerCompletions('/')).toEqual([])
  fail = false
  expect(await fetchServerCompletions('/')).toEqual(['x'])
})
