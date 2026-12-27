import { useEffect, useRef, useState } from 'react'
import { useSnapshot, subscribe } from 'valtio'
import { contro } from '../controls'
import { gameAdditionalState, miscUiState } from '../globalState'
import { options } from '../optionsStorage'
import { getGameMap } from '../map/gameMap'
import { Camera, clear, drawPlayer, drawText, drawTiles, drawWaypoint } from '../map/draw'
import { listenGestures } from '../map/gestures'
import { currentWorld, isInWorld, newName, placeOf, Waypoint } from '../map/waypoints'
import Button from './Button'
import { withInjectableUi } from './extendableSystem'
import { pixelartIcons } from './PixelartIcon'
import WaypointEditor, { EditedWaypoint } from './WaypointEditor'
import { useIsModalActive } from './utilsApp'
import './Fullmap.css'

/** CSS pixels of a block */
const MIN_SCALE = 0.25
const MAX_SCALE = 16
const START_SCALE = 3
/** CSS pixels around a waypoint where a click still means it */
const NEAR = 14

const toggleFullMap = () => { void contro.emit('trigger', { command: 'ui.toggleMap' } as any) }

/** how far the map was zoomed the last time */
let lastScale = START_SCALE

/** The picture and what moves it. React does not render while it moves. */
const createView = (canvas: HTMLCanvasElement, coordinates: HTMLElement, edit: (waypoint: EditedWaypoint) => void) => {
  const map = getGameMap()
  const context = canvas.getContext('2d')!
  const camera: Camera = { x: bot.entity.position.x, z: bot.entity.position.z, scale: lastScale }
  let width = 0
  let height = 0
  let ratio = 1
  let frame = 0
  let mouse: { x: number, y: number } | undefined

  const blockAt = (x: number, y: number) => ({
    x: Math.floor(camera.x + (x - width / 2) / camera.scale),
    z: Math.floor(camera.z + (y - height / 2) / camera.scale)
  })
  const onScreen = ({ x, z }: { x: number, z: number }): [number, number] => [width / 2 + (x - camera.x) * camera.scale, height / 2 + (z - camera.z) * camera.scale]
  const waypointAt = (x: number, y: number) => {
    let nearest: Waypoint | undefined
    let distance = NEAR
    for (const waypoint of gameAdditionalState.warps) {
      if (!isInWorld(waypoint)) continue
      const [wx, wy] = onScreen(placeOf(waypoint))
      const d = Math.hypot(wx - x, wy - y)
      if (d < distance) [nearest, distance] = [waypoint, d]
    }
    return nearest
  }

  const draw = () => {
    frame = 0
    if (!bot?.entity) return
    clear(context, canvas.width, canvas.height)
    drawTiles(context, canvas.width, canvas.height, map.tiles, { ...camera, scale: camera.scale * ratio })
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    for (const waypoint of gameAdditionalState.warps) {
      if (!isInWorld(waypoint)) continue
      const [x, y] = onScreen(placeOf(waypoint))
      if (x < -100 || y < -100 || x > width + 100 || y > height + 100) continue
      drawWaypoint(context, waypoint, x, y, 6)
      drawText(context, waypoint.name, x, y - 17, 14)
    }
    const { position, yaw } = bot.entity
    drawPlayer(context, ...onScreen(position), -yaw, 9)

    const { x, z } = mouse ? blockAt(mouse.x, mouse.y) : blockAt(width / 2, height / 2)
    coordinates.textContent = `${x} ${map.tiles.heightAt(x, z) ?? '?'} ${z}`
  }
  const redraw = () => { frame ||= requestAnimationFrame(draw) }

  const load = () => {
    lastScale = camera.scale
    map.center = { x: camera.x, z: camera.z }
    const [w, h] = [width / 2 / camera.scale, height / 2 / camera.scale]
    void map.showSaved({ minX: camera.x - w, minZ: camera.z - h, maxX: camera.x + w, maxZ: camera.z + h })
  }
  const zoom = (factor: number, x = width / 2, y = height / 2) => {
    const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, camera.scale * factor))
    camera.x += (x - width / 2) * (1 / camera.scale - 1 / scale)
    camera.z += (y - height / 2) * (1 / camera.scale - 1 / scale)
    camera.scale = scale
    redraw()
  }
  const resize = () => {
    ratio = Math.min(devicePixelRatio, 2)
    width = canvas.clientWidth
    height = canvas.clientHeight
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    // it is empty now, waiting for the next frame would flicker
    draw()
    load()
  }

  const stopGestures = listenGestures(canvas, {
    pan (dx, dy) {
      camera.x -= dx / camera.scale
      camera.z -= dy / camera.scale
      redraw()
    },
    zoom,
    tap (x, y) {
      const waypoint = waypointAt(x, y)
      if (waypoint) edit({ waypoint: { ...waypoint }, before: waypoint.name })
    },
    press (x, y) {
      const waypoint = waypointAt(x, y)
      if (waypoint) {
        edit({ waypoint: { ...waypoint }, before: waypoint.name })
        return
      }
      const block = blockAt(x, y)
      const ground = map.heightAt(block.x, block.z)
      edit({
        waypoint: { name: newName(), ...block, y: ground === undefined ? Math.floor(bot.entity.position.y) : ground + 1, color: '#ff5555', disabled: false, world: currentWorld() },
        unknownGround: ground === undefined
      })
    },
    hover (position) {
      mouse = position
      redraw()
    },
    end: load
  })
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  const hide = map.show(redraw)
  const stopWaypoints = subscribe(gameAdditionalState, redraw)
  const currentBot = bot
  currentBot.on('move', redraw)
  return {
    zoom (factor: number) {
      zoom(factor)
      load()
    },
    toPlayer () {
      camera.x = bot.entity.position.x
      camera.z = bot.entity.position.z
      redraw()
      load()
    },
    stop () {
      cancelAnimationFrame(frame)
      stopGestures()
      observer.disconnect()
      hide()
      stopWaypoints()
      currentBot.off('move', redraw)
    }
  }
}

const FullmapBase = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const coordinatesRef = useRef<HTMLDivElement>(null)
  const view = useRef<ReturnType<typeof createView>>()
  const [edited, setEdited] = useState<EditedWaypoint>()
  const { waypointsInWorld } = useSnapshot(options)
  const { currentTouch } = useSnapshot(miscUiState)

  useEffect(() => {
    view.current = createView(canvasRef.current!, coordinatesRef.current!, setEdited)
    return () => view.current!.stop()
  }, [])

  return <div className='full-map'>
    <canvas ref={canvasRef} />
    <div className='full-map-ui'>
      <div className='full-map-text'>
        <div ref={coordinatesRef} />
        <div className='full-map-hint'>{currentTouch ? 'Hold to add a waypoint' : 'Right click to add a waypoint'}</div>
      </div>
      <div className='full-map-buttons'>
        <Button icon={pixelartIcons.close} title='Close' onClick={toggleFullMap} />
        <Button icon={pixelartIcons.plus} title='Zoom in' onClick={() => view.current?.zoom(1.5)} />
        <Button icon={pixelartIcons.minus} title='Zoom out' onClick={() => view.current?.zoom(1 / 1.5)} />
        <Button icon={pixelartIcons.gps} title='Go to your position' onClick={() => view.current?.toPlayer()} />
        <Button
          icon={waypointsInWorld ? pixelartIcons.eye : pixelartIcons['eye-closed']}
          title={waypointsInWorld ? 'Waypoints are shown in the world' : 'Waypoints are hidden in the world'}
          onClick={() => { options.waypointsInWorld = !options.waypointsInWorld }}
        />
      </div>
      {edited && <WaypointEditor key={edited.before ?? ''} edited={edited} close={() => setEdited(undefined)} closeMap={toggleFullMap} />}
    </div>
  </div>
}

const Fullmap = withInjectableUi(FullmapBase, 'fullmap')

export default () => {
  const opened = useIsModalActive('full-map')
  const { gameLoaded } = useSnapshot(miscUiState)
  return opened && gameLoaded ? <Fullmap /> : null
}
