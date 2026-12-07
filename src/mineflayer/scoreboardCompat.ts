/**
 * Scoreboard rows on 1.20.3+ servers. The score packet lost its `action` field there (a row is set by sending it and removed
 * with the new `reset_score` packet), but mineflayer only stores rows of packets with `action === 0`, so no row ever showed.
 * Packets that still carry an action (older versions) are left to mineflayer.
 */
customEvents.on('mineflayerBotCreated', () => {
  bot._client.on('scoreboard_score', (packet: { action?: number, scoreName: string, itemName: string, value: number }) => {
    if (packet.action !== undefined) return
    const scoreboard = bot.scoreboards[packet.scoreName]
    if (!scoreboard) return
    const updated = scoreboard.add(packet.itemName, packet.value)
    bot.emit('scoreUpdated', scoreboard, updated as any)
  })

  bot._client.on('reset_score' as any, (packet: { entity_name: string, objective_name?: string }) => {
    for (const scoreboard of Object.values(bot.scoreboards)) {
      if (packet.objective_name && scoreboard.name !== packet.objective_name) continue
      if (!(packet.entity_name in scoreboard.itemsMap)) continue
      const removed = scoreboard.remove(packet.entity_name)
      bot.emit('scoreRemoved', scoreboard, removed as any)
    }
  })
})
