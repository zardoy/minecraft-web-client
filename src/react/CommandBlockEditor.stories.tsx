import type { Meta, StoryObj } from '@storybook/react'
import CommandBlockEditor from './CommandBlockEditor'

const meta: Meta<typeof CommandBlockEditor> = {
  component: CommandBlockEditor,
  args: {
    place: '12 64 -8',
    onDone: state => console.log('done', state),
    onCancel: () => console.log('cancel'),
    fetchCompletions: async text => (text === '/' ? ['/say', '/setblock', '/summon', '/fill'] : ['stone', 'stone_bricks', 'redstone_block', '~'])
  },
}

export default meta
type Story = StoryObj<typeof CommandBlockEditor>

const state = { command: '', mode: 'impulse', auto: false, conditional: false, output: '', success: false, trackOutput: true } as const

export const Empty: Story = { args: { initial: state } }
export const Failed: Story = {
  args: { initial: { ...state, command: 'setblock ~ ~2 ~ stoen', mode: 'repeat', auto: true, output: 'Unknown block "stoen"' } }
}
