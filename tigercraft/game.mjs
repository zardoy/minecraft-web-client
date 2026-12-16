import {profiles} from './profiles.mjs'
import {textures,skinCatalog} from './skins.mjs'
import {issueTicket,claimTicket} from './tickets.mjs'
import express from 'express'
import compression from 'compression'
import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {ping} from './status.mjs'
import {attachBridge} from './bridge.mjs'

const registry=profiles(process.env.TIGERCRAFT_WORLD+'/profiles.json')
const skins=await textures()
const space=process.env.CODESPACE_NAME
const origin=space?'https://'+space+'-8080.'+(process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN||'app.github.dev'):'http://127.0.0.1:8080'
const guests=Array.from({length:20},()=>({}))
const joinToken=randomBytes(32).toString('hex')
const gate=readFileSync('tigercraft/join.html','utf8').replace('__JOIN_TOKEN__',joinToken).replace('__SKIN_CATALOG__',JSON.stringify(skinCatalog(skins)))
const splash=readFileSync('assets/loading-bg.jpg')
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
  try{await ping();if(!ready)console.log('Paper responding. Open '+origin);ready=true}
  catch{ready=false}
  setTimeout(check,3000).unref()
}
check()
app.get('/healthz',(_,res)=>res.json({paper:ready,protocol:774}))
// A same-origin fetch reads the page nonce. No CORS or credentials in the URL.
// GET avoids forwarded form POST checks. Never allocate on a page preview or HEAD.
app.get('/tigercraft-splash.jpg',(_,res)=>res.type('jpg').send(splash))
app.get('/suits/:id',(req,res)=>{
  const png=skins.get(req.params.id)
  if(!png)return res.sendStatus(404)
  res.type('png').send(png)
})
app.get('/guest-session',(req,res)=>{
  const site=req.headers['sec-fetch-site']
  if(req.method!=='GET'||req.headers['x-tigercraft-join']!==joinToken||(site&&site!=='same-origin'))
    return res.status(403).json({reason:'reload'})
  if(!ready)return res.sendStatus(503)
  const name=req.headers['x-player-name']||''
  const suit=req.headers['x-player-suit']
  if(!skins.has(suit))return res.sendStatus(400)
  const previous=seat(req)
  if(previous?.socket)return res.status(409).json({reason:'busy'})
  const g=previous||guests.find(g=>!g.token)||guests.find(g=>!g.socket&&Date.now()-g.last>=600000)
  if(!g)return res.status(409).json({reason:'full'})
  const key=req.headers.cookie?.match(/(?:^|;\s*)tc_profile=([0-9a-f]{64})(?:;|$)/)?.[1]
  const profile=registry.reserve(name,suit,key)
  if(!profile)return res.status(409).json({reason:'name'})
  res.cookie('tc_profile',profile.secret,{httpOnly:true,secure:!!space,sameSite:'strict',path:'/',maxAge:31*86400000})
  g.username=profile.username
  delete g.ticket
  g.token=randomBytes(32).toString('hex')
  g.last=Date.now()
  res.cookie('tc_guest',g.token,{httpOnly:true,secure:!!space,sameSite:'strict',path:'/'})
  res.status(204).end()
})
app.use((req,res,next)=>{
  const g=seat(req)
  if(req.path==='/'&&(!g||req.query.play!=='1'))return res.send(gate)
  if(!g)return res.sendStatus(401)
  if(req.path==='/play-ticket'){
    const site=req.headers['sec-fetch-site']
    if(req.method!=='GET'||req.headers['x-tigercraft-play']!=='1'||(site&&site!=='same-origin'))return res.sendStatus(403)
    if(!ready)return res.sendStatus(503)
    if(g.socket)return res.sendStatus(409)
    g.last=Date.now()
    return res.json({ticket:issueTicket(g)})
  }
  if(req.path.startsWith('/player-skin/')){
    const profile=registry.find(req.path.slice('/player-skin/'.length))
    return res.type('png').send(skins.get(profile?.skin)||skins.get('Ember'))
  }
  if(req.path==='/seat')return res.json({username:g.username})
  // The multiplayer build has no optional sound download.
  if(req.path==='/swamp-forms.png')return res.sendFile('assets/Great-Swamp-Forms.png',{root:process.cwd()})
  if(req.path==='/sounds.js')return res.type('js').send('// Silent classroom profile')
  if(!/^\/[a-zA-Z0-9_./@-]*$/.test(req.path)||/\.map$|\.html$/i.test(req.path))return res.sendStatus(404)
  next()
})
app.use(compression({level:2}))
app.use(express.static('dist',{redirect:false,dotfiles:'deny',setHeaders(res,path){
  if(!path.endsWith('.html'))res.setHeader('Cache-Control','private, max-age=0, must-revalidate')
}}))
const server=http.createServer(app)
attachBridge(server,origin,null,value=>ready&&claimTicket(guests,value))
server.listen(8080,space?'0.0.0.0':'127.0.0.1',()=>console.log('TigerCraft waiting for Paper on '+origin))
