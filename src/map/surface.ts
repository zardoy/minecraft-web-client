import { INVISIBLE } from './colors'

/** What the map shows of a chunk: the top block of its 256 columns, index z * 16 + x. */
export type Surface = {
  heights: Int16Array
  /** 0xRRGGBB, INVISIBLE where there is nothing */
  colors: Int32Array
}

/** Where to look for the surface. `color` is asked from top to bottom, x and z are 0 to 15. */
export type SurfaceSource = {
  minY: number
  /** y of the highest block that can be there */
  maxY: number
  /** all 16 blocks of this height range are air. y is a multiple of 16 */
  isSectionEmpty: (y: number) => boolean
  color: (x: number, y: number, z: number) => number
}

/** `underRoof`: the world has a ceiling (nether), the map shows the first floor below it */
export const findSurface = ({ minY, maxY, isSectionEmpty, color }: SurfaceSource, underRoof = false): Surface => {
  const heights = new Int16Array(256).fill(minY)
  const colors = new Int32Array(256).fill(INVISIBLE)
  const empty: boolean[] = []
  for (let y = minY; y <= maxY; y += 16) empty.push(isSectionEmpty(y))
  for (let i = 0; i < 256; i++) {
    const x = i & 15
    const z = i >> 4
    let roof = underRoof ? 'above' : 'passed'
    for (let y = maxY; y >= minY; y--) {
      const section = (y - minY) >> 4
      if (empty[section]) {
        if (roof === 'inside') roof = 'passed'
        y = minY + section * 16
        continue
      }
      const found = color(x, y, z)
      if (found === INVISIBLE) {
        if (roof === 'inside') roof = 'passed'
        continue
      }
      if (roof !== 'passed') {
        roof = 'inside'
        continue
      }
      heights[i] = y
      colors[i] = found
      break
    }
  }
  return { heights, colors }
}
