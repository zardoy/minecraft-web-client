import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,select,provision} from './paper.mjs'
import {handshake,parseStatus} from './status.mjs'

test('catalog pins all legacy activities and authenticated download inputs',()=>{
  assert.equal(Object.keys(catalog).length,18)
  for(const p of Object.values(catalog)){
    assert.match(p.repo,/^SMalone16\/[a-zA-Z0-9.-]+$/)
    assert.match(p.commit,/^[a-f0-9]{40}$/)
    assert.match(p.sha256,/^[a-f0-9]{64}$/)
    assert.match(p.path,/^dist\/[a-zA-Z0-9.-]+\.jar$/)
    assert.ok(['1.21','1.21.11'].includes(p.api))
  }
  assert.equal(catalog.economy.version,'0.7.0')
  assert.equal(catalog.eaglervators.version,'1.0.1')
})
test('stable world keys and incompatible activities',()=>{
  assert.deepEqual(select('undercity'),select('zombies,city,luckychests,eaglervators'))
  assert.deepEqual(select('vanilla'),[])
  for(const value of ['','__proto__','city,city','airplane,triplejump','economy,city','underwaterworld,trees','wrestling,trees','proceduralmaze,mathworld','../world'])
    assert.throws(()=>select(value))
  assert.throws(()=>provision([], '../escape'))
})
test('parse fragmented Paper status and omit player identities',()=>{
  assert.equal(handshake[0],handshake.length-3)
  function packet(protocol){
    const json=Buffer.from(JSON.stringify({version:{protocol},players:{max:20,sample:['private']}}))
    return Buffer.concat([Buffer.from([json.length+2,0,json.length]),json])
  }
  const buf=packet(774)
  for(let i=0;i<buf.length;i++)assert.equal(parseStatus(buf.subarray(0,i)),undefined)
  assert.deepEqual(parseStatus(buf),{protocol:774,capacity:20})
  assert.throws(()=>parseStatus(packet(773)))
})

import {toggle} from './picker.mjs'
import {numbers} from './paper.mjs'
test('stable numeric toggles, reset and conflict recovery',()=>{
  assert.deepEqual([...numbers].sort(),Object.keys(catalog).sort())
  assert.deepEqual(toggle([],'1'),['luckychests'])
  assert.deepEqual(toggle(['luckychests'],'1'),[])
  assert.deepEqual(toggle([],'14'),['economy'])
  assert.deepEqual(toggle([],'18'),['wrestling'])
  assert.deepEqual(toggle([],'15'),['underwaterworld'])
  assert.deepEqual(toggle([],'16'),['backrooms'])
  assert.deepEqual(toggle([],'17'),['amongeveryone'])
  assert.throws(()=>select('amongeveryone,backrooms'))
  assert.throws(()=>select('backrooms,city'))
  assert.deepEqual(toggle(['trees'],'0'),[])
  assert.deepEqual(toggle([],'u'),select('undercity'))
  const active=['economy']
  for(const input of ['1','17','-1','1,1','bad'])assert.throws(()=>toggle(active,input))
  assert.deepEqual(active,['economy'])
})
import {profiles} from './profiles.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {tooltip} from '../src/mineflayer/itemText.mjs'
test('nicknames survive restart, require their own profile key and retain capitalization',()=>{
  const dir=mkdtempSync(tmpdir()+'/bot-lab-')
  try{
    const file=dir+'/profiles.json',registry=profiles(file)
    for(const bad of ['Lab01','a','real name','__proto__','../oops','abcdefghijklmnopq'])assert.equal(registry.reserve(bad,'Fern'),null)
    const a=registry.reserve('CopperFox','Fern')
    const next=profiles(file)
    assert.equal(next.reserve('copperfox','Tide'),null)
    assert.equal(next.reserve('copperfox','Tide',a.secret).username,'CopperFox')
    assert.equal(next.find('CopperFox').skin,'Tide')
  }finally{rmSync(dir,{recursive:true,force:true})}
})
test('shop text resolves NBT extras and price lines without serializing objects',()=>{
  const line=text=>({type:'compound',value:{text:{type:'string',value:''},extra:{type:'list',value:{type:'string',value:[text]}}}})
  assert.equal(tooltip(line('RAW COPPER'),[line('$2.50 each'),line('Shift: sell up to 32')]),'RAW COPPER\n$2.50 each\nShift: sell up to 32')
})
import {loginGuard} from './login.mjs'
import {once} from 'node:events'
test('only forward a complete protocol 774 login for the assigned seat',async()=>{
  const header=Buffer.from(handshake.subarray(0,-2))
  header[header.length-1]=2
  const body=Buffer.concat([Buffer.from([23,0,5]),Buffer.from('Lab01'),Buffer.alloc(16)])
  const guard=loginGuard('Lab01')
  const output=[]
  guard.on('data',chunk=>output.push(chunk))
  guard.write(header)
  guard.write(body.subarray(0,5))
  assert.equal(output.length,0)
  guard.end(body.subarray(5))
  await once(guard,'end')
  assert.deepEqual(Buffer.concat(output),Buffer.concat([header,body]))
  for(const invalid of [Buffer.concat([header,body]),handshake]){
    const wrong=loginGuard('Lab02')
    const failed=once(wrong,'error')
    wrong.end(invalid)
    await failed
    assert.equal(wrong.readableLength,0)
  }
})

import {sameBrowserOrigin} from './origin.mjs'
test('Codespaces proxy origin rewriting preserves same-origin WebSockets only',()=>{
  const expected='https://class-demo-8080.app.github.dev'
  const local='http://localhost:8080'
  assert.ok(sameBrowserOrigin({origin:expected},expected))
  assert.ok(sameBrowserOrigin({origin:local,'sec-fetch-site':'same-origin'},expected))
  assert.ok(sameBrowserOrigin({'sec-fetch-site':'same-origin'},expected))
  assert.equal(sameBrowserOrigin({origin:local},expected),false)
  for(const site of ['same-site','cross-site']){
    assert.equal(sameBrowserOrigin({origin:local,'sec-fetch-site':site},expected),false)
    assert.equal(sameBrowserOrigin({origin:expected,'sec-fetch-site':site},expected),false)
  }
  assert.equal(sameBrowserOrigin({origin:'https://other.example','sec-fetch-site':'same-origin'},expected),false)
})

import {issueTicket,claimTicket} from './tickets.mjs'
test('guest tickets are short-lived, single-use, and scoped to a free seat',()=>{
  const guests=[{},{}]
  const ticket=issueTicket(guests[1],0)
  assert.equal(claimTicket(guests,'',1),undefined)
  assert.equal(claimTicket(guests,ticket,100),guests[1])
  assert.equal(claimTicket(guests,ticket,101),undefined)
  const expired=issueTicket(guests[0],0)
  assert.equal(claimTicket(guests,expired,30000),undefined)
  const busy=issueTicket(guests[1])
  guests[1].socket={}
  assert.equal(claimTicket(guests,busy),undefined)
})

import {attachWrestling} from '../src/wrestling.mjs'
import {EventEmitter} from 'node:events'
test('wrestling keys require a server HUD, leave WASD alone and release on chat or blur',t=>{
  const client=Object.assign(new EventEmitter(),{state:'play'})
  const sent=[]
  client.write=(type,payload)=>{
    assert.equal(type,'custom_payload')
    assert.equal(payload.channel,'club:wrestle')
    sent.push(payload.data.readUInt16BE())
  }
  let play=true
  globalThis.window=new EventTarget()
  globalThis.document=Object.assign(new EventTarget(),{
    createElement:()=>({style:{},append(){},remove(){},getContext(){return null}}),
    body:{append(){}}
  })
  t.after(()=>{
    client.emit('end')
    delete globalThis.window
    delete globalThis.document
  })
  attachWrestling(client,()=>play)
  const key=(code,type='keydown')=>window.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}))
  assert.ok(key('KeyJ'))
  client.emit('custom_payload',{channel:'club:wrestle',data:Buffer.from('Neutral')})
  for(const letter of 'WASD')assert.ok(key('Key'+letter))
  assert.deepEqual(sent,[])
  for(const [i,k] of [...'YUIGHJKLNM,'].entries()){
    const code=k===','?'Comma':'Key'+k
    assert.equal(key(code),false)
    assert.equal(sent.at(-1),1<<i)
    key(code,'keyup')
    assert.equal(sent.at(-1),0)
  }
  key('KeyM')
  key('KeyJ')
  assert.equal(sent.at(-1),544)
  play=false
  assert.ok(key('KeyH'))
  assert.equal(sent.at(-1),0)
  play=true
  key('KeyI')
  window.dispatchEvent(new Event('blur'))
  assert.equal(sent.at(-1),0)
  client.emit('end')
  assert.ok(key('KeyJ'))
})

import {poseController, targetPose, wrestlingView} from '../src/wrestlingPoses.mjs'

test('all wrestling positions have cameras, with upward back and downward cover',()=>{
  const positions='STANCE TIE SHOT SPRAWL LOAD LIFT AIR DRIVE LAND RIDE BASE BELLY TURN SIDE BACK BRIDGE COVER FLAT SWITCH ROLLED RISE RELEASE'.split(' ')
  for(const name of positions){
    const p=targetPose([1,name,270,88,55,50,1])
    assert.ok(p.eye>0 && Number.isFinite(p.yaw) && Math.abs(p.pitch)<=Math.PI/2,name)
    if(name==='FLAT'||name==='BACK')assert.equal(p.pitch,Math.PI/2)
    if(name==='COVER'||name==='BELLY')assert.ok(p.pitch<0)
  }
  assert.equal(targetPose([1,'SIDE',0,44,0,0,1]).glance,-targetPose([1,'SIDE',0,-44,0,0,-1]).glance)
})
test('local camera locks to the pair, leaves spectators free and releases after a fall',()=>{
  const bot=Object.assign(new EventEmitter(),{entity:{id:7},look(yaw,pitch){Object.assign(this.entity,{yaw,pitch})}})
  const reactive={eyeHeight:1.62,perspective:'third_person_back'}
  const camera=poseController(bot,{playerState:{reactive}},()=>undefined)
  camera.update([[8,'RIDE',0,0,0,0,1]])
  assert.equal(wrestlingView,null)
  camera.update([[7,'FLAT',180,100,0,0,1],[8,'COVER',0,100,0,0,1]])
  assert.equal(reactive.perspective,'first_person')
  assert.equal(bot.entity.pitch,Math.PI/2)
  assert.equal(bot.entity.yaw,Math.PI)
  assert.ok(reactive.eyeHeight<.5)
  camera.update([])
  assert.equal(wrestlingView,null)
  assert.equal(bot.listenerCount('physicsTick'),0)
  assert.equal(reactive.perspective,'third_person_back')
  assert.equal(reactive.eyeHeight,1.62)
  assert.equal(bot.entity.pitch,0)
})

test('only the whistle signal plays a short two-tone cue',t=>{
  const client=Object.assign(new EventEmitter(),{state:'play'})
  const stops=[]
  const param={setValueAtTime(){},linearRampToValueAtTime(){}}
  globalThis.window=Object.assign(new EventTarget(),{
    AudioContext:class {
      state='running'
      currentTime=1
      createGain(){return {connect(){},gain:param}}
      createOscillator(){return {frequency:param,connect(){},start(){},stop(time){stops.push(time)}}}
      async close(){}
    }
  })
  globalThis.document=Object.assign(new EventTarget(),{
    createElement:()=>({style:{},append(){},remove(){}}),body:{append(){}}
  })
  t.after(()=>{client.emit('end');delete globalThis.window;delete globalThis.document})
  attachWrestling(client,()=>true)
  const hud=s=>client.emit('custom_payload',{channel:'club:wrestle',data:Buffer.from(s)})
  hud('Wrestling Match Beginning in 1\t\t[]')
  assert.deepEqual(stops,[])
  hud('GO!\t\t[]\twhistle')
  hud('Neutral\t\t[]')
  assert.deepEqual(stops,[1.37,1.37])
})

import vec3 from 'vec3'
const { Vec3 } = vec3
import { Group } from 'three'
import { project } from '../src/wrestling.mjs'

test('contact tracks midpoint, keeps feet separate and holds camera through rolls', () => {
  const bot = Object.assign(new EventEmitter(), {
    entity: { id: 7, position: new Vec3(10, 65, 3) },
    entities: { 8: { position: new Vec3(12, 65, 3) } },
    look (yaw, pitch) { Object.assign(this.entity, { yaw, pitch }) }
  })
  const reactive = { eyeHeight: 1.62, perspective: 'third_person_front' }
  let shot
  const backend = { updateCamera (...args) { shot = args } }
  function wrestler () {
    const playerObject = new Group()
    playerObject.skin = new Group()
    for (const key of ['head','leftArm','rightArm','leftLeg','rightLeg']) playerObject.skin[key] = new Group()
    return Object.assign(new Group(), { playerObject })
  }
  const local = wrestler(), remote = wrestler()
  const render = () => local.position.set(11, 65, 3)
  const world = { entities: { render, playerEntity: local, entities: { 8: remote } } }
  const camera = poseController(bot, { playerState: { reactive }, backend }, () => world)
  const rows = [[7,'TIE',270,0,0,0,1],[8,'STANCE',90,0,0,0,1]]
  camera.update(rows, 8)
  assert.equal(reactive.perspective, 'third_person_back')
  assert.deepEqual(shot[0], new Vec3(11,65,3))
  const angles = shot.slice(1,3)
  world.entities.render()
  assert.equal(local.position.x, 10)
  assert.equal(local.rotation.y, Math.PI * 1.5)
  assert.equal(remote.rotation.y, Math.PI / 2)
  bot.entities[8].position.z += 1
  camera.update([[7,'FLAT',90,100,0,0,1],[8,'COVER',270,100,0,0,1]], 8)
  assert.deepEqual(shot.slice(1,3), angles)
  assert.ok(shot[0].z > 3)
  assert.equal(bot.entity.pitch, 0)
  camera.update(rows)
  assert.equal(reactive.perspective, 'first_person')
  camera.clear()
  assert.equal(world.entities.render, render)
  assert.equal(local.rotation.y, 0)
  assert.equal(reactive.perspective, 'third_person_front')
})

test('opposing drives point opposite ways in fixed mat coordinates', () => {
  assert.equal(project(0,1,Math.PI * 1.5)[0], 1)
  assert.equal(project(0,1,Math.PI / 2)[0], -1)
  assert.equal(project(1,0,0)[0], 1)
})

import { drawPressure, spherePoint, pressureHint } from '../src/wrestling.mjs'
import { createHash } from 'node:crypto'

test('height and depth are distinct and the two sides agree on mat direction', () => {
  const low = spherePoint(.25,.4,.33,0)
  const high = spherePoint(.25,.4,.91,0)
  assert.equal(low.floor,high.floor)
  assert.ok(low.y > low.floor && high.y < high.floor)
  assert.ok(spherePoint(.25,-.4,.33,0).floor > low.floor)
  const mirrored = spherePoint(-.25,-.4,.33,Math.PI)
  assert.ok(Math.abs(low.x-mirrored.x) < 1e-8 && Math.abs(low.y-mirrored.y) < 1e-8)
  assert.match(pressureHint(2,42,70), /POST/)
  assert.match(pressureHint(2,-65,15), /BRIDGE/)
  assert.match(pressureHint(1,65,50), /COVER/)
})

test('pressure HUD renders finite paths for 1.4 and 1.5 packets', () => {
  const labels = []
  const gradient = { addColorStop () {} }
  const ctx = new Proxy({}, { get (_, key) {
    if (key === 'createRadialGradient') return () => gradient
    if (key === 'fillText') return text => labels.push(text)
    return (...args) => assert.ok(args.every(n => typeof n !== 'number' || Number.isFinite(n)))
  } })
  const packet = [200,-350,300,900,2,-3,2,6,82,12,42,0]
  drawPressure(ctx,packet,0)
  drawPressure(ctx,[...packet,35,5,3,4,-20,2,67],Math.PI)
  assert.ok(labels.includes('1.0 b/s'))
  assert.ok(labels.some(l => l.includes('BRIDGE')))
})

test('wrestling pins a complete source manifest for the launcher', () => {
  const {sources, sha256} = catalog.wrestling
  assert.equal(createHash('sha256').update(JSON.stringify(sources)).digest('hex'), sha256)
  for (const name of ['Bout','Check','Wrestling','Mat']) assert.match(sources['src/club/'+name+'.java'], /^[a-f0-9]{64}$/)
  assert.match(sources['plugin.yml'], /^[a-f0-9]{64}$/)
})

test('a posted wrestler visibly rotates before back exposure', () => {
  const base = angle => targetPose([3,'BASE',90,angle,0,0,1])
  assert.equal(base(0).twist, 0)
  assert.ok(base(30).lean > base(0).lean)
  assert.equal(base(30).twist, -base(-30).twist)
  assert.equal(base(55).twist, targetPose([3,'SIDE',90,55,0,0,1]).twist)
})
