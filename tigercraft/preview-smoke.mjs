// Optional actual main-menu smoke in a fresh headless Chromium, no desktop installation.
import {chromium} from '@playwright/test'
import {once} from 'node:events'
import {createPreview,loadPreview} from './preview.mjs'
const {root,files}=loadPreview()
// Reserve a loopback port then use a fixed origin for the test server.
const {createServer}=await import('node:net')
const reservation=createServer()
reservation.listen(0,'127.0.0.1')
await once(reservation,'listening')
const port=reservation.address().port
await new Promise(resolve=>reservation.close(resolve))
const base='http://127.0.0.1:'+port
const {server,code}=createPreview({root,files,origins:[base],secure:false})
server.listen(port,'127.0.0.1')
await once(server,'listening')
let browser
try{
  browser=await chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const context=await browser.newContext({serviceWorkers:'block'})
  const external=new Set()
  const errors=[]
  await context.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(['http:','https:','ws:','wss:'].includes(url.protocol)&&url.origin!==base){external.add(url.hostname);return route.abort()}
    return route.continue()
  })
  const page=await context.newPage()
  page.on('pageerror',error=>errors.push(error.message.slice(0,200)))
  await page.goto(base)
  await page.locator('input[name=code]').fill(code)
  await page.getByRole('button',{name:'Open preview'}).click()
  await page.locator('[data-test-id="servers-screen-button"]').waitFor({state:'visible',timeout:90000})
  if(await page.locator('[data-test-id="singleplayer-button"]').count())throw Error('Singleplayer control present')
  console.log(JSON.stringify({mainMenuVisible:true,externalRequestHostsBlocked:[...external],pageErrors:errors,gameplayVerified:false},null,2))
  if(errors.length||external.size)process.exitCode=1
}finally{
  await browser?.close()
  server.closeAllConnections()
  await new Promise(resolve=>server.close(resolve))
}
