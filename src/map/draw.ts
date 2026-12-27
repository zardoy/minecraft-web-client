import type { Waypoint } from './waypoints'
import { MapTiles, TILE } from './tiles'

/** what is in the middle, in blocks, and how many pixels of the canvas a block has */
export type Camera = { x: number, z: number, scale: number }
type Context = CanvasRenderingContext2D

const BACKGROUND = '#1b1b1f'

/**
 * The edges of the tiles are whole pixels, and two tiles next to each other share theirs, so there is never a gap between them.
 * `rotated`: the context is turned, whole pixels do not help then and every tile goes on under the next ones.
 */
export const drawTiles = (context: Context, width: number, height: number, tiles: MapTiles, { x, z, scale }: Camera, rotated = false) => {
  context.imageSmoothingEnabled = scale < 1
  const reach = rotated ? Math.hypot(width, height) / 2 : 0
  const [halfWidth, halfHeight] = rotated ? [reach, reach] : [width / 2, height / 2]
  const left = rotated ? -x * scale : Math.round(width / 2 - x * scale)
  const top = rotated ? -z * scale : Math.round(height / 2 - z * scale)
  const [minX, minZ, maxX, maxZ] = rotated ? [-halfWidth, -halfHeight, halfWidth, halfHeight] : [0, 0, width, height]
  const edge = rotated ? (n: number) => n * TILE * scale : (n: number) => Math.round(n * TILE * scale)
  const over = rotated ? 1 : 0
  for (const tile of tiles.tiles.values()) {
    const x0 = left + edge(tile.x)
    const z0 = top + edge(tile.z)
    const x1 = left + edge(tile.x + 1)
    const z1 = top + edge(tile.z + 1)
    if (x1 < minX || z1 < minZ || x0 > maxX || z0 > maxZ) continue
    context.drawImage(tile.canvas, x0, z0, x1 - x0 + over, z1 - z0 + over)
  }
}

export const clear = (context: Context, width: number, height: number) => {
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.fillStyle = BACKGROUND
  context.fillRect(0, 0, width, height)
}

/** white with a black edge. `angle`: 0 looks up, clockwise */
export const drawPlayer = (context: Context, x: number, y: number, angle: number, size: number) => {
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  context.beginPath()
  context.moveTo(0, -size)
  context.lineTo(size * 0.75, size * 0.8)
  context.lineTo(0, size * 0.4)
  context.lineTo(-size * 0.75, size * 0.8)
  context.closePath()
  context.lineWidth = size / 3
  context.lineJoin = 'round'
  context.strokeStyle = '#000'
  context.stroke()
  context.fillStyle = '#fff'
  context.fill()
  context.restore()
}

export const drawText = (context: Context, text: string, x: number, y: number, size: number) => {
  context.font = `${size}px mojangles, minecraft, monospace`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.lineWidth = size / 4
  context.strokeStyle = '#000'
  context.strokeText(text, x, y)
  context.fillStyle = '#fff'
  context.fillText(text, x, y)
}

export const drawWaypoint = (context: Context, { color, disabled }: Pick<Waypoint, 'color' | 'disabled'>, x: number, y: number, radius: number) => {
  context.globalAlpha = disabled ? 0.5 : 1
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.lineWidth = radius * 0.6
  context.strokeStyle = '#000'
  context.stroke()
  context.fillStyle = color || '#d3d3d3'
  context.fill()
  context.globalAlpha = 1
}
