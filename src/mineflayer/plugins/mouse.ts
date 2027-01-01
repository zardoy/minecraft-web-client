import { createMouse } from 'mineflayer-mouse'
import { Bot } from 'mineflayer'
import { Block } from 'prismarine-block'
import { getThreeJsRendererMethods } from 'minecraft-renderer/src/three/threeJsMethods'
import { isGameActive, showModal } from '../../globalState'

import { playerState } from '../playerState'
import { sendVideoInteraction, videoCursorInteraction } from '../../customChannels'
import { isWindowFocused } from '../../core/windowFocus'

function cursorBlockDisplay (bot: Bot) {
  const updateCursorBlock = (data?: { block: Block }) => {
    if (!data?.block || bot.game.gameMode === 'spectator') {
      playerState.reactive.lookingAtBlock = undefined
      return
    }

    const { block } = data
    playerState.reactive.lookingAtBlock = {
      x: block.position.x,
      y: block.position.y,
      z: block.position.z,
      shapes: bot.mouse.getBlockCursorShapes(block).map(shape => {
        return bot.mouse.getDataFromShape(shape)
      })
    }
  }

  bot.on('highlightCursorBlock', updateCursorBlock)
  bot.on('game', () => {
    const block = bot.mouse.getCursorState().cursorBlock
    updateCursorBlock(block ? { block } : undefined)
  })

  bot.on('blockBreakProgressStage', (block, stage) => {
    const mergedShape = bot.mouse.getMergedCursorShape(block)
    playerState.reactive.diggingBlock = stage === null ? undefined : {
      x: block.position.x,
      y: block.position.y,
      z: block.position.z,
      stage,
      mergedShape: mergedShape ? bot.mouse.getDataFromShape(mergedShape) : undefined
    }
  })
}

export default (bot: Bot) => {
  bot.loadPlugin(createMouse({
    useMineflayerInteractMethods: false,
    preventVehicleInteraction: false,
    // vanilla mines in the air too (5x slower, which bot.digTime already applies; instant blocks like fire stay instant)
    allowInAirMining: true,
  }))

  releaseInactiveButtons(bot)
  cursorBlockDisplay(bot)

  otherListeners(bot)
}

const otherListeners = (bot: Bot) => {
  bot.on('startDigging', (block) => {
    customEvents.emit('digStart')
  })

  bot.on('goingToSleep', () => {
    showModal({ reactType: 'bed' })
  })

  bot.on('botArmSwingStart', (hand) => {
    getThreeJsRendererMethods()?.changeHandSwingingState(true, hand === 'left')
  })

  bot.on('botArmSwingEnd', (hand) => {
    getThreeJsRendererMethods()?.changeHandSwingingState(false, hand === 'left')
  })

  bot.on('startUsingItem', (item, slot, isOffhand, duration) => {
    customEvents.emit('activateItem', item, isOffhand ? 45 : bot.quickBarSlot, isOffhand)
    playerState.startUsingItem(item, isOffhand ? 1 : 0)
  })

  bot.on('stopUsingItem', (item, slot, isOffhand) => {
    playerState.stopUsingItem(item, isOffhand ? 1 : 0)
  })

  bot._client.on('entity_status', (data) => {
    if (data.entityId !== bot.entity?.id || data.entityStatus !== 9) return
    playerState.completeUse()
  })
}

/** `general.attackDestroy`: hit, mine */
export const setAttacking = (pressed: boolean) => {
  if (!pressed) bot.leftClickEnd()
  else if (canInteract(true)) bot.leftClickStart()
}

/** `general.interactPlace`: use the item, place, open */
export const setUsing = (pressed: boolean) => {
  if (!pressed) bot.rightClickEnd()
  else if (canInteract(false)) bot.rightClickStart()
}

const canInteract = (isAttack: boolean) => {
  if (!isGameActive(true)) return false
  getThreeJsRendererMethods()?.onPageInteraction()

  const videoInteraction = videoCursorInteraction()
  if (!videoInteraction) return true
  sendVideoInteraction(videoInteraction.id, videoInteraction.x, videoInteraction.y, isAttack)
  return false
}

const releaseInactiveButtons = (bot: Bot) => {
  bot.mouse.beforeUpdateChecks = () => {
    if (!isWindowFocused() || !isGameActive(true)) {
      // deactive all buttons
      bot.mouse.buttons.fill(false)
    }
  }
}
