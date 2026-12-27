/// <reference types="./src/env" />
import { defineConfig, mergeRsbuildConfig, RsbuildPluginAPI } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginTypedCSSModules } from '@rsbuild/plugin-typed-css-modules'
import { pluginNodePolyfill } from '@rsbuild/plugin-node-polyfill'
import { pluginTypeCheck } from '@rsbuild/plugin-type-check'
import path from 'path'
import childProcess from 'child_process'
import fs from 'fs'
import fsExtra from 'fs-extra'
import { promisify } from 'util'
import { generateSW } from 'workbox-build'
import { getSwAdditionalEntries } from './scripts/build'
import { appAndRendererSharedConfig } from './rsbuildSharedConfig'
import { genLargeDataAliases } from './scripts/genLargeDataAliases'
// @ts-ignore
import { compressSingleFile } from './scripts/compressSingleFile.mjs'
import { pngDataUrlsToWebp } from './scripts/webpImages.mjs'
// @ts-ignore
import { buildEmbeddedSounds } from './scripts/embeddedSounds.mjs'
import sharp from 'sharp'
import supportedVersions from './src/supportedVersions.mjs'
import { startWsServer } from './scripts/wsServer'
import { applyWatermarkPackagesToConfig } from './scripts/watermarkLockfilePins'
import { copyMesherArtifacts } from './scripts/copyMesherWorkers'
import { buildWorldgenWorker } from './scripts/buildWorldgenWorker'

const SINGLE_FILE_BUILD = process.env.SINGLE_FILE_BUILD === 'true'
/** smaller single file build (`pnpm build-single-file-slim`): clipped Minecraft versions, only the structures of SLIM_STRUCTURES (no villages, ...) in the bundled worldgen data, no voice chat, no polyfills */
const SLIM_BUILD = process.env.SLIM_BUILD === 'true'
/**
 * structures the slim single file keeps (worldgen/structure/*.json names, `*` = prefix): the ones the game needs or that give loot, all generated from code or from a few small templates (+139 KB in the file), plus the plains and desert villages (+0.47 MB in the file; savanna / taiga / snowy would be about +0.2-0.3 each; the slim file has to stay under 10 MB).
 * Everything else with big templates (bastions, trial chambers, ancient cities, mansions, ocean ruins ...) stays out: see `minecraft-worldgen-pack --structures`.
 */
const SLIM_STRUCTURES = 'stronghold,fortress,mineshaft*,desert_pyramid,jungle_pyramid,swamp_hut,igloo,buried_treasure,monument,ruined_portal*,nether_fossil,end_city,village_plains,village_desert'
const SINGLE_DIR = SLIM_BUILD ? 'single-slim' : 'single'

if (SINGLE_FILE_BUILD) {
    const patchCssFile = 'node_modules/pixelarticons/fonts/pixelart-icons-font.css'
    const text = fs.readFileSync(patchCssFile, 'utf8')
    fs.writeFileSync(patchCssFile, text.replaceAll("url('pixelart-icons-font.ttf?t=1711815892278') format('truetype'),", ""), 'utf8')
}

//@ts-ignore
try { require('./localSettings.js') } catch { }

const execAsync = promisify(childProcess.exec)

const buildingVersion = new Date().toISOString().split(':')[0]

const buildTime = new Date()
const buildDisplayDate = `${String(buildTime.getDate()).padStart(2, '0')}.${String(buildTime.getMonth() + 1).padStart(2, '0')}.${String(buildTime.getFullYear()).slice(-2)}`

const minecraftRendererVersion = require('minecraft-renderer/package.json').version as string

const dev = process.env.NODE_ENV === 'development'
const disableServiceWorker = process.env.DISABLE_SERVICE_WORKER === 'true'

let releaseTag
let releaseLink
let releaseChangelog
let githubRepositoryFallback

if (fs.existsSync('./assets/release.json')) {
    const releaseJson = JSON.parse(fs.readFileSync('./assets/release.json', 'utf8'))
    releaseTag = releaseJson.latestTag
    releaseLink = releaseJson.isCommit ? `/commit/${releaseJson.latestTag}` : `/releases/${releaseJson.latestTag}`
    releaseChangelog = releaseJson.changelog?.replace(/<!-- bump-type:[\w]+ -->/, '')
    githubRepositoryFallback = releaseJson.repository
}

const configJson = JSON.parse(fs.readFileSync('./config.json', 'utf8'))

// Precedence (last write wins): base config.json → LOCAL_CONFIG_FILE → CONFIG_JSON (CI / PR)
try {
    const localConfigFile = process.env.LOCAL_CONFIG_FILE || './config.local.json'
    if (fs.existsSync(localConfigFile)) {
        const localConfig = JSON.parse(fs.readFileSync(localConfigFile, 'utf8'))
        Object.assign(configJson, localConfig)
    }
} catch (err) {
    console.warn('Failed to parse LOCAL_CONFIG_FILE:', err)
}

if (process.env.CONFIG_JSON) {
    try {
        const prConfig = JSON.parse(process.env.CONFIG_JSON)
        Object.assign(configJson, prConfig)
        console.log('Applied config from CONFIG_JSON env var:', Object.keys(prConfig).join(', '))
    } catch (err) {
        console.warn('Failed to parse CONFIG_JSON env var:', err)
    }
}

if (dev) {
    configJson.defaultProxy = ':8080'
}

applyWatermarkPackagesToConfig(configJson as Record<string, unknown>, path.resolve('pnpm-lock.yaml'))

const configSource = (SINGLE_FILE_BUILD ? 'BUNDLED' : (process.env.CONFIG_JSON_SOURCE || 'REMOTE')) as 'BUNDLED' | 'REMOTE'

const faviconPath = 'favicon.png'

const enableMetrics = process.env.ENABLE_METRICS === 'true'

// base options are in ./rsbuildSharedConfig.ts
const appConfig = defineConfig({
    html: {
        template: './index.html',
        inject: 'body',
        tags: [
            ...SINGLE_FILE_BUILD ? [] : [
                {
                    tag: 'link',
                    attrs: {
                        rel: 'manifest',
                        crossorigin: 'anonymous',
                        href: 'manifest.json'
                    },
                }
            ],
            // <link rel="favicon" href="favicon.png">
            // <link rel="icon" type="image/png" href="favicon.png" />
            // <meta property="og:image" content="favicon.png" />
            {
                tag: 'link',
                attrs: {
                    rel: 'favicon',
                    href: faviconPath
                }
            },
            ...SINGLE_FILE_BUILD ? [] : [
                {
                    tag: 'link',
                    attrs: {
                        rel: 'icon',
                        type: 'image/png',
                        href: faviconPath
                    }
                },
                {
                    tag: 'meta',
                    attrs: {
                        property: 'og:image',
                        content: faviconPath
                    }
                }
            ]
        ]
    },
    output: {
        externals: [
            'sharp'
        ],
        sourceMap: {
            js: 'source-map',
            css: true,
        },
        minify: {
            // js: false,
            jsOptions: {
                minimizerOptions: {
                    mangle: {
                        safari10: true,
                        keep_classnames: true,
                        keep_fnames: true,
                        keep_private_props: true,
                    },
                    compress: {
                        unused: true,
                    },
                },
            },
        },
        distPath: SINGLE_FILE_BUILD ? {
            html: `./${SINGLE_DIR}`,
        } : undefined,
        inlineScripts: SINGLE_FILE_BUILD,
        inlineStyles: SINGLE_FILE_BUILD,
        // 50kb limit for data uri
        dataUriLimit: SINGLE_FILE_BUILD ? 1 * 1024 * 1024 * 1024 : 50 * 1024
    },
    performance: {
        // prefetch: {
        //     include(filename) {
        //         return filename.includes('mc-data') || filename.includes('mc-assets')
        //     },
        // },
    },
    source: {
        entry: {
            index: './src/index.ts',
        },
        // exclude: [
        //     /.woff$/
        // ],
        define: {
            'process.env.BUILD_VERSION': JSON.stringify(!dev ? buildingVersion : 'undefined'),
            'process.env.BUILD_DISPLAY_DATE': JSON.stringify(buildDisplayDate),
            // exact build time (ms) for "built 3h ago" in the main menu, production builds only like BUILD_VERSION
            'process.env.BUILD_TIME': JSON.stringify(!dev ? String(buildTime.getTime()) : ''),
            'process.env.MAIN_MENU_LINKS': JSON.stringify(process.env.MAIN_MENU_LINKS),
            'process.env.SINGLE_FILE_BUILD': JSON.stringify(process.env.SINGLE_FILE_BUILD),
            'process.env.SLIM_BUILD': JSON.stringify(process.env.SLIM_BUILD),
            'process.env.MIN_MC_VERSION': JSON.stringify(process.env.MIN_MC_VERSION ?? ''),
            'process.env.MAX_MC_VERSION': JSON.stringify(process.env.MAX_MC_VERSION ?? ''),
            'process.env.SINGLE_FILE_BUILD_MODE': JSON.stringify(process.env.SINGLE_FILE_BUILD),
            'process.platform': '"browser"',
            'process.env.GITHUB_URL':
                JSON.stringify(`https://github.com/${process.env.GITHUB_REPOSITORY || `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}` || githubRepositoryFallback}`),
            'process.env.ALWAYS_MINIMAL_SERVER_UI': JSON.stringify(process.env.ALWAYS_MINIMAL_SERVER_UI),
            'process.env.RELEASE_TAG': JSON.stringify(releaseTag),
            'process.env.RELEASE_LINK': JSON.stringify(releaseLink),
            'process.env.RELEASE_CHANGELOG': JSON.stringify(releaseChangelog),
            'process.env.DISABLE_SERVICE_WORKER': JSON.stringify(disableServiceWorker),
            'process.env.INLINED_APP_CONFIG': JSON.stringify(configSource === 'BUNDLED' ? configJson : null),
            'process.env.ENABLE_COOKIE_STORAGE': JSON.stringify(process.env.ENABLE_COOKIE_STORAGE || true),
            'process.env.COOKIE_STORAGE_PREFIX': JSON.stringify(process.env.COOKIE_STORAGE_PREFIX || ''),
            'process.env.WS_PORT': JSON.stringify(enableMetrics ? 8081 : false),
            'process.env.MINECRAFT_RENDERER_VERSION': JSON.stringify(minecraftRendererVersion),
            'process.env.BOAT_PHYS_DEBUG': JSON.stringify(process.env.BOAT_PHYS_DEBUG),
        },
    },
    server: {
        // strictPort: true,
        // publicDir: {
        //     name: 'assets',
        // },
        proxy: {
            '/api': 'http://localhost:8080',
        },
    },
    plugins: [
        pluginTypedCSSModules(),
        {
            name: 'test',
            setup(build: RsbuildPluginAPI) {
                const prep = async () => {
                    console.time('total-prep')
                    fs.mkdirSync('./generated', { recursive: true })
                    // generated mc-data depends on the version clipping of the slim build: regenerate when switching between variants
                    const dataVariant = SLIM_BUILD ? `slim ${process.env.MIN_MC_VERSION ?? ''}-${process.env.MAX_MC_VERSION ?? ''}` : (process.env.MIN_MC_VERSION || process.env.MAX_MC_VERSION) ? `clip ${process.env.MIN_MC_VERSION ?? ''}-${process.env.MAX_MC_VERSION ?? ''}` : 'full'
                    const dataVariantFile = './generated/data-variant.txt'
                    const variantChanged = (fs.existsSync(dataVariantFile) ? fs.readFileSync(dataVariantFile, 'utf8') : 'full') !== dataVariant
                    if (variantChanged || !fs.existsSync('./generated/minecraft-data-optimized.json') || !fs.existsSync('./generated/mc-assets-compressed.js') || require('./generated/minecraft-data-optimized.json').versionKey !== require('minecraft-data/package.json').version) {
                        childProcess.execSync('tsx ./scripts/makeOptimizedMcData.mjs', { stdio: 'inherit' })
                        fs.writeFileSync(dataVariantFile, dataVariant)
                    }
                    // optional worldgen datapack layer served next to the app (regular builds and dev only: never inlined into single file builds). The filename is
                    // fixed so the file can be replaced; override the source with GENDATA_EXT_URL, GENDATA_EXT_URL=off skips it.
                    if (!SINGLE_FILE_BUILD) {
                        const extUrl = process.env.GENDATA_EXT_URL ?? 'https://raw.githubusercontent.com/dimaka-love/temp-mc-sounds/refs/heads/gamedata/gendata-ext.zip'
                        const extFile = './generated/gendata-ext.zip'
                        if (extUrl !== 'off' && !fs.existsSync(extFile)) {
                            try {
                                const res = await fetch(extUrl)
                                if (!res.ok) throw new Error(`HTTP ${res.status}`)
                                fs.writeFileSync(extFile, Buffer.from(await res.arrayBuffer()))
                            } catch (err) {
                                console.warn(`gendata-ext.zip was not downloaded (${(err as Error).message}); the build has no extension datapack`)
                            }
                        }
                    }
                    // bundled vanilla worldgen data (Mojang's jar is downloaded when it is not cached): full pack and the slim pack with the essential structures only
                    for (const [file, flags] of [['mc-worldgen-data.zip', ''], ['mc-worldgen-data-slim-structures.zip', `--structures '${SLIM_STRUCTURES}'`]]) {
                        if ((file.includes('slim') ? SLIM_BUILD : !SLIM_BUILD) && !fs.existsSync(`./generated/${file}`)) {
                            childProcess.execSync(`node node_modules/minecraft-worldgen/dist/cli.js generated/${file} --vanilla --download 26.3 ${flags}`, { stdio: 'inherit' })
                        }
                    }
                    // chest loot tables and cooking recipes (reads the vanilla jar the step above downloaded)
                    // `.failed` marks the empty fallback below, so the next build tries again instead of keeping it
                    const gamedataFile = './generated/mc-gamedata.gamedata'
                    if (!fs.existsSync(gamedataFile) || fs.existsSync(`${gamedataFile}.failed`)) {
                        try {
                            childProcess.execSync(`node scripts/buildGamedataPack.mjs ${gamedataFile}`, { stdio: 'inherit' })
                            fs.rmSync(`${gamedataFile}.failed`, { force: true })
                        } catch {
                            // no vanilla jar: an empty bundle keeps the build going, chests then have no loot and furnaces use the built-in recipes
                            console.warn('mc-gamedata was not built (vanilla client jar missing?); the local server has no chest loot tables')
                            fs.writeFileSync(gamedataFile, '{}')
                            fs.writeFileSync(`${gamedataFile}.failed`, '')
                        }
                    }
                    childProcess.execSync('tsx ./scripts/genShims.ts', { stdio: 'inherit' })
                    if (!fs.existsSync('./generated/latestBlockCollisionsShapes.json') || require('./generated/latestBlockCollisionsShapes.json').versionKey !== require('minecraft-data/package.json').version) {
                        childProcess.execSync('tsx ./scripts/optimizeBlockCollisions.ts', { stdio: 'inherit' })
                    }
                    // childProcess.execSync(['tsx', './scripts/genLargeDataAliases.ts', ...(SINGLE_FILE_BUILD ? ['--compressed'] : [])].join(' '), { stdio: 'inherit' })
                    // the large data ships compressed (base64 deflate, inflated once at startup, the text is then freed): ~64 MB less memory for the whole session
                    // (the raw json stays in memory twice: script source + parsed constant), and on an iPhone 14 Pro the data was ready 2-6x sooner (3.2 vs 18.3 MB).
                    // Dev too, so phones behave the same in dev (the compressed files are generated anyway). ALWAYS_COMPRESS_LARGE_DATA=false opts out.
                    genLargeDataAliases(SINGLE_FILE_BUILD || process.env.ALWAYS_COMPRESS_LARGE_DATA !== 'false')
                    fs.mkdirSync('./dist', { recursive: true })
                    if (!SINGLE_FILE_BUILD && fs.existsSync('./generated/gendata-ext.zip')) {
                        fs.copyFileSync('./generated/gendata-ext.zip', './dist/gendata-ext.zip')
                    }
                    fsExtra.copySync('./node_modules/mc-assets/dist/other-textures/latest/entity', './dist/textures/entity')
                    fsExtra.copySync('./assets/background', './dist/background')
                    fs.copyFileSync('./assets/favicon.png', './dist/favicon.png')
                    fs.copyFileSync('./assets/playground.html', './dist/playground.html')
                    fs.copyFileSync('./assets/manifest.json', './dist/manifest.json')
                    fs.copyFileSync('./assets/config.html', './dist/config.html')
                    fs.copyFileSync('./assets/debug-inputs.html', './dist/debug-inputs.html')
                    fs.copyFileSync('./assets/loading-bg.jpg', './dist/loading-bg.jpg')
                    fs.copyFileSync('./assets/mojangles.ttf', './dist/mojangles.ttf')
                    if (fs.existsSync('./assets/release.json')) {
                        fs.copyFileSync('./assets/release.json', './dist/release.json')
                    }

                    if (configSource === 'REMOTE') {
                        fs.writeFileSync('./dist/config.json', JSON.stringify(configJson, undefined, 2), 'utf8')
                    }
                    if (fs.existsSync('./generated/sounds.js')) {
                        fs.copyFileSync('./generated/sounds.js', './dist/sounds.js')
                    }
                    // childProcess.execSync('./scripts/prepareSounds.mjs', { stdio: 'inherit' })
                    // childProcess.execSync('tsx ./scripts/genMcDataTypes.ts', { stdio: 'inherit' })
                    // childProcess.execSync('tsx ./scripts/genPixelartTypes.ts', { stdio: 'inherit' })
                    const rendererRoot = path.dirname(require.resolve('minecraft-renderer/package.json'))
                    const copiedMesher = await copyMesherArtifacts({
                        mesherDistDir: path.join(rendererRoot, 'dist'),
                        outDir: './dist',
                        wasmPath: path.join(rendererRoot, 'src/wasm-mesher/runtime-build/wasm_mesher_bg.wasm'),
                    })
                    const copiedBase = copiedMesher.map(file => path.basename(file))
                    if (!copiedBase.includes('mesher.js')) {
                        throw new Error('mesher.js not found')
                    }
                    if (!copiedBase.includes('lightOwnerWorker.js')) {
                        throw new Error('lightOwnerWorker.js not found: rebuild/install minecraft-renderer with zardoy/minecraft-renderer#96 before building this client')
                    }
                    if (!copiedBase.includes('wasm_mesher_bg.wasm')) {
                        console.warn('wasm_mesher_bg.wasm not found')
                    }
                    fs.writeFileSync('./dist/version.txt', buildingVersion, 'utf-8')

                    // Start WebSocket server in development
                    if (dev && enableMetrics) {
                        await startWsServer(8081, false)
                    }

                    console.timeEnd('total-prep')
                }
                if (!dev) {
                    build.onBeforeBuild(async () => {
                        await prep()
                    })
                    build.onAfterBuild(async () => {
                        if (fs.readdirSync('./assets/customTextures').length > 0) {
                            childProcess.execSync('tsx ./scripts/patchAssets.ts', { stdio: 'inherit' })
                        }

                        if (SINGLE_FILE_BUILD) {
                            // check that only index.html is in the dist/single folder
                            const singleBuildFiles = fs.readdirSync(`./dist/${SINGLE_DIR}`)
                            if (singleBuildFiles.length !== 1 || singleBuildFiles[0] !== 'index.html') {
                                throw new Error(`Single file build must only have index.html in the dist/${SINGLE_DIR} folder. Ensure workers are imported & built correctly.`)
                            }

                            // process index.html
                            const singleBuildHtml = `./dist/${SINGLE_DIR}/index.html`
                            let html = fs.readFileSync(singleBuildHtml, 'utf8')
                            const verToMajor = (ver: string) => ver.split('.').slice(0, 2).join('.')
                            const supportedMajorVersions = [...new Set(supportedVersions.map(a => verToMajor(a)))].join(', ')
                            html = `<!DOCTYPE html><!-- MINECRAFT WEB CLIENT ${releaseTag ?? ''} -->\n<!-- A true SINGLE FILE BUILD with built-in server -->\n<!-- All textures, assets and Minecraft data for ${supportedMajorVersions} inlined into one file. -->\n${html}`

                            const resizedImage = (await (sharp('./assets/favicon.png') as any).resize(64).toBuffer()).toString('base64')
                            html = html.replace('favicon.png', `data:image/png;base64,${resizedImage}`)
                            html = html.replace('src="./loading-bg.jpg"', `src="data:image/png;base64,${fs.readFileSync('./assets/loading-bg.jpg', 'base64')}"`)
                            html += '<script id="mesher-worker-code">' + fs.readFileSync('./dist/mesher.js', 'utf8') + '</script>'
                            // the other workers the renderer starts by name (initMesherWorker reads `<name>-worker-code`): without them the wasm mesher and the
                            // light engine silently ran the legacy mesher's code. The wasm binary goes in as base64, the workers get it as a data: URL.
                            for (const worker of ['mesherWasm', 'lightOwnerWorker']) {
                                html += `<script id="${worker}-worker-code">` + fs.readFileSync(`./dist/${worker}.js`, 'utf8') + '</script>'
                            }
                            // the world generator: without its worker every new chunk blocked the main thread for 100-600 ms
                            if (!SLIM_BUILD) html += `<script id="worldgen-worker-code">${await buildWorldgenWorker()}</script>`
                            // the WebGPU Offscreen renderer; it gets the mesher and light workers above from the page. Not in the slim build, which does not offer it (appViewerLoad.ts)
                            if (!SLIM_BUILD) html += `<script id="webgpuWorker-worker-code">${fs.readFileSync('./dist/webgpuWorker.js', 'utf8')}</script>`
                            html += `<script type="application/json" id="mesher-wasm">"${fs.readFileSync('./dist/wasm_mesher_bg.wasm', 'base64')}"</script>`
                            // basic sounds (hurt, steps, place / break, one music track), read by src/sounds/embeddedSounds.ts
                            const embeddedSounds = await buildEmbeddedSounds()
                            if (embeddedSounds) html += `<script type="application/json" id="embedded-sounds">${embeddedSounds}</script>`
                            // slim build: the PNG atlases as lossless WebP (about -0.6 MB)
                            if (SLIM_BUILD) {
                                const webp = await pngDataUrlsToWebp(html)
                                html = webp.html
                                console.log(`slim: ${webp.count} PNG images as WebP, ${(webp.before / 1024).toFixed(0)} -> ${(webp.after / 1024).toFixed(0)} KB`)
                            }
                            // gzip the inline scripts (inflated at load time, needs DecompressionStream): the full file gets about 45% smaller, the slim one about half
                            html = compressSingleFile(html)
                            fs.writeFileSync(singleBuildHtml, html, 'utf8')
                            // write output file size
                            console.log('single file size', (fs.statSync(singleBuildHtml).size / 1024 / 1024).toFixed(2), 'mb')
                        } else {
                            if (!disableServiceWorker) {
                            const { count, size, warnings } = await generateSW({
                                    // dontCacheBustURLsMatching: [new RegExp('...')],
                                    globDirectory: 'dist',
                                    skipWaiting: true,
                                    clientsClaim: true,
                                    additionalManifestEntries: getSwAdditionalEntries(),
                                    globPatterns: [],
                                    swDest: './dist/service-worker.js',
                                })
                            }
                        }
                    })
                }
                build.onBeforeStartDevServer(() => prep())
            },
        },
    ],
    // performance: {
    //     bundleAnalyze: {
    //         analyzerMode: 'json',
    //         reportFilename: 'report.json',
    //     },
    // },
})

export default mergeRsbuildConfig(
    appAndRendererSharedConfig(),
    appConfig
)
