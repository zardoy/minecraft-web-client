import { useEffect, useState } from 'react'
import { subscribeKey } from 'valtio/utils'
import { PlayerModelCanvas } from '../OverlayModelViewer'
import { findSkinUrl, getKnownSkinUrl, loadSkin } from '../playerSkins'

/** ms until Steve is shown while the skin is still looked up */
const LONGEST_WAIT = 2000

const getOwnSkin = () => appViewer.playerState.reactive.playerSkin || getKnownSkinUrl(bot.username)

/** Finds and loads the own skin before the inventory is opened */
export const preloadOwnSkin = async () => {
  await loadSkin(getOwnSkin() ?? await findSkinUrl(bot.username))
}

/** The own player: with the skin that the server sent, otherwise with the one that belongs to the name. Nothing is shown until it is known, so it does not start as Steve. */
export function PlayerModelViewer ({ width, height }: { width: number; height: number }) {
  const [skinUrl, setSkinUrl] = useState(getOwnSkin)

  useEffect(() => {
    let closed = false
    const { reactive } = appViewer.playerState
    // a new skin while the inventory is open
    const unsubscribe = subscribeKey(reactive, 'playerSkin', (skin) => {
      if (skin) setSkinUrl(skin)
    })
    const timer = setTimeout(() => setSkinUrl(url => url ?? ''), LONGEST_WAIT)
    if (skinUrl === undefined) {
      void findSkinUrl(bot.username).then(url => {
        if (!closed && !reactive.playerSkin) setSkinUrl(url)
      })
    }
    return () => {
      closed = true
      clearTimeout(timer)
      unsubscribe()
    }
  }, [])

  return <PlayerModelCanvas width={width} height={height} skinUrl={skinUrl} followCursor />
}
