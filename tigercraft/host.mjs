// Milestone 1: a deliberately non-game HTTP/WSS diagnostic. No network relay.
import {ping} from './status.mjs'
import http from 'node:http'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const port = Number(process.env.PORT || 8080)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid port')
const codespace = process.env.CODESPACE_NAME
const domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev'
const allowedOrigins = new Set(['http://localhost:'+port,'http://127.0.0.1:'+port])
if (codespace) allowedOrigins.add('https://'+codespace+'-'+port+'.'+domain)
const page = readFileSync(new URL('./index.html', import.meta.url))
const js = readFileSync(new URL('./probe.js', import.meta.url))
const status = { milestone:1, host:'ready', minecraftVersion:'1.21.11', protocol:774, gameReady:false, authenticationReady:false, relayReady:false, note:'HTTP/WebSocket transport diagnostic only; no game or TCP proxy is exposed.' }
if(process.env.TIGERCRAFT_BACKEND==='1'){
  status.paper='starting'
  const check=async()=>{
    try { await ping(); status.paper='responding' }
    catch { status.paper='waiting' }
    setTimeout(check,5000).unref()
  }
  check()
}
const headers = {
  'Cache-Control':'no-store',
  'Cross-Origin-Opener-Policy':'same-origin',
  'Cross-Origin-Embedder-Policy':'require-corp',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self' wss://"+(codespace ? codespace+'-'+port+'.'+domain : 'localhost:'+port)+" ws://127.0.0.1:"+port+" ws://localhost:"+port+"; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
}
const server = http.createServer({requestTimeout:10000,headersTimeout:8000,maxHeaderSize:8192}, (req,res) => {
  const routes = {'/':[page,'text/html; charset=utf-8'],'/probe.js':[js,'text/javascript; charset=utf-8'],'/healthz':[JSON.stringify(status),'application/json; charset=utf-8']}
  if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405,headers);return res.end()}
  const pathname = req.url
  const route = Object.hasOwn(routes,pathname) ? routes[pathname] : null
  if (!route) {res.writeHead(404,headers);return res.end('Not found')}
  res.writeHead(200,{...headers,'Content-Type':route[1]})
  res.end(req.method==='HEAD' ? undefined : route[0])
})
server.maxConnections = 128
server.keepAliveTimeout = 3000
server.on('upgrade',(req,socket,head)=>{
  socket.on('error',()=>socket.destroy())
  const key=req.headers['sec-websocket-key']
  const validKey=typeof key==='string' && /^[A-Za-z0-9+/]{22}==$/.test(key) && Buffer.from(key,'base64').length===16
  if(req.url!=='/ws-probe' || req.method!=='GET' || !allowedOrigins.has(req.headers.origin) ||
    req.headers.upgrade?.toLowerCase()!=='websocket' || req.headers['sec-websocket-version']!=='13' || !validKey || head.length) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');return
  }
  const accept=crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  const payload=Buffer.from('tigercraft-ws-ok')
  // One small server-to-client text frame and a normal close. Never reads or forwards client data.
  const frame=Buffer.concat([Buffer.from([0x81,payload.length]),payload,Buffer.from([0x88,2,0x03,0xe8])])
  socket.setTimeout(2000,()=>socket.destroy())
  socket.end(Buffer.concat([Buffer.from('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n'),frame]))
})
server.listen(port,'0.0.0.0',()=>console.log('TigerCraft diagnostics listening on port '+port))
