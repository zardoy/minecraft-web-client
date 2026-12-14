import {Transform} from 'node:stream'

// Hold both initial packets until the protocol, login state and assigned seat match.
export function loginGuard(username) {
  let pending=Buffer.alloc(0), admitted=false
  return new Transform({transform(chunk,encoding,done){
    if(admitted)return done(null,chunk)
    pending=Buffer.concat([pending,chunk])
    let i=0
    const incomplete=Symbol()
    function requireBytes(n){if(i+n>pending.length)throw incomplete}
    function integer(){
      let value=0
      for(let shift=0;shift<21;shift+=7){
        requireBytes(1)
        const byte=pending[i++]
        value|=(byte&127)<<shift
        if(byte<128)return value
      }
      throw Error('Invalid length')
    }
    try {
      if(pending.length>4096)throw Error('Oversized login')
      const size=integer(),end=i+size
      requireBytes(size)
      if(integer()!==0||integer()!==774)throw Error('Wrong protocol')
      const host=integer()
      i+=host+2
      if(integer()!==2||i!==end)throw Error('Expected login')
      const next=integer(),finish=i+next
      requireBytes(next)
      if(integer()!==0||integer()!==username.length||i+username.length+16!==finish||
          !pending.subarray(i,i+username.length).equals(Buffer.from(username)))throw Error('Wrong seat')
      admitted=true
      done(null,pending)
      pending=null
    }catch(e){done(e===incomplete?undefined:e)}
  }})
}
