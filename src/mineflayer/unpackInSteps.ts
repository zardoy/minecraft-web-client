import type { Transform } from 'stream'

/** Smaller ones cost next to nothing, and there can be hundreds of them a second. */
const BIG_PACKET_BYTES = 1500

// not a timer: those are slowed down in a background tab
const { port1, port2 } = new MessageChannel()
const waiting: Array<() => void> = []
port1.onmessage = () => waiting.shift()?.()

/**
 * Lets the browser draw between two big packets. A server sends a whole row of chunks at every chunk border, and on a low-end phone each
 * takes 3 to 4 ms to unpack: all in one go they are a visible hitch. The order of the packets stays the same.
 */
export const unpackInSteps = (decompressor: Transform) => {
  const unpack = decompressor._transform
  decompressor._transform = (packet: Buffer, encoding, done) => {
    unpack.call(decompressor, packet, encoding, error => {
      if (error || packet.length < BIG_PACKET_BYTES) {
        done(error)
        return
      }
      waiting.push(done)
      port2.postMessage(undefined)
    })
  }
}

export default () => {
  customEvents.on('mineflayerBotCreated', () => {
    const client = bot._client as any
    const { setCompressionThreshold } = client
    client.setCompressionThreshold = (threshold: number) => {
      const isNew = !client.decompressor
      setCompressionThreshold.call(client, threshold)
      if (isNew) unpackInSteps(client.decompressor)
    }
  })
}
