import express from 'express'
import compression from 'compression'
import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {seats} from './paper.mjs'
import {ping} from './status.mjs'
import {attachBridge} from './bridge.mjs'

const space=process.env.CODESPACE_NAME
const origin=space?'https://'+space+'-8080.'+(process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN||'app.github.dev'):'http://127.0.0.1:8080'
const code=randomBytes(5).toString('hex')
const guests=seats().map(({name})=>({username:name}))
const gate=readFileSync('tigercraft/join.html','utf8')
function seat(req){
  const token=req.headers.cookie?.match(/(?:^|;\s*)tc_guest=([0-9a-f]{64})(?:;|$)/)?.[1]
  if(token)return guests.find(g=>g.token===token&&(g.socket||Date.now()-g.last<600000))
}
const app=express()
app.disable('x-powered-by')
app.use((req,res,next)=>{
  res.set({
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin',
    'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp',
    'Permissions-Policy':'microphone=(), camera=(), geolocation=()',
    'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' blob: data: "+origin.replace(/^http/,'ws')+"; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  })
  next()
})
let ready=false
async function check(){
  try{await ping();if(!ready)console.log('Paper responding. Open '+origin+' • Class code: '+code);ready=true}
  catch{ready=false}
  setTimeout(check,3000).unref()
}
check()
app.get('/healthz',(_,res)=>res.json({paper:ready,protocol:774}))
app.post('/join',express.urlencoded({extended:false,limit:'256b'}),(req,res)=>{
  const fail=message=>res.status(403).send(gate.replace('<!--message-->',message))
  if(req.headers.origin!==origin||typeof req.body?.code!=='string'||req.body.code.trim().toLowerCase()!==code)return fail('Check the class code and try again.')
  if(!ready)return fail('The world is still starting. Try again shortly.')
  const g=seat(req)||guests.find(g=>!g.token)||guests.find(g=>!g.socket&&Date.now()-g.last>=600000)
  if(!g)return fail('All 20 seats are occupied or reserved.')
  g.token=randomBytes(32).toString('hex')
  g.last=Date.now()
  res.cookie('tc_guest',g.token,{httpOnly:true,secure:!!space,sameSite:'strict',path:'/'})
  res.redirect(303,'/')
})
app.use((req,res,next)=>{
  const g=seat(req)
  if(!g)return req.path==='/'?res.send(gate):res.sendStatus(401)
  if(req.path==='/seat')return res.json({username:g.username})
  // The multiplayer build has no optional sound download.
  if(req.path==='/sounds.js')return res.type('js').send('// Silent classroom profile')
  if(!/^\/[a-zA-Z0-9_./@-]*$/.test(req.path)||/\.map$|\.html$/i.test(req.path))return res.sendStatus(404)
  next()
})
app.use(compression({level:2}))
app.use(express.static('dist',{redirect:false,dotfiles:'deny',setHeaders(res,path){
  if(!path.endsWith('.html'))res.setHeader('Cache-Control','private, max-age=0, must-revalidate')
}}))
const server=http.createServer(app)
attachBridge(server,origin,req=>ready&&seat(req))
server.listen(8080,space?'0.0.0.0':'127.0.0.1',()=>console.log('TigerCraft waiting for Paper on '+origin))
