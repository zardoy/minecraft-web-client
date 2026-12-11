// Teacher-only static preview, never a Minecraft relay or authentication service.
import http from 'node:http'
import {randomBytes,timingSafeEqual} from 'node:crypto'
import {readFileSync,lstatSync} from 'node:fs'
import {resolve,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {sha,inventory,revision,readReview} from './preview-manifest.mjs'
const mimes={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wasm':'application/wasm','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.zip':'application/zip','.gamedata':'application/json','.txt':'text/plain; charset=utf-8','.bin':'application/octet-stream','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav'}
const cookieName='tigercraft_teacher_preview'
const gateHtml='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>TigerCraft private preview</title><style>body{font:17px system-ui;max-width:38rem;margin:4rem auto;padding:1rem;background:#132126;color:white}input,button{font:inherit;padding:.6rem}label{display:block;margin:1rem 0}</style><h1>TigerCraft 2.0</h1><p>Private teacher interface preview. Enter the temporary preview code printed in your Codespace terminal. This is NOT your Minecraft or Microsoft password.</p><form method="post" action="/__preview/unlock"><label>Preview code <input name="code" type="password" required autocomplete="off"></label><button>Open preview</button></form>'
function equal(a,b){return typeof a==='string'&&typeof b==='string'&&a.length===b.length&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))}
export function createPreview({root,files,origins,secure,code=randomBytes(24).toString('hex'),session=randomBytes(32).toString('hex')}){
  const originSet=new Set(origins)
  const headers={'Cache-Control':'no-store','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow','Permissions-Policy':'camera=(), microphone=(), geolocation=()',
    // Upstream uses inline loader code and dynamic protocol code; keep these allowances private.
    'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'"}
  let wrong=0, nextTry=0
  const server=http.createServer({requestTimeout:10000,headersTimeout:8000,maxHeaderSize:8192},async(req,res)=>{
    const send=(status,body='',extra={})=>{res.writeHead(status,{...headers,...extra});res.end(req.method==='HEAD'?undefined:body)}
    try{
      if(req.method==='POST'&&req.url==='/__preview/unlock'){
        if(!originSet.has(req.headers.origin)||!String(req.headers['content-type']||'').startsWith('application/x-www-form-urlencoded'))return send(403,'Forbidden')
        if(Date.now()<nextTry)return send(429,'Wait briefly and retry')
        let raw=''
        for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>512)return send(413,'Too large')}
        if(!equal(new URLSearchParams(raw).get('code'),code)){wrong++;nextTry=Date.now()+Math.min(30000,1000*wrong);return send(403,'Incorrect preview code')}
        wrong=0;nextTry=0
        return send(303,'',{'Location':'/','Set-Cookie':cookieName+'='+session+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600'+(secure?'; Secure':'')})
      }
      if(!['GET','HEAD'].includes(req.method))return send(405,'Method not allowed')
      const auth=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieName+'='))
      const ok=auth.length===1&&equal(auth[0].slice(cookieName.length+1),session)
      if(!ok)return req.url==='/'?send(200,gateHtml,{'Content-Type':mimes['.html']}):send(401,'Preview locked')
      const pathname=decodeURIComponent(new URL(req.url,'http://preview.invalid').pathname)
      const name=pathname==='/'?'index.html':pathname.slice(1)
      if(name.split('/').some(x=>!x||x.startsWith('.')||x.includes('\\'))||name.startsWith('api/')||name.startsWith('__preview/')||name.endsWith('.map')||!Object.hasOwn(files,name))return send(404,'Not found')
      const mime=mimes[extname(name).toLowerCase()]
      if(!mime)return send(404,'Not found')
      const full=resolve(root,name)
      if(!full.startsWith(resolve(root)+'/')||!lstatSync(full).isFile())return send(404,'Not found')
      const contents=readFileSync(full)
      if(contents.length!==files[name].bytes||sha(contents)!==files[name].sha256)return send(409,'Build changed; rebuild before preview')
      return send(200,contents,{'Content-Type':mime,'Content-Length':contents.length})
    }catch{return send(400,'Invalid request')}
  })
  server.maxConnections=48
  server.keepAliveTimeout=3000
  server.on('upgrade',(_req,socket)=>{socket.on('error',()=>socket.destroy());socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')})
  return {server,code}
}
export function loadPreview(){
  const root=resolve('dist'),commit=revision()
  const review=readReview(process.env.TIGERCRAFT_ASSET_REVIEW_FILE,commit)
  const receipt=JSON.parse(readFileSync('.tigercraft/preview.json','utf8'))
  if(receipt.commit!==commit||receipt.review!==review||receipt.mode!=='teacher-interface-only')throw Error('Build receipt is missing or stale. Run --build-client again.')
  const files=inventory(root)
  if(JSON.stringify(files)!==JSON.stringify(receipt.files))throw Error('Build files changed. Rebuild before preview.')
  return {root,files}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {root,files}=loadPreview()
  const port=Number(process.env.PORT||8080)
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port')
  const space=process.env.CODESPACE_NAME
  const domain=process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN||'app.github.dev'
  const origins=['http://127.0.0.1:'+port,'http://localhost:'+port]
  if(space)origins.push('https://'+space+'-'+port+'.'+domain)
  const {server,code}=createPreview({root,files,origins,secure:!!space})
  server.listen(port,'0.0.0.0',()=>{
    console.log('Private teacher interface preview on port '+port+' (keep Codespaces port PRIVATE).')
    console.log('Temporary preview code: '+code)
    console.log('No account sign-in, multiplayer or relay. Stop with Ctrl+C.')
  })
}
