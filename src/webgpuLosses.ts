// Remembers when the graphics driver was reset under WebGPU (this browser only, not synced), so Auto does not start it again and again on a
// computer where it keeps crashing. One reset can happen to anyone (driver update, waking from sleep).
const STORAGE_KEY = 'webgpuLosses'
const DAY = 24 * 60 * 60 * 1000

/** Two within a day: WebGPU does not run here. For a week, then Auto tries it again. */
export const isWebgpuUnstable = (losses: number[], now: number) => {
  const [first, second] = losses.slice(-2)
  return second !== undefined && second - first < DAY && now - second < 7 * DAY
}

const read = (): number[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter(time => typeof time === 'number') : []
  } catch {
    return []
  }
}

export const rememberWebgpuLoss = () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...read(), Date.now()].slice(-2)))
}

export const forgetWebgpuLosses = () => localStorage.removeItem(STORAGE_KEY)

export const isWebgpuUnstableHere = () => isWebgpuUnstable(read(), Date.now())
