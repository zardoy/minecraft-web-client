const mouseButtons = { attackDestroy: 'Mouse0', selectItem: 'Mouse1', interactPlace: 'Mouse2' }

/** Left, middle and right click used to work on top of the bound keys, so keybindings saved then do not have them: without this a changed key would replace the click */
export const addMouseButtons = <T extends Record<string, any>>(keybindings: T): T => {
  const general = { ...keybindings.general }
  for (const [action, button] of Object.entries(mouseButtons)) {
    const keys: string[] | undefined = general[action]?.keys
    if (keys) general[action] = { ...general[action], keys: [...keys.filter(Boolean), button] }
  }
  return keybindings.general ? { ...keybindings, general } : keybindings
}
