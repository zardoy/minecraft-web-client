import { useState } from 'react'
import { teleport } from '../map/teleport'
import { DEFAULT_COLOR, removeWaypoint, saveWaypoint, Waypoint } from '../map/waypoints'
import Button from './Button'
import Input from './Input'

export type EditedWaypoint = {
  waypoint: Waypoint
  /** its name when it exists already */
  before?: string
  /** the map does not know that place, y is only a guess */
  unknownGround?: boolean
}

export default ({ edited, close, closeMap }: { edited: EditedWaypoint, close: () => void, closeMap: () => void }) => {
  const { before } = edited
  const [waypoint, setWaypoint] = useState(edited.waypoint)
  const [yIsGuess, setYIsGuess] = useState(!!edited.unknownGround)
  const change = (part: Partial<Waypoint>) => { setWaypoint(old => ({ ...old, ...part })) }
  const name = waypoint.name.trim()
  const valid = name && [waypoint.x, waypoint.y, waypoint.z].every(Number.isFinite)

  const coordinate = (key: 'x' | 'y' | 'z') => <label>
    {key.toUpperCase()}
    <Input
      width={46}
      inputMode='text'
      defaultValue={Math.round(waypoint[key] * 100) / 100}
      onChange={({ target: { value } }) => {
        change({ [key]: value.trim() ? Number(value) : Number.NaN })
        if (key === 'y') setYIsGuess(false)
      }}
    />
  </label>

  return <div className='waypoint-editor' onClick={e => { if (e.target === e.currentTarget) close() }}>
    <form
      onSubmit={e => {
        e.preventDefault()
        if (!valid) return
        saveWaypoint({ ...waypoint, name }, before)
        close()
      }}
    >
      <div className='waypoint-editor-title'>{before === undefined ? 'New Waypoint' : 'Edit Waypoint'}</div>
      <div>
        <Input width={150} autoFocus placeholder='Name' defaultValue={waypoint.name} onFocus={e => e.target.select()} onChange={e => change({ name: e.target.value })} />
        <Input width={24} type='color' defaultValue={waypoint.color || DEFAULT_COLOR} onChange={e => change({ color: e.target.value })} />
      </div>
      <div>
        {coordinate('x')}
        {coordinate('y')}
        {coordinate('z')}
      </div>
      {yIsGuess && <div className='full-map-hint'>This place is not loaded yet: Y is your own height</div>}
      <label>
        <input type='checkbox' checked={!waypoint.disabled} onChange={e => change({ disabled: !e.target.checked })} />
        <span>Show in the world</span>
      </label>
      <div>
        <Button type='submit' disabled={!valid} style={{ width: 88 }}>Save</Button>
        <Button
          type='button'
          disabled={!valid}
          style={{ width: 88 }}
          onClick={() => {
            closeMap()
            teleport(waypoint.x, yIsGuess ? undefined : waypoint.y, waypoint.z)
          }}
        >Teleport
        </Button>
      </div>
      <div>
        {before !== undefined && <Button
          type='button'
          style={{ width: 88 }}
          onClick={() => {
            removeWaypoint(before)
            close()
          }}
        >Delete
        </Button>}
        <Button type='button' style={{ width: before === undefined ? 180 : 88 }} onClick={close}>Cancel</Button>
      </div>
    </form>
  </div>
}
