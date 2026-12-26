import fs from 'fs'
import http from 'http'
import os from 'os'
import path from 'path'
import { test as base, expect, type Page } from '@playwright/test'
import { generateServiceWorker } from '../scripts/serviceWorker/generate'

// The worker of scripts/serviceWorker with a tiny app instead of the real one: updates, offline use and turning it off again

type Site = {
  url: string
  /** replaces everything on the server, like a new deploy */
  deploy: (build: string, serviceWorker?: boolean | string) => void
  /** milliseconds every page and file takes */
  setDelay: (ms: number) => void
  stop: () => Promise<void>
  start: () => Promise<void>
}

const test = base.extend<{ site: Site }>({
  async site ({}, use) { // eslint-disable-line no-empty-pattern
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mwc-sw-'))
    let delay = 0
    const server = http.createServer((req, res) => {
      const file = path.join(dir, new URL(req.url!, 'http://localhost').pathname.replace(/^\/app\//, '').replace(/^$/, 'index.html'))
      setTimeout(() => {
        if (!fs.existsSync(file)) {
          res.writeHead(404).end()
          return
        }
        const types = { '.html': 'text/html', '.js': 'text/javascript' }
        res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'text/plain', vary: 'Accept-Encoding' }).end(fs.readFileSync(file))
      }, delay)
    })
    const listen = async (port: number) => new Promise<void>(resolve => { server.listen(port, 'localhost', resolve) })
    await listen(0)
    const { port } = server.address() as { port: number }

    await use({
      url: `http://localhost:${port}/app/`,
      deploy (build, serviceWorker = true) {
        fs.rmSync(dir, { recursive: true })
        fs.mkdirSync(path.join(dir, 'static'), { recursive: true })
        const files = {
          'index.html': `<title>${build}</title><script src="static/main.${build}.js"></script>`,
          [`static/main.${build}.js`]: `window.build = '${build}'`,
          [`static/lazy.${build}.js`]: `window.lazy = '${build}'`,
          'mesher.js': `// mesher ${build}`,
          'version.txt': build,
        }
        for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content)
        if (typeof serviceWorker === 'string') fs.writeFileSync(path.join(dir, 'service-worker.js'), serviceWorker)
        else generateServiceWorker(dir, serviceWorker)
      },
      setDelay (ms) { delay = ms },
      async stop () {
        server.closeAllConnections()
        await new Promise(resolve => { server.close(resolve) })
      },
      async start () { await listen(port) },
    })
    server.closeAllConnections()
    server.close()
    fs.rmSync(dir, { recursive: true })
  },
})

/** Registers the worker and waits until the current build is saved */
const install = async (page: Page) => page.evaluate(async () => {
  const registration = await navigator.serviceWorker.register('./service-worker.js')
  if (!registration.installing) await registration.update()
  const worker = registration.installing ?? registration.waiting ?? registration.active!
  while (worker.state !== 'activated') await new Promise(resolve => { setTimeout(resolve, 20) }) // eslint-disable-line no-await-in-loop
})
const build = async (page: Page) => page.evaluate(() => (window as any).build)
const text = async (page: Page, file: string) => page.evaluate(async file => fetch(file).then(async r => r.text(), () => 'failed'), file)
const loadLazy = async (page: Page, build: string) => page.evaluate(async build => new Promise(resolve => {
  const script = document.createElement('script')
  script.src = `static/lazy.${build}.js`
  script.onload = () => resolve((window as any).lazy)
  script.onerror = () => resolve('failed')
  document.head.append(script)
}), build)

test('a new build shows on the next load, open tabs of the old one keep working', async ({ page, context, site }) => {
  site.deploy('one')
  await page.goto(site.url)
  await install(page)

  site.deploy('two')
  const newTab = await context.newPage()
  await newTab.goto(site.url)
  expect(await build(newTab)).toBe('two')
  await install(newTab)
  expect(await loadLazy(page, 'one')).toBe('one') // not on the server anymore

  await page.reload()
  expect(await build(page)).toBe('two')
  expect(await text(page, 'mesher.js')).toBe('// mesher two')
})

test('works offline, only with files of one build', async ({ page, site }) => {
  site.deploy('one')
  await page.goto(site.url)
  await install(page)
  await site.stop()

  await page.goto(`${site.url}?singleplayer=1`)
  expect(await build(page)).toBe('one')
  expect(await loadLazy(page, 'one')).toBe('one')
  expect(await text(page, 'mesher.js')).toBe('// mesher one')
  expect(await text(page, 'version.txt')).toBe('failed')
  await site.start()

  // too slow: the saved page, and its other files too although the server has newer ones
  site.deploy('two')
  site.setDelay(4500)
  await page.goto(site.url)
  expect(await build(page)).toBe('one')
  site.setDelay(0)
  expect(await text(page, 'mesher.js')).toBe('// mesher one')
})

test('a build without the service worker removes it', async ({ page, site }) => {
  site.deploy('one')
  await page.goto(site.url)
  await install(page)

  site.deploy('two', false)
  await install(page)
  expect(await loadLazy(page, 'one')).toBe('one')
  await page.goto(site.url)
  expect(await build(page)).toBe('two')
  await page.reload()
  expect(await page.evaluate(async () => [navigator.serviceWorker.controller, (await navigator.serviceWorker.getRegistrations()).length])).toEqual([null, 0])
})

const replacesWorkbox = (serviceWorker: boolean) => {
  test(`replaces the old Workbox worker (new build ${serviceWorker ? 'with' : 'without'} a service worker)`, async ({ page, site }) => {
    // like Workbox: the page itself comes from the cache, so nothing in the new page could help
    site.deploy('one', `
      const NAME = 'workbox-precache-v2-' + registration.scope
      const FILES = ['./', 'static/main.one.js', 'static/lazy.one.js']
      addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES))) })
      addEventListener('activate', e => e.waitUntil(clients.claim()))
      addEventListener('fetch', e => e.respondWith(caches.match(e.request).then(r => r ?? fetch(e.request))))
    `)
    await page.goto(site.url)
    await install(page)

    site.deploy('two', serviceWorker)
    await page.goto(site.url)
    expect(await build(page)).toBe('one')
    await install(page) // the old page does the same after loading
    expect(await loadLazy(page, 'one')).toBe('one')
    await page.goto(site.url)
    expect(await build(page)).toBe('two')
  })
}
replacesWorkbox(true)
replacesWorkbox(false)
