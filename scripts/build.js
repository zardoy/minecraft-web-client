//@ts-check
const fsExtra = require('fs-extra')
const defaultLocalServerOptions = require('../src/defaultLocalServerOptions')
const { globSync } = require('glob')
const fs = require('fs')
const path = require('path')

const prismarineViewerBase = "./node_modules/renderer"

// these files could be copied at build time eg with copy plugin, but copy plugin slows down the config so we copy them there, alternative we could inline it in esbuild config
const filesToCopy = [
    { from: `${prismarineViewerBase}/public/mesher.js`, to: 'dist/mesher.js' },
    { from: './assets/', to: './dist/' },
    { from: './config.json', to: 'dist/config.json' },
    // { from: path.join(entityMcAssets.directory, 'entity'), to: 'dist/textures/1.16.4/entity' },
]
exports.filesToCopy = filesToCopy
exports.copyFiles = (dev = false) => {
    console.time('copy files')
    if (!dev) {
        // copy glob
        const cwd = `${prismarineViewerBase}/public/textures/`
        const files = globSync('*.png', { cwd: cwd, nodir: true, })
        for (const file of files) {
            const copyDest = path.join('dist/textures/', file)
            fs.mkdirSync(path.dirname(copyDest), { recursive: true, })
            fs.copyFileSync(path.join(cwd, file), copyDest)
        }
    }

    filesToCopy.forEach(file => {
        fsExtra.copySync(file.from, file.to)
    })

    console.timeEnd('copy files')
}

exports.copyFilesDev = () => {
    if (fsExtra.existsSync('dist/config.json')) return
    exports.copyFiles()
}

exports.moveStorybookFiles = () => {
    fsExtra.moveSync('storybook-static', 'dist/storybook', { overwrite: true, })
    fsExtra.copySync('dist/storybook', '.vercel/output/static/storybook')
}

const fn = require.main === module && exports[process.argv[2]]

if (fn) {
    const result = fn()
    if (result) console.log(result)
}
