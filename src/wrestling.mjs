import { Buffer } from 'buffer'

const channel = 'club:wrestle'
const codes = ['KeyY', 'KeyU', 'KeyI', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'KeyN', 'KeyM', 'Comma']

// Two slightly detuned tones with a brief pitch rise produce a referee whistle.
export function whistle (audio) {
  const now = audio.currentTime
  const gain = audio.createGain()
  gain.connect(audio.destination)
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(.08, now + .018)
  gain.gain.setValueAtTime(.08, now + .29)
  gain.gain.linearRampToValueAtTime(0, now + .36)
  for (const frequency of [2630, 2654]) {
    const tone = audio.createOscillator()
    tone.frequency.setValueAtTime(frequency * .88, now)
    tone.frequency.linearRampToValueAtTime(frequency, now + .045)
    tone.connect(gain)
    tone.start(now)
    tone.stop(now + .37)
  }
}

/** @param {ReturnType<import('./wrestlingPoses.mjs').poseController> | undefined} [controller] */
export function attachWrestling (client, playing, controller = undefined) {
  let panel, label, dial, timer, mask = 0, last = 0
  let audio
  const enableSound = () => {
    if (!playing() || !window.AudioContext) return
    try {
      audio ??= new window.AudioContext()
      if (audio.state === 'suspended') audio.resume().catch(() => {})
    } catch { /* Keep the visual countdown on devices without audio. */ }
  }
  const send = () => {
    if (client.state === 'play') client.write('custom_payload', { channel, data: Buffer.from([mask >> 8, mask & 255]) })
  }
  const release = () => {
    if (!mask) return
    mask = 0
    send()
  }
  const key = e => {
    const i = codes.indexOf(e.code)
    if (i < 0) return
    if (!playing() || e.ctrlKey || e.metaKey || e.altKey || e.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) {
      release()
      return
    }
    e.stopImmediatePropagation()
    e.preventDefault()
    const next = e.type === 'keydown' ? mask | (1 << i) : mask & ~(1 << i)
    if (next !== mask && !e.repeat) {
      mask = next
      send()
    }
  }
  const detach = () => {
    window.removeEventListener('mousedown', enableSound, true)
    window.removeEventListener('keydown', enableSound, true)
    audio?.close().catch(() => {})
    audio = undefined
    controller?.clear()
    clearInterval(timer)
    mask = 0
    window.removeEventListener('keydown', key, { capture: true })
    window.removeEventListener('keyup', key, { capture: true })
    window.removeEventListener('blur', release)
    document.removeEventListener('visibilitychange', release)
    panel?.remove()
    panel = undefined
  }
  client.once('login', () => {
    if (client.writeChannel) client.writeChannel('minecraft:register', [channel])
  })
  client.once('end', detach)
  client.on('custom_payload', packet => {
    if (packet.channel !== channel || packet.data.length > 4096) return
    last = Date.now()
    if (!panel) {
      window.addEventListener('mousedown', enableSound, true)
      window.addEventListener('keydown', enableSound, true)
      enableSound()
      panel = document.createElement('div')
      panel.style.cssText = 'position:fixed;left:14px;top:12%;z-index:30;pointer-events:none;white-space:pre-wrap;max-width:46vw;padding:10px 14px;border-left:3px solid #44eecb;background:#07121dda;color:#fff;font:600 clamp(11px,1vw,16px)/1.55 monospace;border-radius:3px'
      label = document.createElement('div')
      dial = document.createElement('canvas')
      dial.width = dial.height = 144
      dial.style.cssText = 'width:72px;height:72px;float:right;margin-left:10px'
      panel.append(dial, label)
      document.body.append(panel)
      window.addEventListener('keydown', key, { capture: true })
      window.addEventListener('keyup', key, { capture: true })
      window.addEventListener('blur', release)
      document.addEventListener('visibilitychange', release)
      timer = setInterval(() => {
        if (Date.now() - last > 3000) return detach()
        panel.hidden = !playing()
        if (panel.hidden || document.hidden) release()
        else if (mask) send()
      }, 150)
    }
    const [message, metrics, snapshot, signal] = Buffer.from(packet.data).toString('utf8').split('\t')
    if (controller) {
      let rows
      try { rows = JSON.parse(snapshot || '[]') } catch { rows = [] }
      if (!Array.isArray(rows) || rows.length > 20 || rows.some(row =>
        !Array.isArray(row) || row.length !== 7 || typeof row[1] !== 'string' ||
        !Number.isInteger(row[0]) || !row.slice(2).every(x => Number.isFinite(x) && Math.abs(x) <= 360))) {
        rows = []
      }
      controller.update(rows)
    }
    if (signal === 'whistle' && audio?.state === 'running') whistle(audio)
    label.textContent = message
    dial.hidden = !metrics
    if (!metrics) return
    const [x, y, count] = metrics.split(' ').map(Number)
    if (![x, y, count].every(Number.isFinite)) return
    const ctx = dial.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, 144, 144)
    ctx.lineWidth = 4
    ctx.strokeStyle = '#71849b'
    ctx.beginPath()
    ctx.arc(72, 72, 55, 0, 2 * Math.PI)
    ctx.moveTo(17, 72)
    ctx.lineTo(127, 72)
    ctx.moveTo(72, 17)
    ctx.lineTo(72, 127)
    ctx.stroke()
    const scale = Math.min(0.41, 58 / Math.max(1, Math.hypot(x, y)))
    ctx.fillStyle = Math.hypot(x, y) > 73 ? '#ff8665' : '#44eecb'
    ctx.beginPath()
    ctx.arc(72 + x * scale, 72 - y * scale, 10, 0, 2 * Math.PI)
    ctx.fill()
    ctx.strokeStyle = '#ffbf50'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.arc(72, 72, 66, -Math.PI / 2, -Math.PI / 2 + count * Math.PI / 20)
    ctx.stroke()
  })
}
