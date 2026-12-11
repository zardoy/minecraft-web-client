import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {createServer,connect} from 'node:net'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
const root=new URL('../',import.meta.url)
const listener=createServer()
listener.listen(0,'127.0.0.1')
await once(listener,'listening')
const port=listener.address().port
await new Promise(resolve=>listener.close(resolve))
const base='http://127.0.0.1:'+port
const child=spawn(process.execPath,['tigercraft/host.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'})
let logs=''
child.stdout.on('data',x=>logs+=x)
child.stderr.on('data',x=>logs+=x)
async function ready(){
  for(let i=0;i<50;i++){
    if(child.exitCode!==null)throw Error(logs)
    try{if((await fetch(base+'/healthz',{signal:AbortSignal.timeout(300)})).ok)return}catch{}
    await new Promise(r=>setTimeout(r,100))
  }
  throw Error('Host not ready: '+logs)
}
function upgrade(path,origin){
  return new Promise((resolve,reject)=>{
    const chunks=[]
    const sock=connect(port,'127.0.0.1',()=>sock.write('GET '+path+' HTTP/1.1\r\nHost: 127.0.0.1:'+port+'\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: '+randomBytes(16).toString('base64')+'\r\nOrigin: '+origin+'\r\n\r\n'))
    sock.setTimeout(3000,()=>sock.destroy(Error('timeout')))
    sock.on('error',reject);sock.on('data',x=>chunks.push(x));sock.on('end',()=>{sock.end();resolve(Buffer.concat(chunks))})
  })
}
test('milestone 1 host and restricted WebSocket diagnostic',async()=>{
  try{
    await ready()
    const response=await fetch(base+'/')
    assert.equal(response.status,200)
    assert.match(await response.text(),/TigerCraft 2.0/)
    assert.equal(response.headers.get('cross-origin-opener-policy'),'same-origin')
    assert.equal(response.headers.get('cross-origin-embedder-policy'),'require-corp')
    const health=await (await fetch(base+'/healthz')).json()
    assert.equal(health.protocol,774);assert.equal(health.gameReady,false);assert.equal(health.relayReady,false)
    for(const path of ['/api/vm/net/connect','/dist/index.html','/package.json','/../.git/config','/proxy','/config.json'])assert.equal((await fetch(base+path)).status,404,path)
    assert.equal((await fetch(base+'/healthz',{method:'POST'})).status,405)
    const ok=await upgrade('/ws-probe',base)
    assert.match(ok.toString(),/^HTTP\/1.1 101/);assert.match(ok.toString(),/tigercraft-ws-ok/)
    assert.match((await upgrade('/ws-probe','https://example.org')).toString(),/^HTTP\/1.1 403/)
    assert.match((await upgrade('/api/vm/net/connect?host=127.0.0.1&port=25565',base)).toString(),/^HTTP\/1.1 403/)
  }finally{
    if(child.exitCode===null){const exited=once(child,'exit');child.kill();await exited}
  }
})
