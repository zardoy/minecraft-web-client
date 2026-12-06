/**
 * One-time move of the saved data (/data: worlds, resource packs) from the BrowserFS IndexedDB database to ZenFS (issue #113).
 * The old database is only read, never changed or deleted, so it stays as a backup.
 * BrowserFS itself is not needed: its key-value layout is read directly (see `parseOldInode`).
 */
import { promises as zenFs } from '@zenfs/core'

const OLD_DB_NAME = 'browserfs'
const OLD_ROOT_KEY = '/'
/** Written to the new storage when the move is complete (or there was nothing to move). Kept in the same storage as the data, so clearing one clears the other. */
export const MIGRATION_MARKER = '/data/.migrated-from-browserfs.json'

type OldInode = { id: string, size: number, mode: number, atime: number, mtime: number }

/** BrowserFS Inode.toBuffer: size u32, mode u16, atime f64, mtime f64, ctime f64, uid u32, gid u32 (all LE), then the data key in ASCII. */
export const parseOldInode = (buffer: ArrayBuffer): OldInode => {
  const view = new DataView(buffer)
  return {
    size: view.getUint32(0, true),
    mode: view.getUint16(4, true),
    atime: view.getFloat64(6, true),
    mtime: view.getFloat64(14, true),
    id: String.fromCodePoint(...new Uint8Array(buffer, 38)),
  }
}

const isOldDirectory = (inode: OldInode) => (inode.mode & 0xF0_00) === 0x40_00

/** Opens the old database only if it exists (opening a missing one would create it). */
const openOldDb = async () => new Promise<IDBDatabase | null>(resolve => {
  let request: IDBOpenDBRequest
  try {
    request = indexedDB.open(OLD_DB_NAME)
  } catch {
    resolve(null)
    return
  }
  request.onupgradeneeded = () => {
    // didn't exist: abort so it isn't created
    request.transaction?.abort()
  }
  request.onsuccess = () => {
    const db = request.result
    if (db.objectStoreNames.contains(OLD_DB_NAME)) {
      resolve(db)
    } else {
      db.close()
      resolve(null)
    }
  }
  request.onerror = () => resolve(null)
  request.onblocked = () => resolve(null)
})

const oldDbGet = async (db: IDBDatabase, key: string) => new Promise<ArrayBuffer | undefined>((resolve, reject) => {
  const request = db.transaction(OLD_DB_NAME, 'readonly').objectStore(OLD_DB_NAME).get(key)
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error ?? new Error(`Failed to read ${key} from the old storage`))
})

type OldEntry = { path: string, inode: OldInode }

const listOldEntries = async (db: IDBDatabase) => {
  const rootData = await oldDbGet(db, OLD_ROOT_KEY)
  if (!rootData) return []
  const entries: OldEntry[] = []
  const decoder = new TextDecoder()
  const walk = async (dirPath: string, dirInode: OldInode) => {
    const listingData = await oldDbGet(db, dirInode.id)
    if (!listingData) return
    const listing: Record<string, string> = JSON.parse(decoder.decode(listingData))
    for (const [name, inodeKey] of Object.entries(listing)) {
      // eslint-disable-next-line no-await-in-loop
      const inodeData = await oldDbGet(db, inodeKey)
      if (!inodeData) {
        console.warn('[fs migration] missing inode for', `${dirPath}/${name}`)
        continue
      }
      const inode = parseOldInode(inodeData)
      const path = `${dirPath}/${name}`
      entries.push({ path, inode })
      // eslint-disable-next-line no-await-in-loop
      if (isOldDirectory(inode)) await walk(path, inode)
    }
  }
  await walk('', parseOldInode(rootData))
  return entries
}

const existingSize = async (path: string) => {
  try {
    return (await zenFs.stat(path)).size
  } catch {
    return undefined
  }
}

export type MigrationProgress = (done: number, total: number) => void

/**
 * Copies everything from the old storage into `/data` (ZenFS, must be mounted). Files that are already there with the same size are skipped,
 * so an interrupted move continues where it stopped. Returns how many files were copied, or undefined when there was nothing to do.
 */
export const migrateFromBrowserFs = async (onProgress?: MigrationProgress) => {
  if (await existingSize(MIGRATION_MARKER) !== undefined) return
  const run = async () => {
    if (await existingSize(MIGRATION_MARKER) !== undefined) return // another tab finished it
    const db = await openOldDb()
    if (!db) {
      await zenFs.writeFile(MIGRATION_MARKER, JSON.stringify({ date: new Date().toISOString(), files: 0, note: 'no old storage' }))
      return
    }
    try {
      const entries = await listOldEntries(db)
      const files = entries.filter(e => !isOldDirectory(e.inode))
      for (const { path } of entries.filter(e => isOldDirectory(e.inode))) {
        // eslint-disable-next-line no-await-in-loop
        await zenFs.mkdir(`/data${path}`, { recursive: true })
      }
      let done = 0
      let copiedBytes = 0
      onProgress?.(done, files.length)
      // a few at a time: keeps memory low (each file is held only while it's copied)
      const queue = [...files]
      const worker = async () => {
        for (let entry = queue.shift(); entry; entry = queue.shift()) {
          const dest = `/data${entry.path}`
          // eslint-disable-next-line no-await-in-loop
          if (await existingSize(dest) !== entry.inode.size) {
            // eslint-disable-next-line no-await-in-loop
            const data = await oldDbGet(db, entry.inode.id)
            if (data === undefined && entry.inode.size > 0) throw new Error(`Old storage is missing the contents of ${entry.path}`)
            // eslint-disable-next-line no-await-in-loop
            await zenFs.writeFile(dest, new Uint8Array(data ?? new ArrayBuffer(0)))
            copiedBytes += entry.inode.size
          }
          // eslint-disable-next-line no-await-in-loop
          await zenFs.utimes(dest, new Date(entry.inode.atime), new Date(entry.inode.mtime)).catch(() => { })
          done++
          onProgress?.(done, files.length)
        }
      }
      await Promise.all(Array.from({ length: 4 }, worker))
      await zenFs.writeFile(MIGRATION_MARKER, JSON.stringify({ date: new Date().toISOString(), files: files.length, copiedBytes }))
      return files.length
    } finally {
      db.close()
    }
  }
  // two tabs opened at once must not copy at the same time
  return navigator.locks ? navigator.locks.request('fs-migration-browserfs', run) : run()
}
