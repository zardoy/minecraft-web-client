import './Scoreboard.css'
import MessageFormattedString from './MessageFormattedString'
import { reactKeyForMessage } from './utils'
import { withInjectableUi } from './extendableSystem'
import { areLineNumbers } from './scoreboardItems'

export type ScoreboardItems = Array<{ name: string, value: number, displayName?: any }>

type ScoreboardProps = {
  title: string,
  items: ScoreboardItems,
  open: boolean
  /** Smaller text: the touch buttons need the space too */
  touch?: boolean
  style?: React.CSSProperties
}

const ScoreboardBase = ({ title, items, open, touch, style }: ScoreboardProps) => {
  if (!open) return null
  const showValues = !areLineNumbers(items)

  return (
    <div className={`scoreboard-container ${touch ? 'touch' : ''}`} style={style}>
      <div className='scoreboard-title'>
        <MessageFormattedString message={title} />
      </div>
      {
        items.map((item) => {
          const message = item.displayName ?? item.name
          return <div key={reactKeyForMessage(message) + '_' + item.value} className='item-container'>
            <div className='item-name'>
              <MessageFormattedString message={message} />
            </div>
            {showValues && <div className='item-value'>
              {item.value}
            </div>}
          </div>
        })
      }
    </div>
  )
}

export default withInjectableUi(ScoreboardBase, 'scoreboard')
