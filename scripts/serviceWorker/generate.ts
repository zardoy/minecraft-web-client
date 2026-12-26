import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { globSync } from 'glob'

/**
 * The list is made from the build output, so a new worker or asset of the app is saved for offline use without a change here.
 * Folders other than static/ are not saved (menu backgrounds, entity textures).
 */
const APP_FILES = ['*', 'static/**/*']
const NOT_SAVED = [
    'service-worker.js',
    'version.txt', // asks the server if there is a newer version
    '*.html', // index.html is saved as `./`, the others are separate pages
    '*.zip', // gendata-ext.zip: big and optional
    'threeWorker.js', // experimental renderer, 4 MB
    '**/*.map', '**/*.LICENSE.txt', 'stats-*.json',
]
/** content hash in the name: the file never changes */
const isHashed = (file: string) => file.startsWith('static/') || /\.[\da-f]{8,}\.\w+$/.test(file)

const readTemplate = (name: string) => fs.readFileSync(path.join(__dirname, name), 'utf8')

/** Writes `service-worker.js` for the build in `distDir`: the offline worker, or one that removes the worker of an earlier build */
export const generateServiceWorker = (distDir: string, enabled: boolean) => {
    const output = path.join(distDir, 'service-worker.js')
    if (!enabled) {
        fs.writeFileSync(output, readTemplate('disabled.js'))
        return
    }

    const files = globSync(APP_FILES, { cwd: distDir, nodir: true, posix: true, ignore: NOT_SAVED }).sort()
    const hashed = files.filter(isHashed)
    const plain = files.filter(file => !isHashed(file))
    const id = crypto.createHash('md5')
    for (const file of ['index.html', ...plain]) id.update(fs.readFileSync(path.join(distDir, file)))
    // the page is saved as `./`: that is the address people open, some hosts redirect /index.html to it
    const build = { id: id.digest('hex'), hashed, plain: ['./', ...plain] }
    fs.writeFileSync(output, `const BUILD = ${JSON.stringify(build)}\n${readTemplate('worker.js')}`)

    const size = ['index.html', ...files].reduce((sum, file) => sum + fs.statSync(path.join(distDir, file)).size, 0)
    console.log(`service worker: ${files.length + 1} files, ${(size / 1024 / 1024).toFixed(1)} MB for offline use`)
}
