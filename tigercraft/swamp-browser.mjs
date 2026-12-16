import { build } from 'esbuild'
import { expect } from '@playwright/test'

// Exercise the actual shaders and journal in Playwright's Chromium, without
// depending on a running Minecraft server or fetching an external asset.
export async function verifySwamp (page) {
  await page.route('**/swamp-test', route => route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><body></body>' }))
  await page.route('**/swamp-forms.png', route => route.fulfill({ path: 'assets/Great-Swamp-Forms.png' }))
  await page.goto('/swamp-test')
  const bundle = await build({
    stdin: {
      contents: `
        import * as THREE from 'three'
        import { forms } from './src/swampCatalog.mjs'
        import { model } from './src/swamp.mjs'
        import { journalUI } from './src/swampJournal.mjs'
        window.fixture = { THREE, forms, model, journalUI }
      `,
      resolveDir: process.cwd()
    },
    write: false, bundle: true, platform: 'browser', format: 'iife'
  })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const frames = await page.evaluate(() => {
    const { THREE, forms, model, journalUI } = window.fixture
    const gpu = new THREE.WebGLRenderer({ antialias: false })
    gpu.setSize(128, 128)
    const gl = gpu.getContext(), pixels = new Uint8Array(128 * 128 * 4)
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 20)
    scene.background = new THREE.Color(0x0000ff)
    scene.fog = new THREE.Fog(0x0000ff, .01, 1)
    const entity = new THREE.Group()
    scene.add(entity)
    let count = 0
    for (const key of ['fernie', 'hybird', 'jaws', 'lily', 'tigley', 'pede']) {
      const rig = model(entity, forms[key])
      rig.update(150, false)
      const box = new THREE.Box3().setFromObject(entity)
      const center = box.getCenter(new THREE.Vector3())
      camera.zoom = 1.8 / box.getSize(new THREE.Vector3()).length()
      camera.updateProjectionMatrix()
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4
        camera.position.set(6 * Math.sin(a), i % 2 ? 2 : -.8, 6 * Math.cos(a)).add(center)
        camera.lookAt(center)
        gpu.render(scene, camera)
        gl.readPixels(0, 0, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        const palette = new Set()
        let painted = 0
        for (let j = 0; j < pixels.length; j += 4) {
          if (pixels[j] + pixels[j + 1] === 0) continue
          palette.add(pixels[j] * 65536 + pixels[j + 1] * 256 + pixels[j + 2])
          painted++
        }
        if (painted < 120 || palette.size < 3 || gl.getError() !== gl.NO_ERROR) throw Error(key + ' view ' + i + ' • ' + painted + ' pixels, ' + palette.size + ' colors')
        count++
      }
      rig.dispose()
    }
    gpu.dispose()
    const stack = []
    const ui = journalUI({ activeModalStack: stack, showModal: m => stack.push(m), hideModal: () => stack.pop() }, bytes => { window.order = bytes }, () => false)
    ui.show(['p|fernie|8abc8966-a119-4015-84b1-c30cf137b624|73|13|4|34|0', 'd|lily|1'])
    return count
  })
  expect(frames).toBe(48)
  await page.getByRole('button', { name: /Field guide/ }).click()
  await page.getByRole('button', { name: /LilyPaint/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Base stats')
  await expect(page.getByRole('dialog')).not.toContainText('Lv ')
  await expect(page.getByRole('img')).toHaveCSS('background-image', /swamp-forms.png/)
  await page.getByRole('button', { name: /Party 1/ }).click()
  await page.getByRole('button', { name: /Fernie/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Lv 13')
  await page.getByRole('button', { name: 'Call', exact: true }).click()
  expect(await page.evaluate(() => window.order[0])).toBe(7)
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
