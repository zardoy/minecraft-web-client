import { defineConfig, ModifyRspackConfigUtils } from '@rsbuild/core';
import { pluginNodePolyfill } from '@rsbuild/plugin-node-polyfill';
import { pluginReact } from '@rsbuild/plugin-react';
import path from 'path'
import fs from 'fs'

const physicsUtilSrcRoot = path.join(__dirname, 'node_modules/@nxg-org/mineflayer-physics-util/src')

export const appAndRendererSharedConfig = () => defineConfig({
    dev: {
        progressBar: true,
        writeToDisk: true,
        watchFiles: {
            paths: [
                ...(fs.existsSync(physicsUtilSrcRoot) ? [physicsUtilSrcRoot] : []),
            ]
        },
    },
    output: {
        polyfill: process.env.SLIM_BUILD === 'true' ? 'off' : 'usage',
        // 50kb limit for data uri
        dataUriLimit: 50 * 1024,
        assetPrefix: './',
    },
    source: {
        alias: {
            // bundled vanilla worldgen datapack (slim build: only the essential structures, see SLIM_STRUCTURES in rsbuild.config.ts)
            'worldgen-bundled-pack.zip': path.join(__dirname, process.env.TIGERCRAFT_MULTIPLAYER === 'true' ? 'generated/tigercraft-empty-worldgen.zip' : process.env.SLIM_BUILD === 'true' ? 'generated/mc-worldgen-data-slim-structures.zip' : 'generated/mc-worldgen-data.zip'),
            // chest loot tables + cooking recipes of the local server (JSON bundle, ~10 KB gzipped), see scripts/buildGamedataPack.mjs
            'gamedata-bundle.gamedata': path.join(__dirname, process.env.TIGERCRAFT_MULTIPLAYER === 'true' ? 'generated/tigercraft-empty.gamedata' : 'generated/mc-gamedata.gamedata'),
            // slim build: drop big optional dependencies (see scripts/slim)
            ...(process.env.SLIM_BUILD === 'true' ? {
                'mc-assets/dist/blockStatesModels.json$': path.join(__dirname, 'scripts/slim/blockStatesModels.ts'),
                // default world icon, shown small in the world list: 128x128 instead of 256x256 (-0.1 MB)
                'mc-assets/dist/other-textures/latest/gui/presets/isles.png$': path.join(__dirname, 'scripts/slim/isles.png'),
            } : {}),
            ...(fs.existsSync(physicsUtilSrcRoot) ? {
                '@nxg-org/mineflayer-physics-util': path.join(__dirname, './scripts/mineflayerPhysicsUtilEntry.ts'),
                // physics-util src lists these as devDeps; resolve from project root when bundling its src
                '@nxg-org/mineflayer-util-plugin': path.join(__dirname, 'node_modules/@nxg-org/mineflayer-util-plugin'),
                'prismarine-entity': path.join(__dirname, 'node_modules/prismarine-entity'),
                'prismarine-nbt': path.join(__dirname, 'node_modules/prismarine-nbt'),
                'vec3': path.join(__dirname, 'node_modules/vec3'),
            } : {}),
            fs: path.join(__dirname, `./src/shims/fs.js`),
            // absolute so they also resolve for files outside this repo (../space-squid/dist)
            http: path.join(__dirname, 'node_modules/http-browserify'),
            stream: path.join(__dirname, 'node_modules/stream-browserify'),
            net: path.join(__dirname, 'node_modules/net-browserify'),
            // worker_threads: not available in browser, noise generator runs in-process (workers: 0)
            worker_threads: false,
            'minecraft-protocol$': 'minecraft-protocol/src/index.js',
            'buffer$': 'buffer',
            // avoid bundling, not used on client side
            'prismarine-auth': path.join(__dirname, `./src/shims/prismarineAuthReplacement.ts`),
            perf_hooks: path.join(__dirname, `./src/shims/perf_hooks_replacement.js`),
            crypto: path.join(__dirname, `./src/shims/crypto.js`),
            dns: path.join(__dirname, `./src/shims/dns.js`),
            yggdrasil: path.join(__dirname, `./src/shims/yggdrasilReplacement.ts`),
            'three$': 'three/src/Three.js',
            'stats.js$': 'stats.js/src/Stats.js',
        },
        define: {
            'process.platform': '"browser"',
        },
        decorators: {
            version: 'legacy',
        },
    },
    server: {
        htmlFallback: false,
        // publicDir: false,
        headers: {
            // enable shared array buffer
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Embedder-Policy': 'require-corp',
            // Match prod static servers: subresources/workers under COEP need CORP in dev.
            'Cross-Origin-Resource-Policy': 'cross-origin',
        },
        open: process.env.OPEN_BROWSER === 'true',
    },
    plugins: [
        pluginReact(),
        pluginNodePolyfill()
    ],
    tools: {
        rspack (config, helpers) {
            const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, './package.json'), 'utf8'))
            const hasFileProtocol = Object.values(packageJson.pnpm.overrides).some((dep) => (dep as string).startsWith('file:'))
            if (hasFileProtocol) {
                // enable node_modules watching
                config.watchOptions.ignored = /\.git/
            }
            rspackViewerConfig(config, helpers)
            // Scope-hoisting concatenates deepslate's two `class Ref` bindings into one scope
            // (`let Ref` declared twice) and also breaks some `.catch` calls. The Ref loader
            // covers the first case when hoisting is on; hoisting stays off until that is safe.
            config.optimization = {
                ...config.optimization,
                concatenateModules: false,
            }
        }
    },
})

export const rspackViewerConfig = (config: any, { appendPlugins, addRules, rspack }: ModifyRspackConfigUtils) => {
    // WRITE_BUNDLE_STATS=true: dist/stats-<name>.json (module sizes), see scripts/bundleSizes.mjs
    if (process.env.WRITE_BUNDLE_STATS) {
        appendPlugins({
            apply (compiler: any) {
                compiler.hooks.done.tap('write-bundle-stats', (stats: any) => {
                    fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true })
                    fs.writeFileSync(path.join(__dirname, `dist/stats-${compiler.options.name ?? 'main'}.json`), JSON.stringify(stats.toJson({ all: false, assets: true, chunks: true, chunkModules: true, modules: true, nestedModules: true, modulesSpace: 1e9, chunkModulesSpace: 1e9, nestedModulesSpace: 1e9, ids: true, dependentModules: true, orphanModules: true, runtimeModules: false, excludeModules: false })))
                })
            }
        } as any)
    }
    appendPlugins(new rspack.NormalModuleReplacementPlugin(/data|prismarine-physics/, (resource) => {
        let absolute: string
        const request = resource.request.replaceAll('\\', '/')
        absolute = path.join(resource.context, request).replaceAll('\\', '/')
        if (request.includes('minecraft-data/data/pc/1.') || request.includes('prismarine-physics')) {
            console.log('Error: incompatible resource', request, 'from', resource.contextInfo.issuer)
            process.exit(1)
            // throw new Error(`${resource.request} was requested by ${resource.contextInfo.issuer}`)
        }
        if (absolute.endsWith('/minecraft-data/data.js')) {
            resource.request = path.join(__dirname, `./src/shims/minecraftData.ts`)
        }
        if (absolute.endsWith('/minecraft-data/data/bedrock/common/legacy.json')) {
            resource.request = path.join(__dirname, `./src/shims/empty.ts`)
        }
        if (absolute.endsWith('/minecraft-data/data/pc/common/legacy.json')) {
            resource.request = path.join(__dirname, `./src/preflatMap.json`)
        }
    }))
    addRules([
        {
            test: /[\\/](minecraft-inventory[\\/]src[\\/]hooks[\\/]useMobile|minecraft-renderer[\\/]src[\\/]three[\\/]entities)\.ts$|[\\/]mineflayer[\\/]lib[\\/]plugins[\\/]entities\.js$/,
            enforce: 'pre',
            use: [path.resolve(__dirname, 'tigercraft/input-map-loader.cjs')],
        },
        {
            // Keep scope-hoisting on. Rename deepslate's two `class Ref` bindings so concatenation stays valid.
            test: /deepslate[/\\]lib[/\\]nbt[/\\]Nbt(?:Chunk|Region)\.js$/,
            enforce: 'pre',
            use: [path.join(__dirname, 'scripts/deepslateNbtRefLoader.cjs')],
        },
        {
            // Uint8Array from BrowserFS is not prismarine-nbt's Buffer.
            test: /prismarine-nbt[/\\]nbt\.js$/,
            enforce: 'pre',
            use: [path.join(__dirname, 'scripts/prismarineNbtBufferLoader.cjs')],
        },
        {
            test: /\.obj$/,
            type: 'asset/source',
        },
        {
            test: /\.wgsl$/,
            type: 'asset/source',
        },
        {
            test: /\.mp3$/,
            type: 'asset/source',
        },
        {
            test: /\.txt$/,
            type: 'asset/source',
        },
        {
            test: /\.log$/,
            type: 'asset/source',
        },
        {
            test: /\.gltf$/,
            type: 'asset/resource',
        },
        {
            // game data bundle of the local server: fetched at runtime, a data: url in the single file build
            test: /\.gamedata$/,
            type: process.env.SINGLE_FILE_BUILD === 'true' ? 'asset/inline' : 'asset/resource',
            // a data: url needs a mimetype and the unknown `.gamedata` extension has none (rspack 1.3: `generator.dataUrl.mimetype`)
            generator: process.env.SINGLE_FILE_BUILD === 'true' ? { dataUrl: { mimetype: 'application/json' } } : undefined,
        },
        {
            // worldgen datapack: fetched at runtime; has to be a data: url in the single file build (nothing else is served)
            test: /\.zip$/,
            type: process.env.SINGLE_FILE_BUILD === 'true' ? 'asset/inline' : 'asset/resource',
        }
    ])
    // Web Workers load their chunks with importScripts, and the page-relative assetPrefix './' resolves against the worker script URL.
    // The worldgen worker chunk is therefore emitted in the dist root, where './static/js/...' is correct for it too.
    config.output ??= {}
    const defaultChunkFilename = config.output.chunkFilename
    config.output.chunkFilename = ((pathData: any, assetInfo: any) => {
        if (pathData?.chunk?.name === 'worldgen-worker') return 'worldgen-worker.[contenthash:8].js'
        return typeof defaultChunkFilename === 'function' ? defaultChunkFilename(pathData, assetInfo) : (defaultChunkFilename ?? '[name].js')
    }) as any
    config.ignoreWarnings = [
        /the request of a dependency is an expression/,
        /Unsupported pseudo class or element: xr-overlay/
    ]
    if (process.env.SINGLE_FILE_BUILD === 'true') {
        config.module!.parser!.javascript!.dynamicImportMode = 'eager'
    }
}
