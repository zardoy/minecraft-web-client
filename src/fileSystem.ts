import { join } from 'path'
import { Buffer } from 'buffer'
import process from 'process'
import fs from 'fs'
import sanitizeFilename from 'sanitize-filename'
import { oneOf } from '@zardoy/utils'
import { InMemory, mount, promises as zenFsPromises, resolveMountConfig, umount, type Backend, type MountConfiguration } from '@zenfs/core'
import { Zip } from '@zenfs/archives'
import { IndexedDB, WebAccess } from '@zenfs/dom'
import { options, resetOptions } from './optionsStorage'

import { fsState, loadSave } from './loadSave'
import { installResourcepackPack, installTexturePackFromHandle, updateTexturePackInstalledState } from './resourcePack'
import { miscUiState } from './globalState'
import { setLoadingScreenStatus } from './appStatus'
import { VALID_REPLAY_EXTENSIONS, openFile } from './packetsReplay/replayPackets'
import { getFixedFilesize } from './downloadAndOpenFile'
import { packetsReplayState } from './react/state/packetsReplayState'
import { createFullScreenProgressReporter } from './core/progressReporter'
import { showNotification } from './react/NotificationProvider'
import { showOptionsModal } from './react/SelectOption'
import { resetAppStorage } from './react/appStorageProvider'
import { ConnectOptions } from './connect'
import { HttpDirFS, type HttpDirIndex } from './fsHttpDir'
import { migrateFromBrowserFs } from './fsMigration'

// The file system is ZenFS (issue #113, it replaced BrowserFS). Mounts:
// /data         saved worlds and resource packs (IndexedDB, persistent)
// /temp         in-memory scratch space (and the root / itself is in memory)
// /world        the opened zip / folder / HTTP world (mounted while one is open)
// /export       a folder picked for exporting worlds
// /resourcepack the server resource pack zip (read-only)

// BrowserFS (the previous fs) set these globals, keep them for code that reads them from window
window.Buffer = Buffer
window.process = process

/** IndexedDB database of /data. BrowserFS used `browserfs` with another format, see fsMigration.ts. */
const DATA_STORE_NAME = 'zenfs-data'

/** Keeps nothing: ZenFS's IndexedDB backend would otherwise keep every record it reads or writes in memory for good (big worlds on phones). Its async API doesn't need it. */
class NoRetainMap<K, V> extends Map<K, V> {
  set (_key: K, _value: V) {
    return this
  }
}

/** Mounts a file system at `point`, replacing what was mounted there. */
const mountAt = async <T extends Backend>(point: string, config: MountConfiguration<T>) => {
  const fileSystem = await resolveMountConfig(config)
  unmount(point)
  mount(point, fileSystem)
}

const unmount = (point: string) => {
  try {
    umount(point)
  } catch {
    // not mounted
  }
}

const mountData = async () => {
  const dataFs = await resolveMountConfig({ backend: IndexedDB, storeName: DATA_STORE_NAME, disableAsyncCache: true })
  const { store } = dataFs as unknown as { store?: { cache?: Map<unknown, unknown>, flags?: string[] } }
  if (!store) throw new Error('Unexpected ZenFS IndexedDB backend: no store')
  store.cache = new NoRetainMap()
  // An IndexedDB transaction is all-or-nothing. Without this flag ZenFS never waits for it to commit, so a write resolved before it was saved
  // and a reload right after (leaving a world saves, then reloads the page) lost it. Also skips ZenFS's own rollback copy of every overwritten file.
  store.flags = [...store.flags ?? [], 'atomic']
  await mountAt('/data', dataFs)
}

const initFs = async () => {
  await mountAt('/temp', { backend: InMemory })
  try {
    await mountData()
  } catch (err) {
    console.error('Failed to mount /data', err)
    showNotification('Failed to access device storage', `Check you have free space. ${err.message}`, true)
    miscUiState.singleplayerAvailable = false
    miscUiState.fsReady = true
    return
  }
  try {
    const moved = await migrateFromBrowserFs((done, total) => {
      if (total) setLoadingScreenStatus(`Moving saved worlds to the new storage (${done}/${total})`)
    })
    if (moved) showNotification('Saved worlds moved to the new storage', `${moved} files`)
  } catch (err) {
    console.error('Failed to move saved data from BrowserFS', err)
    showNotification('Could not move all saved worlds to the new storage', `${err.message}. Nothing was deleted, it will try again on the next start.`, true)
  } finally {
    setLoadingScreenStatus(undefined)
  }
  await updateTexturePackInstalledState()
  miscUiState.fsReady = true
  miscUiState.singleplayerAvailable = true
}

void initFs().catch(err => {
  showNotification('Unknown FS error, cannot continue', err.message, true)
  throw err
})

export const forceCachedDataPaths = {}
export const forceRedirectPaths = {}

window.fs = fs

const isReadonlyPath = (path: string) => fsState.isReadonly && !(path.startsWith('/data') && !fsState.inMemorySave) // allow copying worlds from external providers such as zip

const normalizePath = (path: string) => {
  // a path that doesn't start with / is resolved from the root
  if (!path.startsWith('/')) path = '/' + path
  const toRemap = Object.entries(forceRedirectPaths).find(([from]) => path.startsWith(from))
  if (toRemap) path = path.replace(toRemap[0], toRemap[1] as string)
  return path
}

const openFileHandle = async (path: string, flags = 'r', mode?: number) => {
  path = normalizePath(path)
  const readonly = isReadonlyPath(path)
  // read-only, zip and http worlds throw otherwise
  const handle = await zenFsPromises.open(path, readonly ? 'r' : flags, mode)
  return {
    // for debugging
    fd: handle.fd,
    filename: path,
    async read (...args: Parameters<typeof handle.read>) {
      fsState.openReadOperations++
      try {
        return await handle.read(...args)
      } finally {
        fsState.openReadOperations--
      }
    },
    async write (...args: Parameters<typeof handle.write>) {
      // todo it results in world corruption on interactions eg block placements
      if (readonly) return { buffer: args[0], bytesWritten: 0 }
      fsState.openWriteOperations++
      try {
        return await handle.write(...args)
      } finally {
        fsState.openWriteOperations--
      }
    },
    async stat () {
      return handle.stat()
    },
    async close () {
      await handle.close()
    }
  }
}

/**
 * writeFile that never leaves a half-written file: ZenFS truncates and writes in separate transactions, so a tab closed in between
 * (e.g. during an autosave) left an empty level.dat and a world that doesn't load. Writes a temp file next to it, then renames it over
 * the target in one transaction. Only for /data (IndexedDB): folder handles may not support renames.
 */
const writeFileAtomic = async (path: string, data: Parameters<typeof zenFsPromises.writeFile>[1], options?: Parameters<typeof zenFsPromises.writeFile>[2]) => {
  const flag = typeof options === 'object' && options ? options.flag : undefined
  if (!path.startsWith('/data/') || (flag && flag !== 'w')) return zenFsPromises.writeFile(path, data, options)
  const slash = path.lastIndexOf('/')
  const tempPath = `${path.slice(0, slash)}/.${path.slice(slash + 1)}.${Math.random().toString(36).slice(2, 8)}.tmp`
  try {
    await zenFsPromises.writeFile(tempPath, data, options)
    await zenFsPromises.rename(tempPath, path)
  } catch (err) {
    await zenFsPromises.unlink(tempPath).catch(() => { })
    throw err
  }
}

const promisesMethods = ['readFile', 'writeFile', 'stat', 'lstat', 'mkdir', 'rmdir', 'rm', 'unlink', 'rename', 'readdir', 'copyFile', 'access', 'utimes'] as const

//@ts-expect-error
fs.promises = new Proxy(Object.fromEntries(promisesMethods.map(key => [key, zenFsPromises[key].bind(zenFsPromises)])) as Record<string, (...args: any[]) => Promise<any>>, {
  get (target, p: string) {
    if (p === 'open') return openFileHandle
    if (!target[p]) throw new Error(`Not implemented fs.promises.${p}`)
    return async (...args) => {
      if (typeof args[0] === 'string') args[0] = normalizePath(args[0])
      // Write methods
      // todo issue one-time warning (in chat I guess)
      if (typeof args[0] === 'string' && isReadonlyPath(args[0])) {
        if (oneOf(p, 'readFile', 'writeFile') && forceCachedDataPaths[args[0]]) {
          if (p === 'readFile') {
            return forceCachedDataPaths[args[0]]
          } else if (p === 'writeFile') {
            forceCachedDataPaths[args[0]] = args[1]
            console.debug('Skipped writing to readonly fs', args[0])
            return
          }
        }
        if (oneOf(p, 'writeFile', 'mkdir', 'rename')) return
      }
      if (p === 'readFile') {
        fsState.openReadOperations++
      } else if (p === 'writeFile') {
        fsState.openWriteOperations++
      }
      try {
        if (p === 'writeFile') return await writeFileAtomic(args[0], args[1], args[2])
        return await target[p](...args)
      } finally {
        if (p === 'readFile') {
          fsState.openReadOperations--
        } else if (p === 'writeFile') {
          fsState.openWriteOperations--
        }
      }
    }
  }
})

window.removeFileRecursive = removeFileRecursiveAsync

export const mkdirRecursive = async (path: string) => {
  const parts = path.split('/')
  let current = ''
  for (const part of parts) {
    current += part + '/'
    try {
      // eslint-disable-next-line no-await-in-loop
      await fs.promises.mkdir(current)
    } catch (err) {
    }
  }
}

export const uniqueFileNameFromWorldName = async (title: string, savePath: string) => {
  const name = sanitizeFilename(title)
  let resultPath!: string
  // getUniqueFolderName
  let i = 0
  let free = false
  while (!free) {
    try {
      resultPath = `${savePath.replace(/\$/, '')}/${name}${i === 0 ? '' : `-${i}`}`
      // eslint-disable-next-line no-await-in-loop
      await fs.promises.stat(resultPath)
      i++
    } catch (err) {
      free = true
    }
  }
  return resultPath
}

export const mountExportFolder = async () => {
  let handle: FileSystemDirectoryHandle
  try {
    handle = await showDirectoryPicker({
      id: 'world-export',
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return
    throw err
  }
  if (!handle) return false
  await mountAt('/export', { backend: WebAccess, handle, disableAsyncCache: true })
  return true
}

// let googleDriveFileSystem
//
// /** Only cached! */
// export const googleDriveGetFileIdFromPath = (path: string) => {
//   return googleDriveFileSystem._getExistingFileId(path)
// }
//
// export const mountGoogleDriveFolder = async (readonly: boolean, rootId: string) => {
//   googleDriveFileSystem = new GoogleDriveFileSystem()
//   googleDriveFileSystem.rootDirId = rootId
//   googleDriveFileSystem.isReadonly = readonly
//   await new Promise<void>(resolve => {
//     browserfs.configure({
//       fs: 'MountableFileSystem',
//       options: {
//         ...defaultMountablePoints,
//         '/google': googleDriveFileSystem
//       },
//     }, (e) => {
//       if (e) throw e
//       resolve()
//     })
//   })
//   fsState.isReadonly = readonly
//   fsState.syncFs = false
//   fsState.inMemorySave = false
//   fsState.remoteBackend = true
//   return true
// }

export async function removeFileRecursiveAsync (path, removeDirectoryItself = true) {
  const errors = [] as Array<[string, Error]>
  try {
    const files = await fs.promises.readdir(path)

    // Use Promise.all to parallelize file/directory removal
    await Promise.all(files.map(async (file) => {
      const curPath = join(path, file)
      const stats = await fs.promises.stat(curPath)
      if (stats.isDirectory()) {
        // Recurse
        await removeFileRecursiveAsync(curPath)
      } else {
        // Delete file
        await fs.promises.unlink(curPath)
      }
    }))

    // After removing all files/directories, remove the current directory
    if (removeDirectoryItself) {
      await fs.promises.rmdir(path)
    }
  } catch (error) {
    errors.push([path, error])
  }

  if (errors.length) {
    setTimeout(() => {
      console.error(errors)
      throw new Error(`Error removing directories/files: ${errors.map(([path, err]) => `${path}: ${err.message}`).join(', ')}`)
    })
  }
}


/** Mount a folder (File System Access handle) at /world. Writes need readwrite permission on the handle, reads don't. */
export const mountWorldDirectoryHandle = async (directoryHandle: FileSystemDirectoryHandle) => {
  // disableAsyncCache: don't copy the whole folder into memory (only the async fs API works on it then)
  await mountAt('/world', { backend: WebAccess, handle: directoryHandle, disableAsyncCache: true })
}

/** Mount a zip (read only) at /world. */
export const mountWorldZip = async (file: File | ArrayBuffer, name = file['name']) => {
  const data = file instanceof File ? await file.arrayBuffer() : file
  await mountAt('/world', { backend: Zip, data, name })
}

export const tryToDetectResourcePack = async () => {
  const askInstall = async () => {
    showNotification('Resource pack detected', 'Install resource packs from Options > Resource Packs for now.')
    // if (confirm('Resource pack detected, do you want to install it?')) {
    //   await installTexturePackFromHandle()
    // }
  }

  if (await existsViaStats('/world/pack.mcmeta')) {
    await askInstall()
    return true
  }
  // const jszip = new JSZip()
  // let loaded = await jszip.loadAsync(file)
  // if (loaded.file('pack.mcmeta')) {
  //   loaded = null
  //   askInstall()
  //   return true
  // }
  // loaded = null
}

export const possiblyCleanHandle = (callback = () => { }) => {
  if (!fsState.saveLoaded) {
    unmount('/world')
    callback()
  }
}

const readdirSafe = async (path: string) => {
  try {
    return await fs.promises.readdir(path)
  } catch (err) {
    return null
  }
}

export const collectFilesToCopy = async (basePath: string, safe = false): Promise<string[]> => {
  const result: string[] = []
  const countFiles = async (relPath: string) => {
    const resolvedPath = join(basePath, relPath)
    const files = relPath === '.' && !safe ? await fs.promises.readdir(resolvedPath) : await readdirSafe(resolvedPath)
    if (!files) return null
    await Promise.all(files.map(async file => {
      const res = await countFiles(join(relPath, file))
      if (res === null) {
        // is file
        result.push(join(relPath, file))
      }
    }))
  }
  await countFiles('.')
  return result
}

export const copyFilesAsyncWithProgress = async (pathSrc: string, pathDest: string, throwRootNotExist = true, addMsg = '') => {
  const stat = await existsViaStats(pathSrc)
  if (!stat) {
    if (throwRootNotExist) throw new Error(`Cannot copy. Source directory ${pathSrc} does not exist`)
    console.debug('source directory does not exist', pathSrc)
    return
  }
  if (!stat.isDirectory()) {
    await fs.promises.writeFile(pathDest, await fs.promises.readFile(pathSrc) as any)
    console.debug('copied single file', pathSrc, pathDest)
    return
  }

  try {
    setLoadingScreenStatus('Copying files')
    let filesCount = 0
    const countFiles = async (path: string) => {
      const files = await fs.promises.readdir(path)
      await Promise.all(files.map(async (file) => {
        const curPath = join(path, file)
        const stats = await fs.promises.stat(curPath)
        if (stats.isDirectory()) {
          // Recurse
          await countFiles(curPath)
        } else {
          filesCount++
        }
      }))
    }
    console.debug('Counting files', pathSrc)
    await countFiles(pathSrc)
    console.debug('counted', filesCount)
    let copied = 0
    await copyFilesAsync(pathSrc, pathDest, (name) => {
      copied++
      setLoadingScreenStatus(`Copying files${addMsg} (${copied}/${filesCount}): ${name}`)
    })
  } finally {
    setLoadingScreenStatus(undefined)
  }
}

export const existsViaStats = async (path: string) => {
  try {
    return await fs.promises.stat(path)
  } catch (e) {
    return false
  }
}

export const fileExistsAsyncOptimized = async (path: string) => {
  try {
    await fs.promises.readdir(path)
  } catch (err) {
    if (err.code === 'ENOTDIR') return true
    // eslint-disable-next-line sonarjs/prefer-single-boolean-return
    if (err.code === 'ENOENT') return false
    // throw err
    return false
  }
  return true
}

export const copyFilesAsync = async (pathSrc: string, pathDest: string, fileCopied?: (name) => void) => {
  // query: can't use fs.copy! use fs.promises.writeFile and readFile
  const files = await fs.promises.readdir(pathSrc)

  if (!await existsViaStats(pathDest)) {
    await fs.promises.mkdir(pathDest, { recursive: true })
  }

  // Use Promise.all to parallelize file/directory copying
  await Promise.all(files.map(async (file) => {
    const curPathSrc = join(pathSrc, file)
    const curPathDest = join(pathDest, file)
    const stats = await fs.promises.stat(curPathSrc)
    if (stats.isDirectory()) {
      // Recurse
      await fs.promises.mkdir(curPathDest)
      await copyFilesAsync(curPathSrc, curPathDest, fileCopied)
    } else {
      // Copy file
      try {
        await fs.promises.writeFile(curPathDest, await fs.promises.readFile(curPathSrc) as any)
        console.debug('copied file', curPathSrc, curPathDest)
      } catch (err) {
        console.error('Error copying file', curPathSrc, curPathDest, err)
        throw err
      }
      fileCopied?.(curPathDest)
    }
  }))
}

export const openWorldFromHttpDir = async (fileDescriptorUrls: string[]/*  | undefined */, baseUrlParam) => {
  // todo try go guess mode
  let index
  let baseUrl
  for (const url of fileDescriptorUrls) {
    let file
    try {
      setLoadingScreenStatus(`Trying to get world descriptor from ${new URL(url).host}`)
      const controller = new AbortController()
      setTimeout(() => {
        controller.abort()
      }, 3000)
      // eslint-disable-next-line no-await-in-loop
      const response = await fetch(url, { signal: controller.signal })
      // eslint-disable-next-line no-await-in-loop
      file = await response.json()
    } catch (err) {
      console.error('Error fetching file descriptor', url, err)
    }
    if (!file) continue
    if (file.baseUrl) {
      baseUrl = new URL(file.baseUrl, baseUrl).toString()
      index = file.index
    } else {
      index = file
      baseUrl = baseUrlParam ?? url.split('/').slice(0, -1).join('/')
    }
    break
  }
  if (!index) throw new Error(`The provided mapDir file is not valid descriptor file! ${fileDescriptorUrls.join(', ')}`)
  await mountAt('/world', new HttpDirFS(index as HttpDirIndex, baseUrl))

  fsState.saveLoaded = false
  fsState.isReadonly = true
  fsState.syncFs = false
  fsState.inMemorySave = false
  fsState.remoteBackend = true

  await loadSave()
}

/** Mounts a resource pack zip read-only at /resourcepack (ZenFS), replacing the previous one. Nothing is extracted or copied. */
export const mountServerResourcePack = async (file: ArrayBuffer) => {
  await mountAt('/resourcepack', { backend: Zip, data: file })
}

export const unmountServerResourcePack = () => {
  unmount('/resourcepack')
}

// todo rename method
const openWorldZipInner = async (file: File | ArrayBuffer, name = file['name'], connectOptions?: Partial<ConnectOptions>) => {
  await mountWorldZip(file, name)

  fsState.saveLoaded = false
  fsState.isReadonly = true
  fsState.syncFs = true
  fsState.inMemorySave = false
  fsState.remoteBackend = false

  if (await existsViaStats('/world/level.dat')) {
    await loadSave()
  } else {
    const dirs = await fs.promises.readdir('/world')
    const availableWorlds: string[] = []
    for (const dir of dirs) {
      // eslint-disable-next-line no-await-in-loop
      if (await existsViaStats(`/world/${dir}/level.dat`)) {
        availableWorlds.push(dir)
      }
    }

    if (availableWorlds.length === 0) {
      if (await tryToDetectResourcePack()) return
      showNotification('No Minecraft world in the zip', 'It should contain a world folder with level.dat.', true)
      return
    }

    if (availableWorlds.length === 1) {
      await loadSave(`/world/${availableWorlds[0]}`, connectOptions)
      return
    }

    // a link can't ask which one (the world screen does for drops): open the first
    showNotification(`${availableWorlds.length} worlds in the zip`, `Opening ${availableWorlds[0]}`)
    await loadSave(`/world/${availableWorlds[0]}`, connectOptions)
  }
}

export const openWorldZip = async (...args: Parameters<typeof openWorldZipInner>) => {
  try {
    return await openWorldZipInner(...args)
  } finally {
    possiblyCleanHandle()
  }
}

export const resetLocalStorage = () => {
  resetOptions()
  resetAppStorage()
}

window.resetLocalStorage = resetLocalStorage

export const openFilePicker = (specificCase?: 'resourcepack') => {
  // create and show input picker
  let picker: HTMLInputElement = document.body.querySelector('input#file-zip-picker')!
  if (!picker) {
    picker = document.createElement('input')
    picker.type = 'file'
    picker.accept = specificCase ? '.zip' : [...VALID_REPLAY_EXTENSIONS, '.zip'].join(',')

    picker.addEventListener('change', () => {
      const file = picker.files?.[0]
      picker.value = ''
      if (!file) return
      if (specificCase === 'resourcepack') {
        void (async () => {
          if (!file.name.endsWith('.zip')) {
            const choice = await showOptionsModal(`${file.name.slice(-20)} doesn't look like a .zip. Only .zip resource packs are supported.`, ['Install anyway'])
            if (!choice) return
          }
          await installResourcepackPack(file, createFullScreenProgressReporter())
        })().catch((err) => {
          setLoadingScreenStatus(err.message, true)
        })
      } else {
        // eslint-disable-next-line no-lonely-if
        if (VALID_REPLAY_EXTENSIONS.some(ext => file.name.endsWith(ext)) || file.name.startsWith('packets-replay')) {
          void file.text().then(contents => {
            openFile({
              contents,
              filename: file.name,
              filesize: file.size
            })
          })
        } else {
          // same world screen as a dropped zip
          void import('./worldDrop/droppedWorld').then(async ({ openDroppedWorld }) => openDroppedWorld({ kind: 'zip', name: file.name, file }))
        }
      }
    })
    picker.hidden = true
    document.body.appendChild(picker)
  }

  picker.click()
}

export const resetStateAfterDisconnect = () => {
  miscUiState.gameLoaded = false
  miscUiState.loadedDataVersion = null
  miscUiState.singleplayer = false
  miscUiState.flyingSquid = false
  miscUiState.wanOpened = false
  miscUiState.currentDisplayQr = null

  fsState.saveLoaded = false
}
