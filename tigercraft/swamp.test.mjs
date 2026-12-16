import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Group, Mesh, Raycaster, Vector3, Box3 } from 'three'
import { forms } from '../src/swampCatalog.mjs'
import { sculpture } from '../src/swampModels.mjs'
import { readJournal, profile, traits } from '../src/swampJournal.mjs'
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
  let draw, update, label, playing = true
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
  stub('document', {createElement: () => ({style: {}, remove () {}}), body: {append (hud, focus) { label = focus }}})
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
    return [i, key, 12, i === 0 ? 0 : 1, 0, 0, 17, 'Special'].join('|')
  })
  attachSwamp(bot, () => playing, () => ({entities: {entities}}))
  const event = {type:'keydown', code:'KeyP', button:0, preventDefault () {}, stopImmediatePropagation () {}}
  const send = state => client.emit('custom_payload', {channel:'pawling:swamp',data:Buffer.from([state,...rows].join('\n'))})
  events.emit('keydown', event)
  assert.equal(sent.length, 0)
  send('Brook|0|1|0|1|1|13')
  update()
  assert.equal(label.textContent, 'Frake  •  Lv 17  •  12/60 HP')
  events.emit('keydown', event)
  events.emit('mousedown', event)
  assert.deepEqual(sent, [[6],[2]])
  playing = false
  events.emit('keydown', event)
  assert.equal(sent.length, 2)
  playing = true
  draw(200)
  for (const group of Object.values(entities)) {
    assert.equal(group.children[0].visible, false)
    const model = group.children[1]
    for (const mesh of model.children) {
      const { material, geometry } = mesh
      assert.ok(mesh.isMesh && !mesh.isInstancedMesh && geometry.boundingSphere.radius > 0)
      assert.ok(material.isMeshBasicMaterial && material.vertexColors && material.depthWrite && material.depthTest)
      assert.ok(!material.fog && !material.transparent && !material.toneMapped)
      assert.equal(geometry.attributes.color.count, geometry.attributes.position.count)
      assert.ok(geometry.attributes.color.array.every(c => c >= 0 && c <= 1))
    }
    group.updateMatrixWorld(true)
    const body = model.children[0]
    const corners = Array.from({ length: 36 }, (_, n) => new Vector3().fromBufferAttribute(body.geometry.attributes.position, n))
    const center = body.localToWorld(new Box3().setFromPoints(corners).getCenter(new Vector3()))
    for (let i = 0; i < 8; i++) {
      const dir = new Vector3(Math.sin(i * Math.PI / 4), i % 2 ? .35 : -.1, Math.cos(i * Math.PI / 4)).normalize()
      const ray = new Raycaster(center.clone().addScaledVector(dir, 8), dir.negate())
      assert.ok(ray.intersectObject(model).length)
    }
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

test('journal covers every form, keeps history and masks stats without an owned copy', () => {
  const tag = '00000000-0000-0000-0000-000000000001'
  const book = readJournal(['d|lily|1', 'd|jaws|2', 'p|fernie|' + tag + '|73|30|0|0|1', 'd|fernie|1', 'p|aby|' + tag + '|2|8|1|4|2', 'd|unknown|2'])
  assert.equal(book.party.length, 1)
  assert.equal(book.pets.length, 2)
  assert.deepEqual([...book.discoveries.values()], [1, 2, 2, 2])
  assert.match(profile('fernie', book.party[0], false), /Lv 30.*73 \/ 100 HP/s)
  assert.match(profile('fernie', book.party[0], false), /Strength 40/)
  assert.doesNotMatch(profile('aby', book.pets[1], false), /data-action="7"/)
  const portraits = new Set()
  for (const [key, form] of Object.entries(forms)) {
    const page = profile(key)
    assert.doesNotMatch(page, /undefined|NaN|Lv \d|data-action| XP/)
    assert.ok(page.includes(form.food) && page.includes(form.charged) && page.includes(form.move))
    assert.ok(Object.values(traits(form)).every(v => v !== undefined))
    assert.equal(traits(form).power, form.power)
    portraits.add(page.match(/background-position:[^"]+/)[0])
  }
  assert.equal(portraits.size, 60)
})
