import { forwardRef, useMemo } from 'react'
import { highlightCommand, type CommandNames } from '../commandBlock/commandHighlight'
import styles from './commandField.module.css'

interface Props extends Omit<React.ComponentProps<'textarea'>, 'value' | 'ref'> {
  value: string
  names?: CommandNames
  /** the text goes over many lines, otherwise it is one line that scrolls */
  wrapped?: boolean
}

/** A command in colours: the parts of it, for a field and for lists */
export const ColoredCommand = ({ command, names }: { command: string, names?: CommandNames }) => {
  const tokens = useMemo(() => highlightCommand(command, names), [command, names])
  return <>{tokens.map(({ type, text }, i) => <span key={i} className={styles[type]}>{text}</span>)}</>
}

/** Text field for a command with colours. The field itself has no colour, the same text with colours lies below it and gives both their size, so they scroll as one. */
export default forwardRef<HTMLTextAreaElement, Props>(({ value, names, wrapped, className, ...props }, ref) => {
  return <div className={`${styles.field} ${wrapped ? styles.wrapped : ''} ${className ?? ''}`}>
    <div className={styles.layers}>
      <div className={styles.colors} aria-hidden>
        {value ? <ColoredCommand command={value} names={names} /> : props.placeholder}
      </div>
      <textarea
        ref={ref}
        autoComplete='off'
        autoCorrect='off'
        autoCapitalize='off'
        spellCheck={false}
        {...props}
        className={styles.input}
        value={value}
      />
    </div>
  </div>
})
