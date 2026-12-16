import { mapDownloader } from 'mineflayer-item-map-downloader'
import { setImageConverter, mapToImage } from 'mineflayer-item-map-downloader/lib/util'
import { getThreeJsRendererMethods } from 'minecraft-renderer/src/three/threeJsMethods'
import { mergePixels, type MapPatch } from './mapPixels'

setImageConverter((buf: Uint8Array) => {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  canvas.width = 128
  canvas.height = 128
  const imageData = ctx.createImageData(canvas.width, canvas.height)
  imageData.data.set(buf)
  ctx.putImageData(imageData, 0, 0)
  // data url
  return canvas.toDataURL('image/png')
})

customEvents.on('mineflayerBotCreated', () => {
  const client = bot
  client.once('login', () => {
    client.loadPlugin(mapDownloader)
    const saver = client.mapDownloader
    const tiles = new Map<number, Uint8Array>()
    // Replace the downloader's first-full-packet-only cache policy.
    Object.assign(saver, {
      onMapPacket (packet: MapPatch & { itemDamage: number }) {
        const id = packet.itemDamage
        if (!packet.data?.length) return
        const pixels = tiles.get(id) ?? new Uint8Array(128 * 128)
        if (!mergePixels(pixels, packet) && tiles.has(id)) return
        tiles.set(id, pixels)
        void mapToImage(pixels, id, client.majorVersion).then(png => {
          if (bot !== client) return
          saver.maps[id] = png
          saver.emit('new_map', { id, png, name: 'map_' + id + '.png' })
          getThreeJsRendererMethods()?.updateMap(id, png)
        }).catch(console.error)
      },
    })
  })
})
