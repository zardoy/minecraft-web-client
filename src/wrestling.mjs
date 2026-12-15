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
      dial.width = 600
      dial.height = 544
      dial.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:max(54px,8vh);width:min(300px,34vh,62vw);height:auto;pointer-events:none;z-index:31'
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
    const valid = (data.length === 12 || data.length === 19) && data.every(Number.isSafeInteger)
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

// Orthographic projection at the sideline camera pitch. The equator is
// the support plane. Height is relative to a mid-level stance, in blocks.
export function spherePoint (right, forward, height, yaw) {
  const [x, depth] = project(right, forward, yaw)
  const scale = 82 / Math.max(1, Math.hypot(x, depth) / 1.07)
  const floor = depth * scale * Math.sin(.54)
  const lift = Math.max(-.76, Math.min(.92, (height - .64) * 1.75))
  return { x: x * scale, floor, y: floor - lift * 82 * Math.cos(.54), depth }
}

export function pressureHint (role, roll, gas) {
  if (Math.abs(roll) >= 55) return role === 1 ? 'W + J   COVER' : 'S + M   BRIDGE'
  if (role === 2) return 'M   POST     U   PEEL'
  if (gas < 20) return 'RELEASE TO RECOVER'
  if (role === 1) return 'W + Y / I   TURN'
  return 'W   DRIVE     S   BACK'
}

export function drawPressure (ctx, data, yaw) {
  if (!ctx) return
  const [gas, count, , broken, ownH = 64, rivalH = 4, right = 0, forward = 0,
    spin = 0, role = 0, roll = 0] = data.slice(8)
  const mint = '#51ffe1', amber = '#ffbe57', red = '#ff7469'
  const tau = Math.PI * 2
  ctx.setTransform(2, 0, 0, 2, 300, 224)
  ctx.clearRect(-150, -112, 300, 272)
  ctx.save()
  ctx.lineCap = 'round'
  function oval (x, y, a, b, fill, stroke, width = 1, start = 0, end = tau) {
    ctx.beginPath()
    ctx.ellipse(x, y, a, b, 0, start, end)
    if (fill) { ctx.fillStyle = fill; ctx.fill() }
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
  function line (x, y, u, v, color, width) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(u, v)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  function arrow (x, y, angle, length, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    for (const w of [5, 2.5]) {
      const ink = w === 5 ? '#051423' : color
      line(0, 0, length, 0, ink, w)
      for (const side of [-1, 1]) line(length - 6, 4 * side, length, 0, ink, w)
    }
    ctx.restore()
  }
  function label (str, x, y, color, size = 14) {
    ctx.font = 'bold ' + size + 'px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = color
    ctx.fillText(str, x, y)
  }
  const risk = Math.hypot(data[0], data[1]) >= 800 || broken === 1
  const rim = risk ? red : broken === 2 ? amber : '#c3e4f4'
  const glass = ctx.createRadialGradient(-31, -44, 3, 0, 0, 83)
  glass.addColorStop(0, '#41617ae6')
  glass.addColorStop(.64, '#142e45e6')
  glass.addColorStop(1, '#06121ff5')
  oval(0, 0, 82, 82, glass, rim, risk ? 3 : 1.5)
  oval(0, 0, 34, 82, null, '#bddff533')
  for (const y of [-44, 44]) oval(0, y, 64, 33, null, '#bddff535')
  line(0, -80, 0, 80, '#c4e4ff40', 1)
  const equator = 82 * Math.sin(.54)
  oval(0, 0, 82, equator, '#64bcff12', '#ffffff22')
  ctx.setLineDash([4, 4])
  oval(0, 0, 82, equator, null, rim, 1.5, Math.PI, tau)
  ctx.setLineDash([])
  oval(0, 0, 82, equator, null, rim, 2, 0, Math.PI)
  label('HIGH', 0, -63, '#d8edf7', 11)
  label('LOW', 0, 72, '#d8edf7', 11)
  if (count) oval(0, 0, 88, 88, null, red, 5, -Math.PI/2, -Math.PI/2 + count*tau/40)
  const balls = [
    { ...spherePoint(data[0]/1000, data[1]/1000, ownH/100, yaw), color: mint, i: 0, k: 1000 },
    { ...spherePoint(data[4]/6, data[5]/6, rivalH/6, yaw + Math.PI), color: amber, i: 4, k: 6 }
  ].sort((a, b) => a.depth - b.depth)
  for (const {x, y, floor, color, i} of balls) {
    if (i) ctx.setLineDash([3, 3])
    line(x, floor, x, y, color, 1.75)
    oval(x, floor, i ? 9 : 6, i ? 4 : 3, color + '50', color)
    ctx.setLineDash([])
  }
  for (const {x, y, depth, color, i, k} of balls) {
    const r = (i ? 15 : 10) + Math.min(2, Math.max(-2, depth * 2))
    const surface = ctx.createRadialGradient(x-r*.35, y-r*.4, 0, x, y, r)
    surface.addColorStop(0, '#ffffffec')
    surface.addColorStop(.35, color + 'aa')
    surface.addColorStop(1, color + '32')
    if (i) ctx.setLineDash([4, 3])
    oval(x, y, r, r, surface, color, 1.8)
    ctx.setLineDash([])
    const [fx, fy] = project(data[i+2]/k, data[i+3]/k, yaw + (i ? Math.PI : 0))
    const force = Math.hypot(fx, fy)
    if (force > .03) arrow(x, y, Math.atan2(fy * Math.sin(.54), fx), Math.min(34, 10+15*force), color)
  }
  if (Math.abs(spin) >= 2) {
    const dir = Math.sign(spin)
    const arc = .32 + Math.min(.75, Math.abs(spin)/65)
    ctx.save()
    ctx.scale(dir, 1)
    oval(0, 0, 94, 94, null, amber, 3, -Math.PI/2-arc, -Math.PI/2+arc)
    arrow(94*Math.sin(arc), -94*Math.cos(arc), arc, 7, amber)
    ctx.restore()
  }
  ctx.fillStyle = '#061522ef'
  ctx.fillRect(-144, 91, 288, 66)
  label('YOU', -116, 108, mint)
  label('RIVAL', -60, 108, amber)
  label('STAMINA ' + gas + '%', 71, 108, '#fff')
  ctx.fillStyle = '#334552'
  ctx.fillRect(-132, 115, 264, 6)
  ctx.fillStyle = gas < 25 ? red : mint
  ctx.fillRect(-132, 115, 264 * gas / 100, 6)
  const [dx, dy] = project(right, forward, yaw)
  const speed = Math.hypot(dx, dy) / 5
  if (speed > 0) arrow(-121, 139, Math.atan2(dy, dx), 9 + 2*speed, '#fff')
  label(speed.toFixed(1) + ' b/s', -73, 144, '#fff', 13)
  label(pressureHint(role, roll, gas), 54, 144, '#fff', 13)
  ctx.restore()
}
