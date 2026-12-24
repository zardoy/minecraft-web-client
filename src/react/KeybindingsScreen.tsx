import { useState, useEffect, useMemo, useRef, createContext, useContext } from 'react'
import { UserOverridesConfig } from 'contro-max/build/types/store'
import { AllKeyCodes } from 'contro-max/build/types/keyCodes'
import { contro as controEx } from '../controls'
import { hideModal } from '../globalState'
import { captureBinding } from './captureBinding'
import { BindsMap, getBindsMap, getBindings, getConflicts } from './keybindingConflicts'
import PixelartIcon, { pixelartIcons } from './PixelartIcon'
import KeybindingsCustom, { CustomCommandsMap } from './KeybindingsCustom'
import { BindingActionsContext } from './KeybindingsScreenProvider'
import Button from './Button'
import FlatButton from './ui/FlatButton'
import Screen from './Screen'
import Keybinding from './Keybinding'
import styles from './KeybindingsScreen.module.css'

type HandleClick = (group: string, action: string, index: number, type: string | null) => void

export const Context = createContext({
  isPS: false as boolean | undefined,
  userConfig: controEx?.userConfig ?? {} as UserOverridesConfig | undefined,
  setUserConfig (config) { },
  handleClick: (() => { }) as HandleClick,
  bindsMap: { keyboard: {}, gamepad: {} } as BindsMap,
  /** inside the settings screen: flat buttons like the other settings rows */
  embedded: false
})

export default ({
  contro,
  isPS,
  embedded = false,
  filter = '',
}: {
  contro: typeof controEx,
  isPS?: boolean
  /** shown as a view of the settings screen (no own screen and Back button) */
  embedded?: boolean
  /** words to find in the action name, its group or a bound key */
  filter?: string
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const { commands } = contro.inputSchema
  const [userConfig, setUserConfig] = useState(contro.userConfig ?? {})
  /** the button that was clicked and waits for its new key */
  const [awaiting, setAwaiting] = useState(null as null | { group: string, action: string, index: number, type: 'keyboard' | 'gamepad' })
  const { updateBinds } = useContext(BindingActionsContext)
  const [customCommands, setCustomCommands] = useState<CustomCommandsMap>(userConfig.custom as CustomCommandsMap ?? {})

  const bindsMap = useMemo(() => getBindsMap(commands, userConfig), [commands, userConfig])

  const handleClick: HandleClick = (group, action, index, type) => {
    (document.activeElement as HTMLElement)?.blur()
    setAwaiting({ group, action, index, type: type as 'keyboard' | 'gamepad' })
  }

  const setBinding = ({ group, action, index, type }: NonNullable<typeof awaiting>, value: string) => {
    setUserConfig(prev => {
      const bindings = Array.from(getBindings(commands, prev, group, action, type), binding => binding ?? '')
      while (bindings.length < index) bindings.push('')
      bindings[index] = value
      return {
        ...prev,
        [group]: { ...prev[group], [action]: { ...prev[group]?.[action], [type === 'keyboard' ? 'keys' : 'gamepad']: bindings } }
      } as typeof prev
    })
  }

  const resetBinding = (group: string, command: string, inputType: string) => {
    if (!userConfig?.[group]?.[command]) return

    setUserConfig(prev => ({
      ...prev,
      [group]: { ...prev[group], [command]: { ...prev[group]?.[command], [inputType === 'keyboard' ? 'keys' : 'gamepad']: undefined } }
    } as typeof prev))
  }

  useEffect(() => {
    updateBinds(userConfig)
    setCustomCommands({ ...userConfig.custom as CustomCommandsMap })
  }, [userConfig])

  useEffect(() => {
    if (!awaiting) return
    const assign = (value: string) => {
      setBinding(awaiting, value)
      setAwaiting(null)
    }
    // Escape only cancels waiting, it must not also close the screen (the settings when embedded)
    const stopCapture = captureBinding({
      keyboard: awaiting.type === 'keyboard',
      onBinding: assign,
      onCancel: () => setAwaiting(null),
    })
    const onGamepadButton = (data: any) => {
      // the release belongs to the press that opened this
      if (awaiting.type !== 'gamepad' || !('button' in data) || !data.state) return
      // the button must not also trigger what it was bound to before
      contro.enabled = false
      void Promise.resolve().then(() => { contro.enabled = true })
      assign(data.button)
    }
    contro.on('pressedKeyOrButtonChanged', onGamepadButton)

    return () => {
      stopCapture()
      contro.off('pressedKeyOrButtonChanged', onGamepadButton)
    }
  }, [awaiting])

  const words = filter.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const actionMatches = (group: string, action: string, keys?: readonly string[], gamepad?: readonly string[]) => {
    if (words.length === 0) return true
    const custom = userConfig?.[group]?.[action]
    const text = `${group} ${parseActionName(action)} ${[...custom?.keys ?? keys ?? [], ...custom?.gamepad ?? gamepad ?? []].join(' ')}`.toLowerCase()
    return words.every(word => text.includes(word))
  }


  const UndoButton = embedded ? FlatButton : Button

  const groups = Object.entries(commands).map(([group, actions], index) => {
    if (group === 'custom') return null
    const shown = Object.entries(actions).filter(([action, { keys, gamepad }]) => actionMatches(group, action, keys, gamepad))
    if (shown.length === 0) return null
    return <div key={`group-container-${group}-${index}`} className={styles.group}>
      <div className={styles['group-category']}>{group}</div>
      {group === 'general' && !embedded ? (
        <div style={{
          color: 'rgba(255, 255, 255, 0.7)',
          fontSize: '6px',
          textAlign: 'center'
        }}
        >
          Note: Left, right and middle click keybindings are hardcoded and cannot be changed currently.
        </div>
      ) : null}
      {shown.map(([action, { keys, gamepad }]) => {
        return <div key={`action-container-${action}`} className={styles.actionBinds}>
          <div className={styles.actionName}>{parseActionName(action)}</div>

          <UndoButton
            onClick={() => resetBinding(group, action, 'keyboard')}
            style={{ opacity: userConfig?.[group]?.[action]?.keys?.length ? 1 : 0 }}
            className={styles['undo-keyboard']}
            icon={pixelartIcons.undo}
            title='Reset the keys to default'
          />

          {[0, 1].map((key, index) => <ButtonWithMatchesAlert
            key={`keyboard-${group}-${action}-${index}`}
            group={group}
            action={action}
            index={index}
            inputType="keyboard"
          />)}

          <UndoButton
            key={`keyboard-${group}-${action}`}
            onClick={() => resetBinding(group, action, 'gamepad')}
            style={{
              opacity: userConfig?.[group]?.[action]?.gamepad?.length ? 1 : 0,
              ...embedded ? {} : { width: '0px' }
            }}
            className={`${styles['undo-gamepad']} ${embedded ? '' : styles['margin-left']}`}
            icon={pixelartIcons.undo}
            title='Reset the gamepad button to default'
          />
          <ButtonWithMatchesAlert
            key={`gamepad-${group}-${action}`}
            group={group}
            action={action}
            index={0}
            inputType="gamepad"
          />
        </div>
      })}
    </div>
  })

  const context = {
    isPS,
    userConfig,
    setUserConfig,
    handleClick,
    bindsMap,
    embedded
  }

  if (embedded) {
    return <Context.Provider value={context}>
      {awaiting && <AwaitingInputOverlay embedded isGamepad={awaiting.type === 'gamepad'} onCancel={() => setAwaiting(null)} />}
      <div className={`${styles.container} ${styles.embedded}`} ref={containerRef}>
        <div className={styles.embeddedNote}>Left, right and middle click cannot be rebound for now.</div>
        <div className={styles.embeddedHeader}>
          <span>Action</span><span /><span>Key</span><span>Alt Key</span><span /><span>Gamepad</span>
        </div>
        {groups.some(Boolean) ? groups : <div className={styles.embeddedEmpty}>No keybindings match</div>}
        {words.length === 0 && <KeybindingsCustom
          customCommands={customCommands}
          resetBinding={resetBinding}
        />}
      </div>
    </Context.Provider>
  }

  return <Context.Provider value={context}>
    <Screen title="Keybindings" backdrop>
      {awaiting && <AwaitingInputOverlay isGamepad={awaiting.type === 'gamepad'} onCancel={() => setAwaiting(null)} />}
      <div
        className={styles.container}
        ref={containerRef}
      >
        <Button
          onClick={() => { hideModal() }}
          style={{ alignSelf: 'center' }}
        >Back
        </Button>

        {groups}

        <KeybindingsCustom
          customCommands={customCommands}
          resetBinding={resetBinding}
        />
      </div>
    </Screen>
  </Context.Provider>
}

export const ButtonWithMatchesAlert = ({ group, action, index, inputType }: {
  group: string
  action: string
  index: number
  inputType: 'keyboard' | 'gamepad'
}) => {
  const { isPS, userConfig, handleClick, bindsMap, embedded } = useContext(Context)
  const KeyButton = embedded ? FlatButton : Button
  const binding = getBindings(controEx.inputSchema.commands, userConfig, group, action, inputType)[index] ?? ''
  const usedBy = getConflicts(bindsMap, inputType, binding, group, action)
    .map(other => (other.group === 'custom' ? 'Custom command' : parseActionName(other.action))).join(', ')

  return <div className={styles['warning-container']}>
    <KeyButton
      onClick={() => handleClick(group, action, index, inputType)}
      className={styles.button}
    >
      <Keybinding type={inputType} val={binding as AllKeyCodes} isPS={isPS} />
    </KeyButton>
    {usedBy && <div id={`bind-warning-${group}-${action}-${inputType}-${index}`} className={styles['matched-bind-warning']} title={`Also used by: ${usedBy}`}>
      <PixelartIcon
        iconName="alert"
        width={5}
        styles={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          marginRight: '2px'
        }}
      />
      <div>{usedBy}</div>
    </div>}
  </div>
}

export const AwaitingInputOverlay = ({ isGamepad, embedded = false, onCancel }: { isGamepad: boolean, embedded?: boolean, onCancel: () => void }) => {
  const message = `${isGamepad ? 'Press the button on the gamepad ' : 'Press the key, side mouse button '}or ESC to cancel.`
  if (embedded) {
    return <div className={styles.awaiting} onClick={onCancel} onContextMenu={e => e.preventDefault()}>
      <div className={styles.awaitingPanel}>
        <span>{translate(message)}</span>
        <FlatButton label='Cancel' onClick={onCancel} />
      </div>
    </div>
  }
  return <div
    style={{
      position: 'fixed',
      inset: 0,
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      flexDirection: 'column',
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      color: 'white',
      fontSize: 20,
      zIndex: 10,
      textAlign: 'center',
    }}
    onClick={onCancel}
    onContextMenu={e => e.preventDefault()}
  >
    <div>{message}</div>
    <Button onClick={onCancel}>
      Cancel
    </Button>
  </div>
}

const parseActionName = (action: string) => {
  const parts = action.split(/(?=[A-Z])/)
  parts[0] = parts[0].charAt(0).toUpperCase() + parts[0].slice(1)
  return parts.join(' ')
}
