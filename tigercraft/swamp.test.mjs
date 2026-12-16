import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Group, Mesh } from 'three'
import { forms } from '../src/swampCatalog.mjs'
import { sculpture } from '../src/swampModels.mjs'
import { attachSwamp } from '../src/swamp.mjs'

test('all 60 card forms have distinct silhouettes, including the duplicate names', () => {
  const signatures = new Set()
  for (const f of Object.values(forms)) {
    const parts = sculpture(f)
    assert.ok(parts.length > 8 && parts.length <= 64)
    for (const box of parts) {
      assert.match(box.color, /^[a-f0-9]{6}$/)
      for (const n of [box.x, box.y, box.z, box.width, box.height, box.depth]) assert.ok(Number.isFinite(n))
      assert.ok(Math.min(box.width, box.height, box.depth) > 0)
    }
    signatures.add(JSON.stringify(parts.map(({color, ...rest}) => rest)))
  }
  assert.equal(signatures.size, 60)
})
test('server-scoped P, target click, steering, Three.js animation and disconnect cleanup', t => {
  const client = new EventEmitter()
  const events = new EventEmitter()
  const sent = []
  let draw, update, playing = true
  client.state = 'play'
  client.write = (type, packet) => sent.push([...packet.data])
  const before = new Map()
  function stub (name, value) {
    before.set(name, globalThis[name])
    globalThis[name] = value
  }
  t.after(() => {
    for (const [name, value] of before) {
      if (value === undefined) delete globalThis[name]
      else globalThis[name] = value
    }
  })
  stub('window', {addEventListener: events.on.bind(events), removeEventListener: events.off.bind(events)})
  stub('document', {createElement: () => ({style: {}, remove () {}}), body: {append () {}}})
  stub('requestAnimationFrame', f => { draw = f })
  stub('cancelAnimationFrame', () => {})
  stub('setInterval', f => { update = f })
  stub('clearInterval', () => {})
  const entities = {}, bot = { _client: client, entities: {}, entity: {yaw: Math.PI} }
  const rows = Object.keys(forms).map((key, i) => {
    const group = new Group()
    const base = new Mesh()
    base.name = 'mesh'
    group.add(base)
    entities[i] = group
    bot.entities[i] = {name: 'pig'}
    return [i, key, 12, i === 0 ? 0 : 1, 0, 0].join('|')
  })
  attachSwamp(bot, () => playing, () => ({entities: {entities}}))
  const event = {type:'keydown', code:'KeyP', button:0, preventDefault () {}, stopImmediatePropagation () {}}
  const send = state => client.emit('custom_payload', {channel:'pawling:swamp',data:Buffer.from([state,...rows].join('\n'))})
  events.emit('keydown', event)
  assert.equal(sent.length, 0)
  send('Brook|0|1|0|1')
  events.emit('keydown', event)
  events.emit('mousedown', event)
  assert.deepEqual(sent, [[1],[2]])
  playing = false
  events.emit('keydown', event)
  assert.equal(sent.length, 2)
  playing = true
  draw(200)
  for (const group of Object.values(entities)) {
    assert.equal(group.children[0].visible, false)
    const model = group.children[1]
    assert.ok(model.children.every(m => m.isInstancedMesh && m.boundingSphere.radius > 0))
    assert.ok(model.children.length <= 6)
  }
  send('Brook|0|0|1|1')
  events.emit('keydown', {...event,code:'KeyW'})
  events.emit('keydown', {...event,code:'Space'})
  update()
  assert.deepEqual(sent.at(-1), [3,17,0,0])
  events.emit('blur')
  assert.deepEqual(sent.at(-1), [3,0,0,0])
  client.emit('end')
  assert.equal(events.listenerCount('keydown'), 0)
  assert.equal(entities[0].children.length,1)
  assert.ok(entities[0].children[0].visible)
})
