import type { BossBar as BossBarTypeRaw } from 'mineflayer'
import MessageFormattedString from './MessageFormattedString'
import './BossBarOverlay.css'
import { withInjectableUi } from './extendableSystem'

const colors = ['pink', 'blue', 'red', 'green', 'yellow', 'purple', 'white']
const divs = [0, 6, 10, 12, 20]

export type BossBarType = BossBarTypeRaw & {
  // todo why not use public properties?
  title: string | Record<string, any> | null,
  _title: string | Record<string, any> | null,
  _color: string,
  _dividers: number,
  _health: number,
  lastUpdated: number
}

const BossBarOverlayBase = ({ bar }: { bar: BossBarType }) => {
  // Everything is derived while rendering (not copied into state by an effect): an effect makes the first paint of a bar
  // unstyled and empty, and with a changing React key that happened on every update, so the bar blinked.
  const title = bar._title ?? bar.title ?? {}
  const colorRow = colors.indexOf(bar._color) * 10
  const dividerRow = divs.indexOf(bar._dividers) * 10
  const width = `${bar._health * 100}%`
  const bossBarStyles = { backgroundPositionY: `-${colorRow}px` }
  const fillStyles = { width, backgroundPositionY: `-${colorRow + 5}px` }
  const div1Styles = { backgroundPositionY: `-${dividerRow + 70}px` }
  const div2Styles = { width, backgroundPositionY: `-${dividerRow + 75}px` }

  return (
    <div className="bossbar-container">
      <div className="bossbar-title"><MessageFormattedString message={title} /></div>
      <div className="bossbar" style={bossBarStyles}>
        <div className="fill" style={fillStyles} />
        <div className="fill" style={div1Styles} />
        <div className="fill" style={div2Styles} />
      </div>
    </div>
  )
}

export default withInjectableUi(BossBarOverlayBase, 'bossBarOverlay')
