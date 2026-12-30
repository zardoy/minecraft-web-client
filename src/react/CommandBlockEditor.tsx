import { useEffect, useMemo, useRef, useState } from 'react'
import { isMobile } from 'minecraft-renderer/src/lib/simpleUtils'
import { applyCompletion, completionAt, describeCommandBlock, MAX_COMMAND_LENGTH, type CommandBlockMode, type CommandBlockState } from '../commandBlock/commandBlock'
import type { ListedCommandBlock } from '../commandBlock/commandBlockList'
import CommandField from './CommandField'
import CommandBlockList from './CommandBlockList'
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
  /** names of blocks, items and so on, they get their own colour */
  ids?: ReadonlySet<string>
  /** the other command blocks around. Without a function there is no button for them */
  findOthers?: () => Promise<ListedCommandBlock[]>
  onDone: (state: CommandBlockState) => void
  onCancel: () => void
}

const MODES: Array<[value: CommandBlockMode, label: string]> = [['impulse', 'Impulse'], ['chain', 'Chain'], ['repeat', 'Repeat']]

/** longer commands open over many lines */
const LONG_COMMAND = 50

const Row = ({ label, className = '', children }: { label: string, className?: string, children: React.ReactNode }) => {
  return <div className={`${styles.row} ${className}`} role='group' aria-label={translate(label)}>
    <span className={styles.rowLabel}>{translate(label)}</span>
    <span className={styles.rowControl}>{children}</span>
  </div>
}

export default ({ initial, place, fetchCompletions, autoComplete = true, ids, findOthers, onDone, onCancel }: Props) => {
  const [state, setState] = useState(initial)
  const [completions, setCompletions] = useState<string[]>([])
  /** the one the arrow keys are on */
  const [active, setActive] = useState(-1)
  const [wrapped, setWrapped] = useState(initial.command.length > LONG_COMMAND)
  const [listOpened, setListOpened] = useState(false)
  const [commands, setCommands] = useState<ReadonlySet<string>>()
  const input = useRef<HTMLTextAreaElement>(null!)
  const list = useRef<HTMLDivElement>(null)
  /** what the server has answered last, the words after it are filtered here */
  const answer = useRef<{ request: string, items: Promise<string[]> }>()
  const names = useMemo(() => ({ commands, ids }), [commands, ids])

  const ask = async (request: string) => {
    if (answer.current?.request !== request) answer.current = { request, items: fetchCompletions!(request) }
    return answer.current.items
  }

  useEffect(() => {
    // no screen keyboard over the window before anybody asked for it
    if (!isMobile()) input.current.focus()
    input.current.setSelectionRange(initial.command.length, initial.command.length)
    // the names of all commands, others are shown as wrong
    if (fetchCompletions) void ask('/').then(items => setCommands(new Set(items.map(item => item.replace(/^\//, '')))))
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
    const items = await ask(request)
    // typed on, went somewhere else, or closed, while the server was thinking
    if (input.current?.value !== value || input.current.selectionEnd !== selectionEnd || document.activeElement !== input.current) return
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
      if (completions.length) { accept(completions[Math.max(0, active)]) } else {
        // ask again: maybe the server did not answer the last time
        answer.current = undefined
        void complete()
      }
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
      <div className={`${styles.panel} ${listOpened ? styles.panelWide : ''}`} role='dialog' aria-modal aria-labelledby='command-block-title'>
        <div className={styles.header}>
          <span className={styles.title}>
            {findOthers && <FlatButton
              small
              icon={listOpened ? 'chevron-left' : 'list'}
              title={translate(listOpened ? 'Back' : 'Other command blocks')}
              aria-label={translate(listOpened ? 'Back' : 'Other command blocks')}
              onClick={() => setListOpened(!listOpened)}
            />}
            <span id='command-block-title'>{translate(listOpened ? 'Other command blocks' : 'Command Block')}</span>
          </span>
          {place && <span className={styles.place}>{place}</span>}
        </div>

        {/* only hidden: what was typed stays */}
        {listOpened && findOthers && <CommandBlockList find={findOthers} names={names} />}
        <div className={styles.body} hidden={listOpened}>
          <div className={styles.commandWrap}>
            <div className={styles.commandRow}>
              <CommandField
                ref={input}
                className={`${styles.command} ${wrapped ? styles.commandWrapped : ''}`}
                wrapped={wrapped}
                names={names}
                aria-label={translate('Command')}
                placeholder='setblock ~ ~2 ~ stone'
                value={state.command}
                maxLength={MAX_COMMAND_LENGTH}
                enterKeyHint='done'
                onChange={({ target }) => {
                  // a command is one line
                  change({ command: target.value.replaceAll(/[\n\r]+/g, ' ') })
                  hideCompletions()
                  if (autoComplete) void complete()
                }}
                onKeyDown={onKeyDown}
                onBlur={hideCompletions}
              />
              <FlatButton
                icon='text-wrap'
                className={wrapped ? styles.pressed : ''}
                title={translate(wrapped ? 'Show the command in one line' : 'Show the whole command')}
                aria-label={translate('Show the whole command')}
                aria-pressed={wrapped}
                // the text keeps the focus
                onMouseDown={e => e.preventDefault()}
                onClick={() => setWrapped(!wrapped)}
              />
            </div>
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

          <Row label='Type' className={styles.typeRow}>
            <Segmented choices={MODES as Choice[]} value={state.mode} onChange={mode => change({ mode: mode as CommandBlockMode })} />
          </Row>
          <Row label='Always active'>
            <Switch value={state.auto} onChange={auto => change({ auto })} title={translate('Always active')} />
          </Row>
          <Row label='Conditional'>
            <Switch value={state.conditional} onChange={conditional => change({ conditional })} title={translate('Conditional')} />
          </Row>
          <div className={styles.hint}>{translate(describeCommandBlock(state))}</div>

          <Row label='Last output'>
            <Switch value={state.trackOutput} onChange={trackOutput => change({ trackOutput })} title={translate('Last output')} />
          </Row>
          {state.trackOutput && <div className={`${styles.output} ${initial.output && !initial.success ? styles.failed : ''}`}>{initial.output || translate('Nothing yet')}</div>}
        </div>

        {!listOpened && <div className={styles.footer}>
          <FlatButton label='Cancel' className={styles.footerButton} onClick={onCancel} />
          <FlatButton label='Done' variant='primary' className={styles.footerButton} onClick={() => onDone(state)} />
        </div>}
      </div>
    </div>
  </>
}
