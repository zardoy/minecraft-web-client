import { Buffer } from 'buffer'
import * as THREE from 'three'
import { forms } from './swampCatalog.mjs'
import { sculpture } from './swampModels.mjs'

const channel = 'pawling:swamp'
const controls = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ControlLeft']
const box = new THREE.BoxGeometry()
const paint = new THREE.MeshLambertMaterial()

// One instanced draw per moving joint instead of a draw per voxel.
function model (entity, form) {
  const root = new THREE.Group()
  const joints = new Map()
  const parts = sculpture(form)
  for (const name of new Set(parts.map(p => p.joint))) {
    const group = parts.filter(p => p.joint === name)
    const mesh = new THREE.InstancedMesh(box, paint, group.length)
    const x = name === 'left' ? -3 : name === 'right' ? 3 : 0
    const y = name === 'body' ? 0 : 6
    const z = name === 'tail' ? 5 : 0
    mesh.position.set(x, y, z)
    group.forEach((p, i) => {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(p.width, p.height, p.depth).setPosition(p.x - x, p.y - y, p.z - z))
      mesh.setColorAt(i, new THREE.Color('#' + p.color))
    })
    mesh.computeBoundingSphere()
    root.add(mesh)
    joints.set(name, mesh)
  }
  root.scale.setScalar(form.scale / 16)
  root.name = 'swamp-form'
  const original = entity.children.find(c => c.name === 'mesh')
  const visible = original?.visible
  entity.add(root)
  let last = entity.position.clone(), stride = 0
  const airborne = ['fly', 'soar'].includes(form.motion)
  const aquatic = ['swim', 'boat'].includes(form.motion)
  return {
    entity, form,
    update (t, attacking) {
      if (original) original.visible = false
      const speed = Math.min(1, entity.position.distanceTo(last) * 24)
      stride += (speed - stride) * .16
      last.copy(entity.position)
      const wave = Math.sin(t * (.009 + form.pace * .00015))
      const flap = wave * (airborne ? .63 : .12 + .24 * stride)
      const walk = wave * stride * .55
      for (const [name, mesh] of joints) {
        if (name === 'stepA') mesh.rotation.x = walk
        if (name === 'stepB') mesh.rotation.x = -walk
        if (name === 'tail') mesh.rotation.y = wave * (aquatic ? .54 : .18)
        if (name === 'left') mesh.rotation.z = -flap
        if (name === 'right') mesh.rotation.z = flap
      }
      root.position.y = (airborne ? .09 : .018) * (1 + Math.sin(t * .005)) + Math.abs(walk) * .07
      root.rotation.x = attacking ? -.26 : aquatic ? wave * .06 : 0
      root.position.z = attacking ? -.14 : 0
    },
    dispose () {
      root.removeFromParent()
      if (original) original.visible = visible
      for (const mesh of joints.values()) mesh.dispose()
    }
  }
}

export function attachSwamp (bot, playing, getWorld) {
  const client = bot._client
  const models = new Map()
  let rows = new Map()
  let last = 0, mine = -1, aiming = false, mounted = false, keys = 0, loop = 0, hud, timer
  let habitat = '', count = 0, blockClickUntil = 0, f3 = false
  const send = bytes => {
    if (client.state === 'play') client.write('custom_payload', { channel, data: Buffer.from(bytes) })
  }
  const steer = () => {
    if (!mounted || !bot.entity) return
    const yaw = Math.round((Math.PI - bot.entity.yaw) * 32768 / Math.PI)
    send([3, playing() ? keys : 0, yaw >> 8, yaw & 255])
  }
  function key (e) {
    const down = e.type === 'keydown'
    if (e.code === 'F3') f3 = down
    const bit = controls.indexOf(e.code)
    if (!down && bit >= 0) keys &= ~(1 << bit)
    if (!playing() || e.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return
    if (mounted && bit >= 0) {
      if (down) keys |= 1 << bit
      if (!e.repeat) steer()
    }
    if (down && e.code === 'KeyP' && !f3 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) send([1])
    }
    if (mounted && down && e.code === 'KeyR' && !e.repeat) {
      e.preventDefault()
      e.stopImmediatePropagation()
      send([5])
    }
    if (aiming && down && e.code === 'Escape') send([4])
  }
  function click (e) {
    if (!playing() || !aiming || ![0, 2].includes(e.button)) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (performance.now() >= blockClickUntil) {
      blockClickUntil = performance.now() + 330
      send([2])
    }
  }
  const clear = () => { keys = 0; f3 = false; steer() }
  function draw (time) {
    if (time - last > 4000) return detach()
    const renderer = getWorld()?.entities?.entities
    for (const [id, m] of models) {
      if (renderer?.[id] !== m.entity || rows.get(id)?.form !== m.form) {
        m.dispose()
        models.delete(id)
      }
    }
    for (const [id, row] of rows) {
      const entity = renderer?.[id]
      if (!entity?.children || !bot.entities?.[id] || bot.entities[id].name !== 'pig') continue
      if (!models.has(id)) models.set(id, model(entity, row.form))
      models.get(id).update(time + id * 49, row.attacking)
    }
    loop = requestAnimationFrame(draw)
  }
  function refresh () {
    steer()
    hud.hidden = !playing() || document.hidden
    if (hud.hidden) { keys = 0; return }
    const target = bot.entityAtCursor?.(24) ?? bot.mouse?.getCachedRaycastEntity?.()
    const found = rows.get(target?.id)
    const pet = rows.get(mine)
    const lines = [habitat + '   •   P  ' + count + '/3']
    if (pet) lines.push(pet.form.name + '   ' + pet.hp + '/' + pet.form.hp + ' HP' +
      (pet.rest ? '   ' + Math.ceil(pet.rest / 20) + 's' : ''))
    if (aiming) lines.push('◎  ' + (found?.form.name ?? target?.username ?? target?.name ?? 'Aim at a target') + '   •   Click to attack')
    else if (mounted) lines.push('WASD   •   R aim   •   Shift exit' + (pet?.form.motion === 'soar' ? '\nSpace rise   •   Ctrl dive' : pet?.form.motion === 'land' ? '\nSpace jump' : ''))
    else if (found && found !== pet) lines.push(found.form.name + '   ' + found.hp + '/' + found.form.hp + ' HP\n' +
      (found.wild ? 'Wild   •   ' + ({ shy: 'Passive', guard: 'Defensive', hunt: 'Predator' })[found.form.mood] : 'Companion'))
    else if (found) lines.push('Click to aim   •   ' + found.form.move)
    hud.style.borderLeftColor = aiming ? '#ffbd59' : '#83e6b1'
    hud.textContent = lines.join('\n')
  }
  function detach () {
    clearInterval(timer)
    cancelAnimationFrame(loop)
    for (const m of models.values()) m.dispose()
    models.clear()
    hud?.remove()
    hud = undefined
    window.removeEventListener('keydown', key, true)
    window.removeEventListener('keyup', key, true)
    window.removeEventListener('mousedown', click, true)
    window.removeEventListener('blur', clear)
    mounted = aiming = false
    keys = 0
  }
  client.once('login', () => client.writeChannel?.('minecraft:register', [channel]))
  client.once('end', detach)
  client.on('custom_payload', packet => {
    if (packet.channel !== channel || !packet.data || packet.data.length > 16384) return
    const [header, ...list] = Buffer.from(packet.data).toString().split('\n')
    const fields = header.split('|')
    if (fields.length !== 5 || list.length > 96) return
    last = performance.now()
    habitat = fields[0]
    mine = Number(fields[1])
    aiming = fields[2] === '1'
    mounted = fields[3] === '1'
    if (!mounted) keys = 0
    count = Number(fields[4])
    rows = new Map()
    for (const line of list) {
      const [id, species, hp, wild, attack, rest] = line.split('|')
      if (Object.hasOwn(forms, species)) rows.set(+id, { form: forms[species], hp: +hp, wild: wild === '1', attacking: attack === '1', rest: +rest })
    }
    if (hud) return
    hud = document.createElement('div')
    hud.style.cssText = 'position:fixed;left:12px;top:13%;z-index:28;pointer-events:none;white-space:pre-line;background:#071d20df;color:#fff;border-left:3px solid #83e6b1;padding:8px 12px;border-radius:3px;font:600 clamp(11px,1vw,15px)/1.55 monospace'
    document.body.append(hud)
    window.addEventListener('keydown', key, true)
    window.addEventListener('keyup', key, true)
    window.addEventListener('mousedown', click, true)
    window.addEventListener('blur', clear)
    timer = setInterval(refresh, 100)
    loop = requestAnimationFrame(draw)
  })
}
