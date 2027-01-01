import fs from 'fs'
import path from 'path'
import { createRsbuild, mergeRsbuildConfig } from '@rsbuild/core'
import { appAndRendererSharedConfig } from '../rsbuildSharedConfig'

/** The world generation worker (src/worldgen/worker.ts) as one script, for single file builds. Same bundler config as the app: it needs the same node polyfills. */
export const buildWorldgenWorker = async () => {
  const outDir = path.join(__dirname, '../dist/worldgen-worker')
  const rsbuild = await createRsbuild({
    rsbuildConfig: mergeRsbuildConfig(appAndRendererSharedConfig(), {
      mode: 'production',
      source: { entry: { worldgenWorker: './src/worldgen/worker.ts' } },
      output: { target: 'web-worker', distPath: { root: outDir, js: '' }, filenameHash: false, sourceMap: false },
    }),
  })
  await rsbuild.build()
  const code = fs.readFileSync(path.join(outDir, 'worldgenWorker.js'), 'utf8')
  fs.rmSync(outDir, { recursive: true })
  if (code.includes('</script')) throw new Error('worldgen worker: the code contains </script and cannot be inlined into html')
  return code
}
