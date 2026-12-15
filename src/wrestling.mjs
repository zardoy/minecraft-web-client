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
    dial?.remove()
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
      dial.width = 480
      dial.height = 524
      dial.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:max(54px,8vh);width:min(216px,26vh,52vw);height:auto;pointer-events:none;z-index:31'
      dial.hidden = true
      panel.append(label)
      document.body.append(panel, dial)
      window.addEventListener('keydown', key, { capture: true })
      window.addEventListener('keyup', key, { capture: true })
      window.addEventListener('blur', release)
      document.addEventListener('visibilitychange', release)
      timer = setInterval(() => {
        if (Date.now() - last > 3000) return detach()
        panel.hidden = !playing()
        if (panel.hidden || document.hidden) { dial.hidden = true; release() }
        else if (mask) send()
      }, 150)
    }
    const [message, metrics, snapshot, signal] = Buffer.from(packet.data).toString('utf8').split('\t')
    const data = metrics?.split(' ').map(Number) ?? []
    const valid = data.length === 12 && data.every(Number.isSafeInteger)
    const rival = valid ? data[10] : -1
    let yaw
    if (controller) {
      let rows
      try { rows = JSON.parse(snapshot || '[]') } catch { rows = [] }
      if (!Array.isArray(rows) || rows.length > 20 || rows.some(row =>
        !Array.isArray(row) || row.length !== 7 || typeof row[1] !== 'string' ||
        !Number.isInteger(row[0]) || !row.slice(2).every(x => Number.isFinite(x) && Math.abs(x) <= 360))) {
        rows = []
      }
      yaw = controller.update(rows, rival)
    }
    if (signal === 'whistle' && audio?.state === 'running') whistle(audio)
    label.textContent = message
    dial.hidden = rival < 0 || !Number.isFinite(yaw) || !playing()
    if (!dial.hidden) drawPressure(dial.getContext('2d'), data, yaw)
  })
}

// Rotate each wrestler's right/forward into the fixed sideline view.
export function project (right, forward, yaw) {
  return [right * Math.cos(yaw) - forward * Math.sin(yaw),
    -right * Math.sin(yaw) - forward * Math.cos(yaw)]
}

export function drawPressure (ctx, data, yaw) {
  if (!ctx) return
  const [gas, count, , broken] = data.slice(8)
  const mint = '#51ffe1', amber = '#ffbe57', red = '#ff655c'
  ctx.setTransform(2, 0, 0, 2, 240, 240)
  ctx.clearRect(-120, -120, 240, 262)
  const circle = (x, y, r, fill, stroke, width) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
  const risk = Math.hypot(data[0], data[1]) >= 800 || broken === 1
  circle(0, 0, 72, '#061522b8', risk ? red : broken === 2 ? amber : '#d8edffbb', broken ? 4 : 2)
  circle(0, 0, 36, 'transparent', '#ffffff30', 1)
  ctx.fillStyle = '#ffffff35'
  ctx.fillRect(-72, 0, 144, 1)
  ctx.fillRect(0, -72, 1, 144)
  if (count) {
    ctx.beginPath()
    ctx.arc(0, 0, 78, -Math.PI / 2, -Math.PI / 2 + count * Math.PI / 20)
    ctx.strokeStyle = red
    ctx.lineWidth = 4
    ctx.stroke()
  }
  function marker (i, scale, color, angle) {
    const [dx, dy] = project(data[i] / scale, data[i+1] / scale, angle)
    const [fx, fy] = project(data[i+2] / scale, data[i+3] / scale, angle)
    const size = 72 / Math.max(1, Math.hypot(dx, dy) / 1.09)
    ctx.save()
    ctx.translate(dx * size, dy * size)
    if (i) ctx.setLineDash([4, 3])
    circle(0, 0, i ? 15 : 9, color + '40', color, 2)
    ctx.setLineDash([])
    const power = Math.hypot(fx, fy)
    if (power > .02) {
      ctx.rotate(Math.atan2(fy, fx))
      const length = Math.min(39, 9 + 19 * power)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(length, 0)
      ctx.moveTo(length - 6, -5)
      ctx.lineTo(length, 0)
      ctx.lineTo(length - 6, 5)
      ctx.strokeStyle = '#07121d'
      ctx.lineWidth = 5
      ctx.stroke()
      ctx.lineWidth = 3
      ctx.strokeStyle = color
      ctx.stroke()
    }
    ctx.restore()
  }
  marker(4, 6, amber, yaw + Math.PI)
  marker(0, 1000, mint, yaw)
  ctx.fillStyle = '#061522eb'
  ctx.translate(0, 10)
  ctx.fillRect(-102, 84, 204, 44)
  ctx.font = 'bold 13px sans-serif'
  ctx.fillStyle = mint
  ctx.fillText('YOU', -92, 101)
  ctx.fillStyle = amber
  ctx.fillText('RIVAL', -53, 101)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'right'
  ctx.fillText('STAMINA ' + gas + '%', 94, 101)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#334552'
  ctx.fillRect(-92, 109, 184, 9)
  ctx.fillStyle = gas < 25 ? red : mint
  ctx.fillRect(-92, 109, 184 * gas / 100, 9)
}
