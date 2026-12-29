import { useEffect, useRef, useState } from 'react'
import { isMobile } from 'minecraft-renderer/src/lib/simpleUtils'
import { applyCompletion, completionAt, describeCommandBlock, MAX_COMMAND_LENGTH, type CommandBlockMode, type CommandBlockState } from '../commandBlock'
import { Segmented, Switch, type Choice } from './settings/SettingsControls'
import FlatButton from './ui/FlatButton'
import styles from './commandBlockEditor.module.css'

interface Props {
  initial: CommandBlockState
  /** shown next to the title */
  place?: string
  /** what may come after this text, it starts with a slash. Without a function there are no suggestions */
  fetchCompletions?: (text: string) => Promise<string[]>
  /** suggestions while typing, otherwise only with Tab */
  autoComplete?: boolean
  onDone: (state: CommandBlockState) => void
  onCancel: () => void
}

const MODES: Array<[value: CommandBlockMode, label: string]> = [['impulse', 'Impulse'], ['chain', 'Chain'], ['repeat', 'Repeat']]

const Row = ({ label, children }: { label: string, children: React.ReactNode }) => {
  return <div className={styles.row} role='group' aria-label={translate(label)}>
    <span className={styles.rowLabel}>{translate(label)}</span>
    <span className={styles.rowControl}>{children}</span>
  </div>
}

export default ({ initial, place, fetchCompletions, autoComplete = true, onDone, onCancel }: Props) => {
  const [state, setState] = useState(initial)
  const [completions, setCompletions] = useState<string[]>([])
  /** the one the arrow keys are on */
  const [active, setActive] = useState(-1)
  const input = useRef<HTMLTextAreaElement>(null!)
  const list = useRef<HTMLDivElement>(null)
  /** what the server has answered last, the words after it are filtered here */
  const answer = useRef<{ request: string, items: Promise<string[]> }>()

  useEffect(() => {
    // no screen keyboard over the window before anybody asked for it
    if (!isMobile()) input.current.focus()
    input.current.setSelectionRange(initial.command.length, initial.command.length)
  }, [])
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const change = (values: Partial<CommandBlockState>) => setState(old => ({ ...old, ...values }))
  const hideCompletions = () => {
    setCompletions([])
    setActive(-1)
  }

  const complete = async () => {
    const { value, selectionEnd } = input.current; const { request, word } = completionAt(value, selectionEnd)
    if (!fetchCompletions) return
    if (answer.current?.request !== request) answer.current = { request, items: fetchCompletions(request) }
    const items = await answer.current.items
    // typed on, or closed, while the server was thinking
    if (input.current?.value !== value || input.current.selectionEnd !== selectionEnd) return
    const fitting = [...new Set(items.map(item => (request === '/' ? item.replace(/^\//, '') : item)))].filter(item => item.toLowerCase().includes(word.toLowerCase()))
    // those that start with it first
    fitting.sort((a, b) => Number(b.startsWith(word)) - Number(a.startsWith(word)))
    setCompletions(fitting.length === 1 && fitting[0] === word ? [] : fitting.slice(0, 100))
    setActive(-1)
  }

  const accept = (item: string) => {
    const { command, cursor } = applyCompletion(input.current.value, input.current.selectionEnd, item)
    change({ command })
    hideCompletions()
    // after React has written the text
    requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.setSelectionRange(cursor, cursor)
    })
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      if (active === -1) onDone(state)
      else accept(completions[active])
    } else if (e.key === 'Tab' && !e.shiftKey && fetchCompletions) {
      e.preventDefault()
      if (completions.length) accept(completions[Math.max(0, active)])
      else void complete()
    } else if (completions.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setActive((active + (e.key === 'ArrowDown' ? 1 : active === -1 ? 0 : -1) + completions.length) % completions.length)
    } else if (completions.length && e.key === 'Escape') {
      // only the list, the next one closes the window
      e.stopPropagation()
      hideCompletions()
    }
  }

  return <>
    <div className='backdrop' />
    <div className={`fullscreen ${styles.root} command-block-screen`}>
      <div className={styles.panel} role='dialog' aria-modal aria-labelledby='command-block-title'>
        <div className={styles.header}>
          <span id='command-block-title'>{translate('Command Block')}</span>
          {place && <span className={styles.place}>{place}</span>}
        </div>

        <div className={styles.body}>
          <div className={styles.commandWrap}>
            <textarea
              ref={input}
              className={styles.command}
              aria-label={translate('Command')}
              placeholder='setblock ~ ~2 ~ stone'
              value={state.command}
              maxLength={MAX_COMMAND_LENGTH}
              autoComplete='off'
              autoCorrect='off'
              autoCapitalize='off'
              spellCheck={false}
              enterKeyHint='done'
              onChange={({ target }) => {
                // a command is one line
                change({ command: target.value.replaceAll(/[\n\r]+/g, ' ') })
                if (autoComplete) void complete()
                else hideCompletions()
              }}
              onKeyDown={onKeyDown}
              onBlur={hideCompletions}
            />
            {completions.length > 0 && <div ref={list} className={styles.completions} role='listbox'>
              {completions.map((item, i) => <div
                key={item}
                role='option'
                aria-selected={i === active}
                className={`${styles.completion} ${i === active ? styles.completionActive : ''}`}
                // the text keeps the focus
                onMouseDown={e => e.preventDefault()}
                onClick={() => accept(item)}
              >{item}
              </div>)}
            </div>}
          </div>

          <Row label='Type'>
            <Segmented choices={MODES as Choice[]} value={state.mode} onChange={mode => change({ mode: mode as CommandBlockMode })} />
          </Row>
          <Row label='Always active'>
            <Switch value={state.auto} onChange={auto => change({ auto })} title={translate('Always active')} />
          </Row>
          <Row label='Conditional'>
            <Switch value={state.conditional} onChange={conditional => change({ conditional })} title={translate('Conditional')} />
          </Row>
          <div className={styles.hint}>{translate(describeCommandBlock(state))}</div>

          <div className={styles.output}>
            <span className={styles.outputLabel}>{translate('Last output')}: </span>
            <span className={initial.output && !initial.success ? styles.failed : ''}>{initial.output || translate('nothing yet')}</span>
          </div>
        </div>

        <div className={styles.footer}>
          <FlatButton label='Cancel' className={styles.footerButton} onClick={onCancel} />
          <FlatButton label='Done' variant='primary' className={styles.footerButton} onClick={() => onDone(state)} />
        </div>
      </div>
    </div>
  </>
}
