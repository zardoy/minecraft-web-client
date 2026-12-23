import { observeWorldgenWorker } from './workerProgress'

const INLINED_WORKER_ID = 'worldgen-worker-code'

/** Single file builds have no worker script to load: rsbuild.config.ts puts its code into the html (not in the slim build, for size). */
export const isWorldgenWorkerAvailable = () => {
  if (typeof Worker === 'undefined') return false
  return process.env.SINGLE_FILE_BUILD !== 'true' || !!document.getElementById(INLINED_WORKER_ID)
}

let inlinedWorkerUrl: string | undefined

// The only place that creates the worldgen Web Worker: a second `new Worker(new URL('./worker.ts'))` site makes the dev bundle of the worker
// come out with a broken HMR runtime (SyntaxError at worker start).
export const createWorldgenWorker = () => {
  let worker: Worker
  // the `else` is not even compiled in single file builds, so the bundler emits no worker chunk there
  if (process.env.SINGLE_FILE_BUILD === 'true') {
    inlinedWorkerUrl ??= URL.createObjectURL(new Blob([document.getElementById(INLINED_WORKER_ID)!.textContent!], { type: 'text/javascript' }))
    worker = new Worker(inlinedWorkerUrl, { name: 'worldgen-worker' })
  } else {
    worker = new Worker(new URL(/* webpackChunkName: "worldgen-worker" */ 'worker.ts', import.meta.url), { name: 'worldgen-worker' })
  }
  observeWorldgenWorker(worker)
  return worker
}
