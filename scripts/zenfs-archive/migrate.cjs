// 1) seed the old BrowserFS IndexedDB with real BrowserFS, 2) load the app, 3) compare files in ZenFS /data
const { chromium } = require(process.argv[2])
const fs = require('fs')
const bfsSrc = fs.readFileSync(process.argv[3], 'utf8')
const ORIGIN = process.env.ORIGIN || 'http://localhost:8091'
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const page = await context.newPage()
  const logs = []
  page.on('console', m => { if (/fs migration|zenfs|Failed|error/i.test(m.text())) logs.push(m.type() + ': ' + m.text().slice(0, 300)) })
  page.on('pageerror', e => logs.push('pageerror: ' + e.message))
  await page.route(ORIGIN + '/__seed', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' }))
  await page.goto(ORIGIN + '/__seed')
  await page.addScriptTag({ content: `var module = { exports: {} }; var exports = module.exports;\n${bfsSrc}\nwindow.BrowserFS = module.exports;` })
  const seeded = await page.evaluate(async () => {
    const BFS = window.BrowserFS
    await new Promise((res, rej) => BFS.configure({ fs: 'MountableFileSystem', options: { '/data': { fs: 'IndexedDB' } } }, e => e ? rej(e) : res()))
    const bfs = BFS.BFSRequire('fs')
    const Buffer = BFS.BFSRequire('buffer').Buffer
    const p = (fn, ...a) => new Promise((res, rej) => bfs[fn](...a, (e, r) => e ? rej(e) : res(r)))
    const files = {}
    const rand = n => { const b = Buffer.alloc(n); for (let i = 0; i < n; i++) b[i] = (i * 31 + n) & 255; return b }
    const put = async (path, data) => { await p('writeFile', path, data); files[path] = Array.from(data.slice(0, 16)).join(',') + '|' + data.length }
    await p('mkdir', '/data/worlds')
    await p('mkdir', '/data/worlds/My World ü')
    await p('mkdir', '/data/worlds/My World ü/region')
    await p('mkdir', '/data/worlds/Empty')
    await p('mkdir', '/data/resourcePacks')
    await put('/data/worlds/My World ü/level.dat', rand(1234))
    await put('/data/worlds/My World ü/region/r.0.0.mca', rand(3 * 1024 * 1024 + 17))
    await put('/data/worlds/My World ü/region/r.-1.0.mca', rand(8192))
    await put('/data/worlds/My World ü/empty.txt', Buffer.alloc(0))
    await put('/data/resourcePacks/pack.json', Buffer.from(JSON.stringify({ name: 'тест' })))
    return files
  })
  console.log('seeded', Object.keys(seeded).length, 'files with BrowserFS')
  const dbsBefore = await page.evaluate(async () => (await indexedDB.databases()).map(d => d.name))
  console.log('databases before:', dbsBefore.join(', '))

  // load the app: migration runs before fsReady
  await page.goto(ORIGIN + '/')
  await page.waitForFunction(() => window.miscUiState?.fsReady, null, { timeout: 120000 })
  const check = async () => page.evaluate(async files => {
    const out = {}
    for (const path of Object.keys(files)) {
      try {
        const data = await window.fs.promises.readFile(path)
        out[path] = Array.from(data.slice(0, 16)).join(',') + '|' + data.length
      } catch (e) { out[path] = 'ERR ' + e.code + ' ' + e.message }
    }
    return {
      out,
      marker: await window.fs.promises.readFile('/data/.migrated-from-browserfs.json', 'utf8').catch(e => 'ERR ' + e.message),
      dirs: await window.fs.promises.readdir('/data/worlds'),
      empty: await window.fs.promises.readdir('/data/worlds/Empty'),
      mtime: (await window.fs.promises.stat('/data/worlds/My World ü/level.dat')).mtimeMs,
      singleplayerAvailable: window.miscUiState.singleplayerAvailable,
      dbs: (await indexedDB.databases()).map(d => d.name),
    }
  }, seeded)
  const compare = (r, label) => {
    const bad = Object.keys(seeded).filter(k => seeded[k] !== r.out[k])
    console.log(`[${label}] files matching: ${Object.keys(seeded).length - bad.length}/${Object.keys(seeded).length}`, bad.map(k => `${k}: want ${seeded[k]} got ${r.out[k]}`).join('\n'))
    console.log(`[${label}] marker:`, r.marker, '| worlds:', r.dirs.join(', '), '| Empty dir:', JSON.stringify(r.empty), '| level.dat mtime:', new Date(r.mtime).toISOString(), '| singleplayer:', r.singleplayerAvailable, '| dbs:', r.dbs.join(', '))
  }
  compare(await check(), 'first load')
  // the user deletes a world after migration: a reload must not bring it back
  await page.evaluate(() => window.fs.promises.unlink('/data/worlds/My World ü/region/r.-1.0.mca'))
  await page.reload()
  await page.waitForFunction(() => window.miscUiState?.fsReady, null, { timeout: 120000 })
  const after = await page.evaluate(() => window.fs.promises.readdir('/data/worlds/My World ü/region'))
  console.log('[reload] region files after deleting one (should be only r.0.0.mca):', after.join(', '))
  console.log('logs:\n' + logs.slice(0, 20).join('\n'))
  await browser.close()
})().catch(e => { console.error('TEST FAILED', e); process.exit(1) })
