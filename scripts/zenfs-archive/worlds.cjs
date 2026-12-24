const { chromium } = require(process.argv[2] + '/node_modules/playwright')
const AdmZip = require(process.argv[2] + '/node_modules/adm-zip')
const ORIGIN = process.env.ORIGIN || 'http://localhost:8091'
const errors = []
const allLogs = new Map()
const watch = (page, label) => {
  const logs = []
  allLogs.set(page, logs)
  page.on('console', m => logs.push(`${m.type()}: ${m.text().slice(0, 300)}`))
  page.on('dialog', d => { logs.push('DIALOG: ' + d.message()); void d.dismiss() })
  page.on('console', m => {
    const t = m.text()
    if ((m.type() === 'error' || m.type() === 'warning') && /ENO|EROFS|EAGAIN|EIO|fs\.|zenfs|ZenFS|region|level\.dat|Not implemented|EBUSY|EINVAL/i.test(t)) errors.push(`[${label}] ${m.type()}: ${t.slice(0, 400)}`)
  })
  page.on('pageerror', e => errors.push(`[${label}] pageerror: ${e.message.slice(0, 400)}`))
}
const checkBlock = async (page, label) => {
  await page.waitForFunction(() => window.bot.blockAt(window.bot.entity.position.offset(3, -1, 3))?.name !== undefined, null, { timeout: 30000 }).catch(() => {})
  const name = await page.evaluate(() => window.bot.blockAt(window.bot.entity.position.constructor ? new (window.bot.entity.position.constructor)(3, 4, 3) : null)?.name)
  console.log(`[${label}] block at 3 4 3: ${name}`)
}
const waitSpawn = async (page, label) => {
  const t = Date.now()
  try {
    await page.waitForFunction(() => window.bot?.entity?.position && window.miscUiState?.gameLoaded, null, { timeout: 60000 })
  } catch (e) {
    console.log(`[${label}] NO SPAWN. state:`, await page.evaluate(() => JSON.stringify({ fsReady: window.miscUiState?.fsReady, appConfig: !!window.miscUiState?.appConfig, gameLoaded: window.miscUiState?.gameLoaded, bot: !!window.bot, server: !!window.localServer, text: document.body.innerText.slice(0, 300), url: location.href })))
    console.log('fs state:', await page.evaluate(async () => {
      const r = {}
      const tryIt = async (k, fn) => { try { r[k] = await fn() } catch (e) { r[k] = 'ERR ' + e.code + ' ' + e.message } }
      await tryIt('worlds', () => window.fs.promises.readdir('/data/worlds'))
      await tryIt('statT', async () => (await window.fs.promises.stat('/data/worlds/T')).isDirectory())
      await tryIt('T', () => window.fs.promises.readdir('/data/worlds/T'))
      await tryIt('levelDat', async () => (await window.fs.promises.readFile('/data/worlds/T/level.dat')).length)
      return JSON.stringify(r)
    }))
    console.log((allLogs.get(page) ?? []).filter(l => !/Failed to load resource|onItemPlace handler/.test(l)).slice(-40).join('\n'))
    throw e
  }
  const pos = await page.evaluate(() => window.bot.entity.position.toString())
  console.log(`[${label}] spawned in ${((Date.now() - t) / 1000).toFixed(1)}s at ${pos}`)
}
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
  const context = await browser.newContext({ serviceWorkers: 'block' })
  let page = await context.newPage()
  watch(page, 'create')
  await page.goto(ORIGIN + '/')
  await page.waitForFunction(() => window.miscUiState?.fsReady, null, { timeout: 120000 })
  // same as the Create World button
  await page.evaluate(async () => {
    await window.fs.promises.mkdir('/data/worlds/T', { recursive: true })
    window.dispatchEvent(new CustomEvent('singleplayer', { detail: { levelName: 'T', generation: { name: 'superflat', options: { seed: 12345 } }, worldFolder: '/data/worlds/T', gameMode: 1 } }))
  })
  await waitSpawn(page, 'create')
  await page.waitForTimeout(3000)
  await page.evaluate(() => window.bot.chat('/setblock 3 4 3 diamond_block'))
  await page.waitForTimeout(1500)
  await checkBlock(page, 'create')
  await page.evaluate(async () => {
    const s = window.localServer
    await Promise.all([s.writeLevelDat(), s.savePlayersSingleplayer?.(), s.overworld.saveNow()])
  })
  const files = await page.evaluate(async () => {
    const out = {}
    const walk = async dir => {
      for (const name of await window.fs.promises.readdir(dir)) {
        const p = `${dir}/${name}`
        const st = await window.fs.promises.stat(p)
        if (st.isDirectory()) await walk(p)
        else out[p.replace('/data/worlds/T/', '')] = Array.from(await window.fs.promises.readFile(p))
      }
    }
    await walk('/data/worlds/T')
    return out
  })
  console.log('[create] saved files:', Object.entries(files).map(([k, v]) => `${k} (${v.length})`).join(', '))

  // reload the saved world from /data
  await page.close()
  page = await context.newPage()
  watch(page, 'loadSave')
  await page.goto(ORIGIN + '/?loadSave=T')
  await waitSpawn(page, 'loadSave')
  await checkBlock(page, 'loadSave')
  await page.close()

  // the same world as a zip (?map=) and as an http folder (?mapDir=)
  const zip = new AdmZip()
  for (const [p, data] of Object.entries(files)) zip.addFile(`T/${p}`, Buffer.from(data))
  const zipBuf = zip.toBuffer()
  const index = {}
  for (const p of Object.keys(files)) {
    let node = index
    const parts = p.split('/')
    for (const part of parts.slice(0, -1)) node = node[part] ??= {}
    node[parts.at(-1)] = null
  }
  const cors = { 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' }
  const requested = []
  await context.route('https://maps.test/**', async route => {
    const req = route.request()
    const url = new URL(req.url())
    requested.push(`${req.method()} ${url.pathname} ${req.headers()['range'] ? 'range' : ''}`)
    if (url.pathname === '/world.zip') return route.fulfill({ body: zipBuf, headers: { ...cors, 'Content-Type': 'application/zip' } })
    if (url.pathname === '/index.json') return route.fulfill({ body: JSON.stringify({ baseUrl: 'https://maps.test/w', index }), headers: { ...cors, 'Content-Type': 'application/json' } })
    const key = decodeURIComponent(url.pathname.replace(/^\/w\//, ''))
    if (files[key]) return route.fulfill({ body: Buffer.from(files[key]), headers: { ...cors, 'Content-Type': 'application/octet-stream' } })
    return route.fulfill({ status: 404, headers: cors, body: '' })
  })
  page = await context.newPage()
  watch(page, 'zip')
  await page.goto(ORIGIN + '/?map=' + encodeURIComponent('https://maps.test/world.zip'))
  await waitSpawn(page, 'zip')
  await checkBlock(page, 'zip')
  // a read-only world must not break on writes
  await page.evaluate(async () => { await window.localServer.overworld.saveNow() })
  await page.close()

  page = await context.newPage()
  watch(page, 'mapDir')
  await page.goto(ORIGIN + '/?mapDir=' + encodeURIComponent('https://maps.test/index.json'))
  await waitSpawn(page, 'mapDir')
  await checkBlock(page, 'mapDir')
  console.log('[mapDir] requests:', requested.filter(r => !r.includes('world.zip')).join(' | '))
  await page.close()
  console.log(errors.length ? 'fs-related console errors:\n' + errors.join('\n') : 'no fs-related console errors')
  await browser.close()
})().catch(e => { console.error('TEST FAILED', e.message); console.log(errors.join('\n')); process.exit(1) })
