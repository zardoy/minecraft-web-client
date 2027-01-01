import type { Meta, StoryObj } from '@storybook/react'
import { Vec3 } from 'vec3'
import CommandBlockEditor from './CommandBlockEditor'

const meta: Meta<typeof CommandBlockEditor> = {
  component: CommandBlockEditor,
  args: {
    place: '12 64 -8',
    onDone: state => console.log('done', state),
    onCancel: () => console.log('cancel'),
    fetchCompletions: async text => (text === '/' ? ['/say', '/setblock', '/summon', '/fill'] : ['stone', 'stone_bricks', 'redstone_block', '~']),
    ids: new Set(['stone', 'stone_bricks', 'redstone_block', 'chest']),
    findOthers: async () => [
      { position: new Vec3(13, 64, -8), relative: new Vec3(1, 0, 0), command: '/say test', hasOutput: true },
      { position: new Vec3(12, 70, 0), relative: new Vec3(0, 6, 8), command: 'fill ~ ~1 ~ ~5 ~5 ~5 stone[lit=true] replace', hasOutput: false }
    ]
  },
}

export default meta
type Story = StoryObj<typeof CommandBlockEditor>

const state = { command: '', mode: 'impulse', auto: false, conditional: false, output: '', success: false, trackOutput: true } as const

export const Empty: Story = { args: { initial: state } }
export const Failed: Story = {
  args: { initial: { ...state, command: 'setblock ~ ~2 ~ stoen', mode: 'repeat', auto: true, output: 'Unknown block "stoen"' } }
}
export const Long: Story = {
  args: { initial: { ...state, command: `setblock ~ ~2 ~ chest[facing=north]{Items:[{Slot:0b,id:"minecraft:stone",Count:64b}],CustomName:'"Loot"'} replace` } }
}
