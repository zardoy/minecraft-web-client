import test from 'node:test'
import assert from 'node:assert/strict'
import {designs,rawSkin} from './skin-art.mjs'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
test('original gallery skins have unique complete wide-model front faces',()=>{
  assert.equal(Object.keys(designs).length,22)
  const hashes=new Set()
  for(const id of Object.keys(designs)){
    const data=rawSkin(id)
    assert.equal(data.length,64*64*4)
    for(const [x,y,w,h] of [[8,8,8,8],[20,20,8,12],[44,20,4,12],[36,52,4,12],[4,20,4,12],[20,52,4,12]])
      for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)assert.equal(data[(j*64+i)*4+3],255,id)
    hashes.add(data.toString('base64'))
  }
  assert.equal(hashes.size,22)
})
test('join gallery uses server catalog, same-origin artwork and valid script',()=>{
  const page=readFileSync(new URL('./join.html',import.meta.url),'utf8')
  const server=readFileSync(new URL('./game.mjs',import.meta.url),'utf8')
  assert.match(server,/JSON.stringify\(skinCatalog\(skins\)\)/)
  assert.match(server,/app.get\('\/tigercraft-splash.jpg'/)
  assert.match(page,/__SKIN_CATALOG__/)
  assert.match(page,/X-Player-Suit/)
  const script=page.match(/<script>([\s\S]*?)<\/script>/)[1].replace('__SKIN_CATALOG__','[]')
  assert.doesNotThrow(()=>new Script(script))
  const jpg=readFileSync(new URL('../assets/loading-bg.jpg',import.meta.url))
  assert.equal(jpg.readUInt16BE(0),0xffd8)
  assert.equal(jpg.length,489320)
})
