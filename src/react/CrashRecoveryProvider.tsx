import { proxy, useSnapshot } from 'valtio'
import { hideModal, showModal } from '../globalState'
import type { CrashedSession } from '../tabCrashGuard'
import Button from './Button'
import Screen from './Screen'
import { useIsModalActive } from './utilsApp'

const state = proxy({
  session: {} as CrashedSession,
  reconnect: undefined as undefined | (() => void)
})

/** Shown on page load after the browser killed the page in the middle of a game. Without `reconnect` the world is gone. */
export const showCrashRecovery = (session: CrashedSession, reconnect: (() => void) | undefined) => {
  state.session = session
  state.reconnect = reconnect
  showModal({ reactType: 'crash-recovery' })
}

export default () => {
  const isActive = useIsModalActive('crash-recovery')
  const { session: { connect, savePath, chatDraft, renderDistance }, reconnect } = useSnapshot(state)
  if (!isActive) return null

  const world = connect?.server ?? savePath?.split('/').at(-1)
  const close = () => hideModal({ reactType: 'crash-recovery' })
  return <Screen
    title='The browser closed the game'
    backdrop='dirt'
    className='small-content'
  >
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10, fontSize: 10, textAlign: 'center', overflowWrap: 'anywhere' }}>
      <div>{renderDistance
        ? `It probably ran out of memory. Render distance lowered from ${renderDistance.from} to ${renderDistance.to}, you can change it in the settings.`
        : 'It may have run out of memory.'}</div>
      {world && <div>You were in: {world}</div>}
      {reconnect && chatDraft && <div>Your unsent message will be in the chat: <span className='text-select'>{chatDraft}</span></div>}
    </div>
    {reconnect && <Button
      autoFocus
      onClick={() => {
        close()
        reconnect()
      }}
    ><b>Reconnect</b></Button>}
    <Button label='Main menu' onClick={close} />
  </Screen>
}
