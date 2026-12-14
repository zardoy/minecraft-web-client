import http from 'node:http'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import {attachBridge} from './bridge.mjs'
import {handshake,parseStatus} from './status.mjs'

const server=http.createServer((_,res)=>res.writeHead(404).end())
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
const cookie='probe='+randomBytes(32).toString('hex')
const close=attachBridge(server,origin,req=>req.headers.cookie===cookie)
function probe(from=origin,path='/play?client_mcraft=',token=cookie) {
  return new Promise((resolve,reject)=>{
    const ws=new WebSocket(origin.replace('http','ws')+path,{origin:from,headers:{Cookie:token},handshakeTimeout:5000})
    let buf=Buffer.alloc(0)
    const timer=setTimeout(()=>ws.terminate(),8000)
    ws.on('error',reject)
    ws.on('close',()=>{clearTimeout(timer);reject(Error('Closed before status'))})
    ws.on('open',()=>ws.send(handshake))
    ws.on('message',data=>{
      try {
        buf=Buffer.concat([buf,data])
        if(parseStatus(buf)){resolve();ws.close()}
      } catch(e){reject(e);ws.terminate()}
    })
  })
}
try {
  await assert.rejects(probe('https://example.org'),/403/)
  await assert.rejects(probe(origin,'/play?host=example.org'),/403/)
  await assert.rejects(probe(origin,undefined,'invalid'),/403/)
  await Promise.all(Array.from({length:20},()=>probe()))
  console.log('20/20 local WebSocket → Paper status replies. Origin, destination override and missing admission rejected. No logins tested.')
} finally {close();server.close()}
