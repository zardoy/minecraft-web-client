import { useEffect, useMemo, useState } from 'react'
import nbt from 'prismarine-nbt'
import { Vec3 } from 'vec3'
import { useSnapshot } from 'valtio'
import { versionToNumber } from 'minecraft-renderer/src/lib/utils'
import { commandBlockUpdate, readCommandBlock, type CommandBlockState } from '../commandBlock/commandBlock'
import { findOtherCommandBlocks } from '../commandBlock/commandBlockList'
import { hideModal, isGameActive, showModal } from '../globalState'
import { options } from '../optionsStorage'
import { fetchServerCompletions } from './commandCompletions'
import CommandBlockEditor from './CommandBlockEditor'
import { useIsModalActive } from './utilsApp'

const MODAL = 'command-block'
/** ms the server has to answer a click */
const ANSWER_TIME = 5000

/** everything a command can name, like minecraft:stone */
const gameIds = () => {
  const { blocksByName, itemsByName, entitiesByName, enchantmentsByName, effectsByName } = loadedData
  return new Set([
    ...[blocksByName, itemsByName, entitiesByName, enchantmentsByName].flatMap(byName => Object.keys(byName ?? {})),
    // FireResistance
    ...Object.keys(effectsByName ?? {}).map(name => name.replaceAll(/(?<=[a-z])(?=[A-Z])/g, '_').toLowerCase()),
  ])
}

export default () => {
  /** `id`: a new one for every click, so the window never keeps what was in it the last time */
  const [opened, setOpened] = useState<{ id: number, location: Vec3, state: CommandBlockState } | null>(null)
  const isModalActive = useIsModalActive(MODAL)
  const { autoRequestCompletions } = useSnapshot(options)
  const ids = useMemo(() => (opened ? gameIds() : undefined), [!opened])

  useEffect(() => {
    // before 1.13 it is a plugin channel
    if (versionToNumber(bot.version) < versionToNumber('1.13')) return
    const client = bot._client
    let clicked: { location: Vec3, time: number } | undefined
    const onWrite = (name: string, params: any) => {
      if (name === 'block_place') clicked = { location: new Vec3(params.location.x, params.location.y, params.location.z), time: Date.now() }
    }
    // The server answers a click on a command block with its data, but only to those who may change it. Data that comes without a click (with a chunk) opens nothing
    const onData = ({ location, nbtData }: { location: { x: number, y: number, z: number }, nbtData?: any }) => {
      const position = new Vec3(location.x, location.y, location.z)
      if (!clicked?.location.equals(position) || Date.now() - clicked.time > ANSWER_TIME || !isGameActive(true)) return
      const state = readCommandBlock(bot.blockAt(position), nbtData ? nbt.simplify(nbtData) : undefined)
      if (!state) return
      clicked = undefined
      setOpened(last => ({ id: (last?.id ?? 0) + 1, location: position, state }))
      showModal({ reactType: MODAL })
    }
    client.on('writePacket' as any, onWrite)
    client.on('tile_entity_data', onData)
    return () => {
      client.off('writePacket' as any, onWrite)
      client.off('tile_entity_data', onData)
    }
  }, [])

  if (!isModalActive || !opened) return null
  const { id, location, state } = opened
  const close = () => hideModal({ reactType: MODAL })
  return <CommandBlockEditor
    key={id}
    initial={state}
    place={`${location.x} ${location.y} ${location.z}`}
    fetchCompletions={fetchServerCompletions}
    autoComplete={autoRequestCompletions}
    ids={ids}
    findOthers={async () => findOtherCommandBlocks(location)}
    onCancel={close}
    onDone={(state) => {
      close()
      // not bot.setCommandBlock: it needs bot.player, which singleplayer does not have
      bot._client.write('update_command_block', { location, ...commandBlockUpdate(state) })
    }}
  />
}
