type InputType = 'keyboard' | 'gamepad'
type Command = { keys?: ReadonlyArray<string | null>, gamepad?: ReadonlyArray<string | null> }
type Commands = Record<string, Record<string, Command | undefined> | undefined>
type Bind = { group: string, action: string, index: number, isDefault: boolean }
export type BindsMap = Record<InputType, Record<string, Bind[]>>

const props = { keyboard: 'keys', gamepad: 'gamepad' } as const

/** The keys or buttons an action really has: the ones the user set, otherwise the defaults */
export const getBindings = (commands: unknown, userConfig: unknown, group: string, action: string, type: InputType) => {
  const prop = props[type]
  return (userConfig as Commands | undefined)?.[group]?.[action]?.[prop] ?? (commands as Commands)[group]?.[action]?.[prop] ?? []
}

/** Every key and gamepad button in use, with the actions it is bound to */
export const getBindsMap = (commands: unknown, userConfig: unknown): BindsMap => {
  const map: BindsMap = { keyboard: {}, gamepad: {} }
  // custom commands of the user are not in the default commands until they are applied
  const custom = (userConfig as Commands | undefined)?.custom ?? {}
  for (const [group, actions] of Object.entries({ ...commands as Commands, custom })) {
    for (const action of Object.keys(actions ?? {})) {
      for (const type of ['keyboard', 'gamepad'] as const) {
        const defaults = getBindings(commands, undefined, group, action, type)
        for (const [index, binding] of getBindings(commands, userConfig, group, action, type).entries()) {
          if (!binding) continue
          map[type][binding] ??= []
          map[type][binding].push({ group, action, index, isDefault: defaults[index] === binding })
        }
      }
    }
  }
  return map
}

/** Other actions on the same key or button */
export const getConflicts = (map: BindsMap, type: InputType, binding: string, group: string, action: string) => {
  const binds = map[type][binding] ?? []
  // the default gamepad buttons are shared on purpose: one action in the game, another one in menus
  if (type === 'gamepad' && binds.every(bind => bind.isDefault)) return []
  const others = binds.filter(bind => bind.group !== group || bind.action !== action)
  return others.filter((bind, i) => others.findIndex(other => other.group === bind.group && other.action === bind.action) === i)
}
