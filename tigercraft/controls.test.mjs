import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import loader from './input-map-loader.cjs'

function transform(path) {
  return loader.call({resourcePath:path},readFileSync(new URL('../node_modules/'+path,import.meta.url),'utf8'))
}
test('a touchscreen Chromebook with a fine pointer uses mouse slots',()=>{
  const source=transform('minecraft-inventory/src/hooks/useMobile.ts')
  const detect=new Function('window','navigator',source.slice(source.indexOf('function detectMobile'),source.indexOf('export function')).replace(': boolean','')+';return detectMobile()')
  for(const fine of [true,false]){
    assert.equal(detect({ontouchstart:null,matchMedia:q=>({matches:q.includes('fine')?fine:true})},{maxTouchPoints:10}),!fine)
  }
})
test('frame zero uses the map path and mounted Shift sends shift',()=>{
  assert.match(transform('minecraft-renderer/src/three/entities.ts'),/if \(mapNumber != null\)/)
  assert.match(transform('mineflayer/lib/plugins/entities.js'),/function dismount \(\)[\s\S]{0,300}shift: true/)
})
