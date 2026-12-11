import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {connect} from 'node:net'
import {createPreview} from './preview.mjs'
import {inventory} from './preview-manifest.mjs'
test('private preview admits only authenticated static files, no proxy',async()=>{
  const root=mkdtempSync(join(tmpdir(),'tigercraft-preview-'))
  let server
  try{
    writeFileSync(join(root,'index.html'),'<h1>Fixture only</h1>')
    writeFileSync(join(root,'config.json'),'{}')
    writeFileSync(join(root,'app.js'),'console.log("fixture")')
    writeFileSync(join(root,'app.js.map'),'{}')
    const files=inventory(root)
    const origin='http://127.0.0.1'
    const {server:s,code}=createPreview({root,files,origins:[origin],secure:false})
    server=s
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const port=server.address().port,base=origin+':'+port
    assert.match(await (await fetch(base)).text(),/Temporary|temporary/)
    assert.equal((await fetch(base+'/app.js')).status,401)
    const unlock=(origin)=>fetch(base+'/__preview/unlock',{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code}),redirect:'manual'})
    assert.equal((await unlock('https://example.org')).status,403)
    const result=await unlock(origin)
    assert.equal(result.status,303)
    const cookie=result.headers.get('set-cookie').split(';')[0]
    assert.match(result.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/)
    const get=path=>fetch(base+path,{headers:{cookie}})
    const page=await get('/')
    assert.match(await page.text(),/Fixture only/)
    assert.match(page.headers.get('content-security-policy'),/connect-src 'self' blob: data:/)
    assert.equal((await get('/app.js')).status,200)
    for(const path of ['/api/vm/net/connect','/app.js.map','/.git/config','/package.json','/proxy'])assert.equal((await get(path)).status,404,path)
    writeFileSync(join(root,'app.js'),'modified')
    assert.equal((await get('/app.js')).status,409)
    const handshake=await new Promise((resolve,reject)=>{
      const socket=connect(port,'127.0.0.1',()=>socket.write('GET /api/vm/net/connect HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n'))
      let output='';socket.setTimeout(2000,()=>socket.destroy(Error('timeout')))
      socket.on('data',chunk=>output+=chunk);socket.on('end',()=>resolve(output));socket.on('error',reject)
    })
    assert.match(handshake,/403 Forbidden/)
    symlinkSync(join(root,'index.html'),join(root,'link.html'))
    assert.throws(()=>inventory(root),/Symlinks/)
  }finally{
    if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
    rmSync(root,{recursive:true,force:true})
  }
})
