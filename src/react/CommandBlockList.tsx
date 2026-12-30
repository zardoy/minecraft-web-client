import { useEffect, useState } from 'react'
import type { Vec3 } from 'vec3'
import { MAX_LISTED, type ListedCommandBlock } from '../commandBlock/commandBlockList'
import type { CommandNames } from '../commandBlock/commandHighlight'
import { ColoredCommand } from './CommandField'
import styles from './commandBlockList.module.css'

const numbers = ({ x, y, z }: Vec3) => [x, y, z].join(', ')

/** The other command blocks around, one line for each */
export default ({ find, names }: { find: () => Promise<ListedCommandBlock[]>, names?: CommandNames }) => {
  const [blocks, setBlocks] = useState<ListedCommandBlock[]>()

  useEffect(() => {
    let closed = false
    void find().then(found => {
      if (!closed) setBlocks(found)
    })
    return () => {
      closed = true
    }
  }, [])

  if (!blocks) return <div className={styles.note}>{translate('Loading...')}</div>
  if (!blocks.length) return <div className={styles.note}>{translate('There are no other command blocks in the loaded chunks')}</div>
  return <>
    <ul className={styles.list}>
      {blocks.map(({ position, relative, command, hasOutput }) => <li key={numbers(position)} className={styles.row}>
        <span>{`X: ${position.x}, Y: ${position.y}, Z: ${position.z}`}</span>
        <span className={styles.relative}>({numbers(relative)})</span>
        <span className={styles.command} title={command}>
          {command === undefined ? '?' : <>"<ColoredCommand command={command.slice(0, 200)} names={names} />"</>}
        </span>
        <span className={hasOutput ? styles.output : styles.relative}>{hasOutput ? 'X' : 'O'}</span>
      </li>)}
    </ul>
    <div className={styles.note}>
      {translate('In brackets: how far it is from this block. X: it has a last output, O: it has none')}
      {blocks.length === MAX_LISTED && `. ${translate('Only the nearest ones are shown')}`}
    </div>
  </>
}
