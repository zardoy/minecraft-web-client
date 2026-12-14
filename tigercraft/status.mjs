import {connect} from 'node:net'
import {fileURLToPath} from 'node:url'

// Minecraft status only. The browser supplies neither destination nor packet data.
export const handshake=Buffer.from([16,0,0x86,6,9,...Buffer.from('localhost'),0x63,0xdd,1,1,0])
export function parseStatus(buf) {
  let pos=0
  function read() {
    let result=0
    for(let shift=0;shift<21;shift+=7) {
      if(pos>=buf.length)return
      const byte=buf[pos++]
      result|=(byte&127)<<shift
      if(!(byte&128))return result
    }
    throw Error('Oversized field')
  }
  const length=read()
  if(length===undefined || pos+length>buf.length)return
  const end=pos+length
  if(read()!==0 || read()!==end-pos)throw Error('Invalid status')
  const {version,players}=JSON.parse(buf.toString('utf8',pos,end))
  if(version.protocol!==774 || players.max!==20)throw Error('Unexpected protocol or capacity')
  return {protocol:774,capacity:20}
}
export function ping() {
  return new Promise((resolve,reject)=>{
    const socket=connect(25565,'127.0.0.1',()=>socket.write(handshake))
    let buf=Buffer.alloc(0)
    socket.setTimeout(4000,()=>socket.destroy(Error('Timeout')))
    socket.on('error',reject)
    socket.on('close',()=>reject(Error('No status')))
    socket.on('data',chunk=>{
      try {
        buf=Buffer.concat([buf,chunk])
        if(buf.length>131072)throw Error('Oversized status')
        const result=parseStatus(buf)
        if(result){resolve(result);socket.destroy()}
      } catch(e){socket.destroy(e)}
    })
  })
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const results=await Promise.allSettled(Array.from({length:20},ping))
  const passed=results.filter(r=>r.status==='fulfilled').length
  console.log(passed+'/20 concurrent protocol 774 status replies (no player logins)')
  if(passed!==20)process.exitCode=1
}
