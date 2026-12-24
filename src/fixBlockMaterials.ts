/**
 * Since 1.20.5 minecraft-data lists the blocks that need a better pickaxe than a wooden one (ores, metal blocks, obsidian, ...) with the
 * material `incorrect_for_wooden_tool` instead of `mineable/pickaxe`. No pickaxe is fast on that material, so a stone pickaxe needed
 * 4.5 seconds for iron ore instead of 1.1. Every block with such a material is a pickaxe block.
 */
export const fixBlockMaterials = (mcData: { blocksArray: Array<{ material?: string }> }) => {
  for (const block of mcData.blocksArray) {
    if (block.material?.startsWith('incorrect_for_')) block.material = 'mineable/pickaxe'
  }
}
