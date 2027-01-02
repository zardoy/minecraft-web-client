/** Keeps the last console warnings and errors for the copied log. Uncaught errors are collected in ../bugReport.ts. */
import { errorText } from '../bugReport'

const MAX_CONSOLE = 40
const recentConsole: string[] = []

// not in development: wrapping the console hides the real source line of every warning in devtools
if (process.env.NODE_ENV === 'production') {
  for (const level of ['warn', 'error'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      original(...args)
      const text = args.map(arg => (typeof arg === 'string' ? arg : errorText(arg))).join(' ').replaceAll(/\s+/g, ' ').slice(0, 300)
      if (recentConsole.at(-1)?.endsWith(text)) return
      recentConsole.push(`[${new Date().toISOString().slice(11, 19)}] ${level}: ${text}`)
      if (recentConsole.length > MAX_CONSOLE) recentConsole.shift()
    }
  }
}

export const getRecentConsole = () => [...recentConsole]
