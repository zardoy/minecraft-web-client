import { IndexFS, Inode, Readonly } from '@zenfs/core'
import { withErrno } from 'kerium'

const S_IFDIR = 0o04_0000
const S_IFREG = 0o10_0000

/** The `?mapDir` descriptor index: a folder is an object of its entries, a file is null (see README). */
export type HttpDirIndex = { [name: string]: HttpDirIndex | null }

/**
 * Read-only world folder served over HTTP, described by a `?mapDir` index.
 * The index has no file sizes, so a file is downloaded (one plain GET, no Range headers that would need CORS preflight)
 * the first time it is stat'ed or read, and kept while the world is mounted.
 */
export class HttpDirFS extends Readonly(IndexFS) {
  private readonly downloads = new Map<string, Promise<Uint8Array>>()
  private readonly downloaded = new Map<string, Uint8Array>()

  constructor (index: HttpDirIndex, private readonly baseUrl: string) {
    super(0x68_74_74_70, 'httpdir')
    this.baseUrl = baseUrl.replace(/\/+$/, '')
    const add = (path: string, isDir: boolean) => {
      const ino = this.index._alloc()
      this.index.set(path, new Inode({ ino, data: ino + 1, mode: isDir ? S_IFDIR | 0o555 : S_IFREG | 0o444, size: 0 }))
    }
    const walk = (dir: HttpDirIndex, path: string) => {
      for (const [name, entry] of Object.entries(dir)) {
        const entryPath = `${path === '/' ? '' : path}/${name}`
        add(entryPath, entry !== null)
        if (entry) walk(entry, entryPath)
      }
    }
    add('/', true)
    walk(index, '/')
  }

  private async download (path: string) {
    let pending = this.downloads.get(path)
    if (!pending) {
      const url = this.baseUrl + path.split('/').map(segment => encodeURIComponent(segment)).join('/')
      pending = fetch(url).then(async response => {
        if (!response.ok) throw withErrno(response.status === 404 ? 'ENOENT' : 'EIO', `${response.status} ${response.statusText}: ${url}`)
        const data = new Uint8Array(await response.arrayBuffer())
        this.downloaded.set(path, data)
        this.index.get(path)?.update({ size: data.byteLength })
        return data
      })
      // a failed download can be retried
      pending.catch(() => this.downloads.delete(path))
      this.downloads.set(path, pending)
    }
    return pending
  }

  private isFile (path: string) {
    const inode = this.index.get(path)
    return !!inode && (inode.mode & S_IFREG) === S_IFREG
  }

  async stat (path: string) {
    if (this.isFile(path)) await this.download(path)
    return super.stat(path)
  }

  async read (path: string, buffer: Uint8Array, start: number, end: number) {
    if (!this.index.has(path)) throw withErrno('ENOENT', path)
    const data = await this.download(path)
    buffer.set(data.subarray(start, end))
  }

  protected async remove (): Promise<void> {
    throw withErrno('EROFS')
  }

  protected removeSync (): void {
    throw withErrno('EROFS')
  }

  readSync (path: string, buffer: Uint8Array, start: number, end: number) {
    const data = this.downloaded.get(path)
    if (!data) throw withErrno('EAGAIN', `${path} is not downloaded yet, use the async API`)
    buffer.set(data.subarray(start, end))
  }
}
