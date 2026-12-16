// All angles below are degrees. Local +Z is the skin's chest, +Y the head.
// The swim pose rotates +Y toward +Z. Twist around the spine then exposes the back.
const rad = Math.PI / 180
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const delta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
/** @type {{eye:number,glance:number,connected:boolean} | null} */
export let wrestlingView = null

export function targetPose ([id, name, heading, tilt, hand, phase, sign]) {
  const t = clamp(phase / 100, 0, 1)
  const arc = Math.sin(t * Math.PI)
  const reach = hand / 100
  const side = Math.sign(tilt) || sign
  // Eye and center heights in blocks. Angle convention for pitch is positive up.
  const pose = (eye, pitch, center, lean, twist = 0, knee = 32, arm = 68, glance = 0, shift = 0) => ({
    id, name, yaw: heading * rad, eye, pitch: pitch * rad, center,
    lean: lean * rad, twist: twist * rad, knee: knee * rad, arm: arm * rad,
    glance: glance * rad, shift, reach
  })
  const roll = side * Math.min(180, Math.abs(tilt) * 180 / 88)
  switch (name) {
    case 'STANCE': return pose(1.32, -6, .82, 22)
    case 'TIE': return pose(1.25, -10, .8, 29, reach * 13, 34, 88)
    case 'SHOT': return pose(.78, 10, .56, 59, reach * 12, 44, 105)
    case 'SPRAWL': return pose(.58, -36, .55, 84, 0, 8, 136, 0, -.24)
    case 'LOAD': return pose(1.10, -12, .72, 39, reach * 32, 48, 98, -reach * 16)
    case 'LIFT': return pose(1.25 + .34 * arc, 20 * arc - t * 35, .85 + .21 * arc,
      23 - 27 * arc + 32 * t, sign * 43 * arc, 28, 112 + 44 * arc, -sign * 32 * arc)
    case 'AIR': return pose(1.2 + 1.06 * arc - .82 * t, 10 + 52 * t, .9 + 1.03 * arc - .50 * t,
      25 + 65 * t, sign * 140 * t, 18, 112, sign * 47 * arc, -.3 * t)
    case 'DRIVE': return pose(1.03 - .15 * t, -30 - 19 * t, .69, 48, 0, 48, 94)
    case 'LAND': return pose(1.17 - .8 * t, -14 - 22 * t, .83 - .48 * t, 24 + 66 * t, 0, 14, 108, 0, -.38 * t)
    case 'RIDE': return pose(1.04, -39, .72, 52, reach * 12, 50, 89)
    case 'BASE': {
      // A posted wrestler can be midway through a turn before exposure.
      const t = clamp(Math.abs(tilt) / 55, 0, 1)
      return pose(.75 - .30*t, -14 + 36*t, .55 - .05*t, 66 + 24*t,
        roll, 52 - 44*t, 62 + 33*t, 0, -.22 - .17*t)
    }
    case 'BELLY': return pose(.39, -28, .32, 90, roll, 0, 165, roll * .65, -.39)
    case 'TURN': return pose(.96, -44, .69, 53, reach * 36, 43, 108, -reach * 20)
    case 'SIDE': return pose(.45, clamp(Math.abs(roll) - 90, -28, 61), .50, 90,
      roll, 8, 95, side * 64 * Math.sin(Math.abs(roll) * rad), -.39)
    case 'BACK': return pose(.37, Math.min(90, Math.abs(roll) - 90), .36, 90, roll, 7, 64, 0, -.39)
    case 'BRIDGE': return pose(.39, 60, .55, 102, side * 155, 32, 86, side * 24, -.36)
    case 'COVER': return pose(.88, -64, .93, 91, reach * 12, 14, 80, 0, -.16)
    case 'FLAT': return pose(.34, 90, .32, 90, side * 180, 0, 48, 0, -.39)
    case 'SWITCH': return pose(.64 + .47 * t, -13 - 22 * t, .56 + .18 * t, 62 - 14 * t, sign * 59 * arc, 45, 98, -sign * 48 * arc)
    case 'ROLLED': return pose(.96 - .55 * t, -30 + 39 * arc, .73 - .34 * t, 44 + 46 * t, sign * 94 * arc, 18, 76, sign * 62 * arc, -.39 * t)
    case 'RISE': return pose(.74 + .58 * t, -9, .55 + .27 * t, 65 - 43 * t, 0, 40, 82)
    case 'RELEASE': return pose(1.04 + .28 * t, -33 + 27 * t, .72 + .10 * t, 52 - 30 * t)
    default: return null
  }
}

// Return a cleanup function so normal animations never inherit a match transform.
export function rig (object, p) {
  const s = object.skin
  const parts = [object, s.head, s.leftArm, s.rightArm, s.leftLeg, s.rightLeg]
  const original = parts.map(part => part.rotation.clone())
  const pos = object.position.clone()
  object.position.set(0, p.center * 16, p.shift * 16)
  object.rotation.set(p.lean, p.twist, 0, 'XYZ')
  const face = Math.acos(clamp(Math.cos(p.twist), -1, 1))
  s.head.rotation.set(clamp(-p.pitch - p.lean * Math.cos(face), -.93, .93), 0, 0)
  for (const dir of [-1, 1]) {
    const arm = dir > 0 ? s.leftArm : s.rightArm
    const leg = dir > 0 ? s.leftLeg : s.rightLeg
    arm.rotation.set(-p.arm + dir * p.reach * .29, 0, dir * .24 + p.reach * .42)
    // A Minecraft leg is one rigid segment. Swing it back as the hips drop.
    const drop = p.center - .25 * Math.cos(p.lean)
    const stance = Math.acos(clamp(drop / .75, 0, 1)) + .17 - p.lean
    const legAngle = p.name === 'BRIDGE' ? .62 : p.name === 'AIR' ? -p.knee : stance * Math.cos(p.twist)
    leg.rotation.set(legAngle + dir * .025, 0, dir * .19)
  }
  // Find the lowest corner of each rigid skin part in player-local pixels.
  // Skip hidden cosmetics and avoid any world/chunk origin conversions.
  let floor = Infinity
  function support (node, parent) {
    if (!node.visible || node.name === 'ears') return
    node.updateMatrix()
    const transform = parent.clone().multiply(node.matrix)
    if (node.isMesh) {
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox()
      const { min, max } = node.geometry.boundingBox
      const e = transform.elements
      floor = Math.min(floor, e[13] + Math.min(e[1] * min.x, e[1] * max.x) +
        Math.min(e[5] * min.y, e[5] * max.y) + Math.min(e[9] * min.z, e[9] * max.z))
    }
    for (const child of node.children) support(child, transform)
  }
  object.updateMatrix()
  support(s, object.matrix)
  if (floor < 0) object.position.y -= floor
  return () => {
    object.position.copy(pos)
    parts.forEach((part, i) => part.rotation.copy(original[i]))
  }
}

export function poseController (bot, viewer, getWorld) {
  let poses = new Map(), lastTick = 0, previous, original, renderer
  let rival = -1, focus
  const live = new Map()
  let clean = []
  function restore () {
    for (const undo of clean) undo()
    clean = []
  }
  function detach () {
    restore()
    if (renderer && renderer.render === render) renderer.render = original
    renderer = null
  }
  function render (...args) {
    restore()
    original.apply(this, args)
    for (const [id, p] of live) {
      const entity = id === bot.entity?.id ? this.playerEntity : this.entities[id]
      if (!entity?.playerObject || !entity.visible) continue
      // The renderer normally places the local avatar under the camera target.
      // The sideline target is the midpoint, so restore the actual feet each frame.
      if (entity === this.playerEntity && focus) {
        const feet = entity.position.clone()
        const pos = bot.entity.position
        entity.position.set(pos.x, pos.y, pos.z)
        clean.push(() => entity.position.copy(feet))
      }
      const old = entity.rotation.y
      entity.rotation.y = p.yaw
      clean.push(rig(entity.playerObject, p), () => { entity.rotation.y = old })
    }
  }
  function free () {
    if (!previous) return
    const state = viewer.playerState.reactive
    focus = undefined
    wrestlingView = null
    state.perspective = previous.perspective
    state.eyeHeight = previous.eye
    if (bot.entity) {
      void bot.look(bot.entity.yaw, 0, true)
      viewer.backend?.updateCamera(bot.entity.position, bot.entity.yaw, 0, { instant: true })
    }
    previous = null
  }
  function frame () {
    const now = performance.now()
    const alpha = 1 - Math.exp(-Math.max(1, now - lastTick) / 65)
    lastTick = now
    for (const [id, target] of poses) {
      const p = live.get(id)
      if (!p) { live.set(id, { ...target }); continue }
      p.name = target.name
      for (const k of ['eye', 'center', 'pitch', 'lean', 'knee', 'arm', 'glance', 'shift', 'reach']) {
        p[k] += (target[k] - p[k]) * alpha
      }
      for (const k of ['yaw', 'twist']) p[k] += delta(p[k], target[k]) * alpha
    }
    const entities = getWorld()?.entities
    if (renderer !== entities && entities?.render) {
      detach()
      renderer = entities
      original = entities.render
      renderer.render = render
    }
    const me = live.get(bot.entity?.id)
    if (!me) return free()
    const state = viewer.playerState.reactive
    previous ??= { perspective: state.perspective, eye: state.eyeHeight }
    const connected = rival >= 0 && live.has(rival) && rival !== bot.entity.id
    const eye = connected ? .62 : me.eye
    wrestlingView = { connected, eye, glance: connected ? 0 : me.glance }
    state.perspective = connected ? 'third_person_back' : 'first_person'
    state.eyeHeight = eye
    // Keep keyboard movement facing the opponent, even during an inverted pose.
    void bot.look(me.yaw, connected ? 0 : me.pitch, true)
    const pos = bot.entity.position
    if (!connected) {
      focus = undefined
      viewer.backend?.updateCamera(pos, me.yaw + me.glance, me.pitch, { instant: true })
      return
    }
    const other = bot.entities?.[rival]?.position
    const target = other && pos.distanceTo(other) < 6 ? pos.plus(other).scaled(.5) : pos.clone()
    focus = !focus || focus.distanceTo(target) > 4 ? target : focus.plus(target.minus(focus).scaled(alpha))
    // Both screens look north from the same elevated sideline. Only position tracks.
    viewer.backend?.updateCamera(focus, 0, -.54, { instant: true })
  }
  function clear () {
    bot.removeListener('physicsTick', frame)
    poses.clear()
    live.clear()
    detach()
    free()
  }
  function update (rows, opponent = -1) {
    rival = opponent
    if (!rows.length) return clear()
    if (!poses.size) bot.on('physicsTick', frame)
    poses = new Map(rows.map(row => [row[0], targetPose(row)]).filter(([, p]) => p))
    for (const id of live.keys()) if (!poses.has(id)) live.delete(id)
    if (!poses.size) return clear()
    if (!poses.has(bot.entity?.id)) free()
    frame()
    return poses.get(bot.entity?.id)?.yaw
  }
  return { update, clear }
}
