import { proxy, useSnapshot } from 'valtio'
import { hideModal, showModal } from '../globalState'
import { offscreenRendererLimits } from '../offscreenRenderer'
import { currentDeviceInfo } from '../worldgen/lowMemoryDevice'
import Button from './Button'
import Screen from './Screen'
import { useIsModalActive } from './utilsApp'

const state = proxy({
  limits: [] as string[],
  confirm () {}
})

/** Asked before the player switches to a renderer that runs in a worker. */
export const showOffscreenRendererWarning = (rendererId: string, confirm: () => void) => {
  state.limits = offscreenRendererLimits(rendererId, currentDeviceInfo())
  state.confirm = confirm
  showModal({ reactType: 'offscreen-renderer-warning' })
}

export default () => {
  const isActive = useIsModalActive('offscreen-renderer-warning')
  const { limits, confirm } = useSnapshot(state)
  if (!isActive) return null

  const close = () => hideModal({ reactType: 'offscreen-renderer-warning' })
  return <Screen
    title='Offscreen is experimental'
    backdrop='dirt'
    className='small-content'
    titleMarginTop={0}
  >
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, margin: '0 auto 6px', maxWidth: 'min(270px, 92vw)', fontSize: 8, overflowWrap: 'anywhere' }}>
      <div>Menus and controls can feel smoother. What you give up for now:</div>
      <ul style={{ margin: 0, paddingLeft: 12, listStyle: 'disc', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {limits.map(limit => <li key={limit}>{limit}</li>)}
      </ul>
    </div>
    <Button
      autoFocus
      onClick={() => {
        close()
        confirm()
      }}
    >Use offscreen</Button>
    <Button label='Cancel' onClick={close} />
  </Screen>
}
