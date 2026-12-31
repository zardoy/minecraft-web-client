import { motion, AnimatePresence } from 'framer-motion'
import { proxy, useSnapshot } from 'valtio'
import PixelartIcon from './PixelartIcon'
import { useUsingTouch } from './utilsApp'
import styles from './MiniNotification.module.css'

const SHOWN_MS = 4000

const state = proxy({ message: '', icon: '', open: false })
let hideTimer: ReturnType<typeof setTimeout> | undefined

/** A short hint in the top left corner, apart from the other notifications: neither replaces the other. */
export const showMiniNotification = (message: string, icon: string) => {
  Object.assign(state, { message, icon, open: true })
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => { state.open = false }, SHOWN_MS)
}

export default () => {
  const { message, icon, open } = useSnapshot(state)
  const isUsingTouch = useUsingTouch()
  return <AnimatePresence>
    {open && <motion.div
      className={`${styles.root} ${isUsingTouch ? styles.belowCornerButtons : ''}`}
      initial={{ x: '-110%' }}
      animate={{ x: 0 }}
      exit={{ x: '-110%' }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
    >
      <PixelartIcon iconName={icon} className={styles.icon} />
      <div className={styles.text}>{translate(message)}</div>
    </motion.div>}
  </AnimatePresence>
}
