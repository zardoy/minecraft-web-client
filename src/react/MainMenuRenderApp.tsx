import fs from 'fs'
import { motion, AnimatePresence } from 'framer-motion'
import { proxy, subscribe, useSnapshot } from 'valtio'
import { useEffect, useState } from 'react'
import { activeModalStack, miscUiState, openOptionsMenu, showModal } from '../globalState'
import { openGithub } from '../utils'
import { setLoadingScreenStatus } from '../appStatus'
import { openFilePicker, copyFilesAsync, mkdirRecursive, removeFileRecursiveAsync } from '../browserfs'
import { pickWorldDirectory } from '../worldDrop/droppedWorld'

import { hadModsActivated } from '../clientMods'
import MainMenu from './MainMenu'
import { withInjectableUi } from './extendableSystem'
import { knownNoLocalWorlds } from './SingleplayerProvider'

export const mainMenuState = proxy({
  /** the service worker saved this version */
  savedForOffline: false,
})

// todo clean
let disableAnimation = false
const MainMenuRenderAppBase = () => {
  const haveModals = useSnapshot(activeModalStack).length
  const { gameLoaded, fsReady, appConfig, singleplayerAvailable } = useSnapshot(miscUiState)
  const { state: hadModsActivatedState } = useSnapshot(hadModsActivated)

  const noDisplay = haveModals || gameLoaded || !fsReady || !hadModsActivatedState

  useEffect(() => {
    if (noDisplay && fsReady) disableAnimation = true
  }, [noDisplay])

  const [versionStatus, setVersionStatus] = useState('')
  const [versionTitle, setVersionTitle] = useState('')

  useEffect(() => {
    if (process.env.SINGLE_FILE_BUILD_MODE) {
      setVersionStatus('(single file build)')
    } else if (process.env.NODE_ENV === 'development') {
      setVersionStatus('(dev)')
    } else {
      fetch('./version.txt').then(async (f) => {
        if (f.status === 404) return
        const contents = await f.text()
        const isLatest = contents === process.env.BUILD_VERSION
        const upStatus = () => {
          setVersionStatus(`(${isLatest ? 'latest' : 'new version available'}${mainMenuState.savedForOffline ? ', Downloaded' : ''})`)
        }
        subscribe(mainMenuState, upStatus)
        upStatus()
        setVersionTitle(`Loaded: ${process.env.BUILD_VERSION}. Remote: ${contents}`)
      }, () => {
        setVersionStatus('(offline)')
      })
    }
  }, [])

  const mapsProviderUrl = appConfig?.mapsProvider && new URL(appConfig?.mapsProvider)
  if (mapsProviderUrl && location.origin !== 'https://mcraft.fun') {
    mapsProviderUrl.searchParams.set('to', location.href)
  }

  return (
    <AnimatePresence>
      {!noDisplay && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: disableAnimation ? 0 : 0.1,
            ease: 'easeInOut'
          }}
        >
          <MainMenu
            singleplayerAvailable={singleplayerAvailable}
            connectToServerAction={() => showModal({ reactType: 'serversList' })}
            singleplayerAction={async () => {
              // no worlds yet: straight to Create World (opening the list first and switching once it loaded empty flickered)
              if (knownNoLocalWorlds()) {
                showModal({ reactType: 'create-world' })
                return
              }
              showModal({ reactType: 'singleplayer' })
            }}
            githubAction={() => openGithub()}
            optionsAction={() => openOptionsMenu('main')}
            bottomRightLinks={process.env.MAIN_MENU_LINKS}
            openFileAction={e => {
              if (!!window.showDirectoryPicker && !e.shiftKey) {
                void pickWorldDirectory()
              } else {
                openFilePicker()
              }
            }}
            mapsProvider={mapsProviderUrl?.toString()}
            versionStatus={versionStatus}
            versionTitle={versionTitle}
            onVersionStatusClick={async () => {
              setVersionStatus('(reloading)')
              // the service worker loads the page from the network, so this is enough to get the new version
              window.location.reload()
            }}
            onVersionTextClick={async () => {
              openGithub(process.env.RELEASE_LINK)
            }}
            versionText={process.env.RELEASE_TAG}
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default withInjectableUi(MainMenuRenderAppBase, 'mainMenuProvider')
