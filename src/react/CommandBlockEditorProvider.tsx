import { useEffect, useState } from 'react'
import nbt from 'prismarine-nbt'
import { Vec3 } from 'vec3'
import { useSnapshot } from 'valtio'
import { versionToNumber } from 'minecraft-renderer/src/lib/utils'
import { commandBlockUpdate, readCommandBlock, type CommandBlockState } from '../commandBlock'
import { hideModal, isGameActive, showModal } from '../globalState'
import { options } from '../optionsStorage'
import { fetchServerCompletions } from './commandCompletions'
import CommandBlockEditor from './CommandBlockEditor'
import { useIsModalActive } from './utilsApp'

const MODAL = 'command-block'

export default () => {
  /** `id`: a new one for every click, so the window never keeps what was in it the last time */
  const [opened, setOpened] = useState<{ id: number, location: Vec3, state: CommandBlockState } | null>(null)
  const isModalActive = useIsModalActive(MODAL)
  const { autoRequestCompletions } = useSnapshot(options)

  useEffect(() => {
    // before 1.13 it is a plugin channel
    if (versionToNumber(bot.version) < versionToNumber('1.13')) return
    const client = bot._client
    // The server sends the data of a command block only after a click on it, and only to those who may change it
    const onData = ({ location, nbtData }: { location: { x: number, y: number, z: number }, nbtData?: any }) => {
      if (!isGameActive(true)) return
      const position = new Vec3(location.x, location.y, location.z); const block = bot.blockAt(position)
      const state = readCommandBlock(block, nbtData ? nbt.simplify(nbtData) : undefined)
      if (!state) return
      setOpened(last => ({ id: (last?.id ?? 0) + 1, location: position, state }))
      showModal({ reactType: MODAL })
    }
    client.on('tile_entity_data', onData)
    return () => {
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
    onCancel={close}
    onDone={(state) => {
      close()
      bot._client.write('update_command_block', { location, ...commandBlockUpdate(state) })
    }}
  />
}
