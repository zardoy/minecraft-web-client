type Component = { type: string, data?: any }

const dataOf = (components: readonly Component[], type: string) => components.find(component => component.type === type)?.data

/**
 * Enchantments and maximum durability of an item with components (1.20.5+). prismarine-item returns the enchantment component as it is on
 * the wire (ids inside an object, nothing for enchanted books) and knows only the default durability of the item type.
 */
export const readItemComponents = (components: readonly Component[], enchantmentNames: Record<number, { name: string } | undefined>) => {
  const enchantments = ['enchantments', 'stored_enchantments'].flatMap(type => {
    const data = dataOf(components, type)
    const entries: Array<{ id: number, level: number }> = Array.isArray(data) ? data : data?.enchantments ?? []
    return entries.map(({ id, level }) => ({ name: enchantmentNames[id]?.name ?? `enchantment ${id}`, level }))
  })
  const maxDamage = dataOf(components, 'max_damage')
  return {
    enchantments,
    maxDurability: typeof maxDamage === 'number' ? maxDamage : undefined,
  }
}
