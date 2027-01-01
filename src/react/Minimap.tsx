import { useEffect, useRef } from 'react'
import { subscribe, useSnapshot } from 'valtio'
import { contro } from '../controls'
import { gameAdditionalState, miscUiState } from '../globalState'
import { options } from '../optionsStorage'
import { useAppScale } from '../scaleInterface'
import { getGameMap } from '../map/gameMap'
import { clear, drawPlayer, drawText, drawTiles, drawWaypoint } from '../map/draw'
import { isInWorld, placeOf } from '../map/waypoints'
import { useIsModalActive } from './utilsApp'

const SIZE = 80
/** blocks from the middle to the edge */
const RADIUS = 48

const Minimap = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const positionRef = useRef<HTMLDivElement>(null)
  const scale = useAppScale()

  useEffect(() => {
    const canvas = canvasRef.current!
    const pixels = Math.round(SIZE * scale * Math.min(devicePixelRatio, 2))
    canvas.width = pixels
    canvas.height = pixels
    const context = canvas.getContext('2d')!
    const middle = pixels / 2
    const unit = pixels / SIZE
    const blockSize = middle / RADIUS
    let drawn = ''
    let waypointsVersion = 0
    let shownPosition = ''

    const draw = () => {
      const { yaw, position } = bot.entity
      clear(context, pixels, pixels)
      context.translate(middle, middle)
      context.rotate(yaw)
      drawTiles(context, pixels, pixels, getGameMap().tiles, { x: position.x, z: position.z, scale: blockSize }, true)
      context.setTransform(1, 0, 0, 1, 0, 0)

      const sin = Math.sin(yaw)
      const cos = Math.cos(yaw)
      // the ones that are farther away stay at the edge
      const place = (dx: number, dz: number, edge: number): [number, number] => {
        const distance = Math.hypot(dx, dz) * blockSize
        const size = blockSize * (distance > edge ? edge / distance : 1)
        return [middle + (dx * cos - dz * sin) * size, middle + (dx * sin + dz * cos) * size]
      }
      for (const waypoint of gameAdditionalState.warps) {
        if (waypoint.disabled || !isInWorld(waypoint)) continue
        const { x, z } = placeOf(waypoint)
        drawWaypoint(context, waypoint, ...place(x - position.x, z - position.z, middle - 4 * unit), 2 * unit)
      }
      for (const [name, dx, dz] of [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]] as const) {
        drawText(context, name, ...place(dx * 1000, dz * 1000, middle - 5 * unit), 7 * unit)
      }
      drawPlayer(context, middle, middle, 0, 3.5 * unit)
    }

    let frame = requestAnimationFrame(function loop () {
      frame = requestAnimationFrame(loop)
      if (!bot?.entity) return
      const { yaw, position: { x, y, z } } = bot.entity
      // a move that is smaller than a pixel changes nothing
      const now = `${Math.round(x * blockSize)} ${Math.round(z * blockSize)} ${Math.round(yaw * middle)} ${getGameMap().version} ${waypointsVersion}`
      if (now !== drawn) {
        drawn = now
        draw()
      }
      const text = `${Math.floor(x)} ${Math.floor(y)} ${Math.floor(z)}`
      if (text !== shownPosition) {
        shownPosition = text
        positionRef.current!.textContent = text
      }
    })
    const stopWaypoints = subscribe(gameAdditionalState, () => { waypointsVersion++ })
    const hide = getGameMap().show(() => { })
    return () => {
      cancelAnimationFrame(frame)
      stopWaypoints()
      hide()
    }
  }, [scale])

  return <div
    className='minimap'
    style={{
      position: 'absolute',
      right: 0,
      top: 0,
      padding: '5px 5px 0 0',
      textAlign: 'center',
      zIndex: 7,
    }}
    onClick={() => { void contro.emit('trigger', { command: 'ui.toggleMap' } as any) }}
  >
    <canvas ref={canvasRef} style={{ display: 'block', width: SIZE, height: SIZE, borderRadius: '50%' }} />
    <div
      ref={positionRef}
      style={{
        fontSize: '0.5em',
        textShadow: '0.1em 0 black, 0 0.1em black, -0.1em 0 black, 0 -0.1em black, -0.1em -0.1em black, -0.1em 0.1em black, 0.1em -0.1em black, 0.1em 0.1em black'
      }}
    />
  </div>
}

export default () => {
  const { showMinimap } = useSnapshot(options)
  const { singleplayer, gameLoaded } = useSnapshot(miscUiState)
  // the full map covers it
  const fullMapOpened = useIsModalActive('full-map')
  if (!gameLoaded || fullMapOpened || showMinimap === 'never' || (showMinimap === 'singleplayer' && !singleplayer)) return null
  return <Minimap />
}
