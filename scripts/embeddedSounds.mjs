// Basic sounds for single file builds (they have no sounds.js / remote sounds): player hurt, footsteps, block place / break,
// a few UI and item sounds and one music track, inlined into the html as a JSON script.
// The client picks them up in src/sounds/embeddedSounds.ts. The effects are the same files a hosted client loads. Only the music is
// re-encoded small, that needs ffmpeg; without it the build goes on without music.
// Sources: MC_SOUNDS_DIR (a local checkout of the sounds repo, <dir>/minecraft/sounds/<file>.mp3) or the remote baseUrl from sounds.js.
// usage: node scripts/embeddedSounds.mjs [out.json]   (also called by rsbuild.config.ts for single file builds)
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const SOUNDS_MAP_URL = 'https://github.com/zardoy/minecraft-web-client/raw/sounds-generated/sounds-v2.js'
const CACHE_DIR = './generated/embedded-sounds'

/** sound events to keep (all their variants) */
const EVENTS = [
  /^entity\.player\.(hurt|death|attack\.strong|levelup|burp)$/,
  /^entity\.generic\.(hurt|eat|drink)$/,
  /^entity\.item\.pickup$/,
  /^block\.(grass|stone|wood|gravel|sand|wool|snow)\.(step|place|break)$/,
  /^ui\.button\.click$/,
]
/** music is big: only these tracks are kept in music.game */
const MUSIC_FILES = new Set(['music/game/wet_hands'])

const MUSIC_ARGS = ['-ac', '1', '-ar', '32000', '-b:a', '48k']

const versionToNumber = (ver) => {
  const [x, y = '0', z = '0'] = ver.split('.')
  return +`${x.padStart(2, '0')}${y.padStart(2, '0')}${z.padStart(2, '0')}`
}

const hasFfmpeg = () => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

/** the CDN copy of a raw file on GitHub, which answers 429 to busy addresses (CI runners share theirs) */
const mirrorOf = (url) => {
  const [, owner, repo, branch, file] = /^https:\/\/(?:raw\.githubusercontent\.com\/([^/]+)\/([^/]+)|github\.com\/([^/]+)\/([^/]+)\/raw)\/([^/]+)\/(.+)$/.exec(url)?.filter(part => part !== undefined) ?? []
  return file && `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${file}`
}

const download = async (url) => {
  let sources = [url, mirrorOf(url)].filter(Boolean)
  let problem
  for (let attempt = 0; attempt < 4 && sources.length > 0; attempt++) {
    if (attempt) await new Promise(resolve => { setTimeout(resolve, 1000 * 2 ** attempt) })
    for (const source of sources) {
      try {
        const res = await fetch(source)
        if (res.ok) return Buffer.from(await res.arrayBuffer())
        problem = `${res.status} from ${source}`
        // a missing file stays missing, only a busy or broken server is asked again
        if (res.status < 500 && ![408, 429].includes(res.status)) sources = sources.filter(other => other !== source)
      } catch (err) {
        problem = `${err.message} from ${source}`
      }
    }
  }
  throw new Error(`download failed: ${problem}`)
}

const loadSoundsMap = async () => {
  const file = './generated/sounds.js'
  if (!fs.existsSync(file)) {
    const data = await download(SOUNDS_MAP_URL)
    fs.mkdirSync('./generated', { recursive: true })
    fs.writeFileSync(file, data)
  }
  const sandbox = {}
  new Function('window', fs.readFileSync(file, 'utf8'))(sandbox)
  return { allSoundsMap: sandbox.allSoundsMap, meta: sandbox.allSoundsMeta }
}

const readSource = async (file, baseUrl) => {
  const localDir = process.env.MC_SOUNDS_DIR
  if (localDir) {
    const local = path.join(localDir, 'minecraft/sounds', `${file}.mp3`)
    if (fs.existsSync(local)) return fs.readFileSync(local)
  }
  return download(`${baseUrl.replace(/\/$/, '')}/minecraft/sounds/${file}.mp3`)
}

/**
 * Effects go in unchanged: they are small, and most of a grass footstep is above 8 kHz, which a low bitrate cuts off (it sounded dull and quiet).
 * Music is 1.4 MB per track and has nothing up there.
 */
const readPacked = async (file, baseUrl) => {
  const isMusic = file.startsWith('music/')
  const out = path.join(CACHE_DIR, `${file}${isMusic ? '.m' : ''}.mp3`)
  if (!fs.existsSync(out)) {
    fs.mkdirSync(path.dirname(out), { recursive: true })
    const src = `${out}.src.mp3`
    // write next to the cache entry and publish it only once it is complete: an interrupted run must not leave a truncated file that later builds embed
    const tmp = `${out}.tmp.mp3`
    try {
      fs.writeFileSync(src, await readSource(file, baseUrl))
      if (isMusic) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, ...MUSIC_ARGS, '-codec:a', 'libmp3lame', tmp])
      fs.renameSync(isMusic ? tmp : src, out)
    } finally {
      fs.rmSync(src, { force: true })
      fs.rmSync(tmp, { force: true })
    }
  }
  return fs.readFileSync(out)
}

/** @returns {Promise<string>} JSON `{ map: { [version]: { "id;event": "volume;file;weight,..." } }, files: { [file]: base64 } }` */
export const buildEmbeddedSounds = async ({ minVersion = process.env.MIN_MC_VERSION, maxVersion = process.env.MAX_MC_VERSION } = {}) => {
  const withMusic = hasFfmpeg()
  if (!withMusic) console.warn('[embedded sounds] ffmpeg not found, the single file build will have no music')
  const { allSoundsMap, meta } = await loadSoundsMap()
  const min = minVersion ? versionToNumber(minVersion) : 0
  const max = maxVersion ? versionToNumber(maxVersion) : Infinity
  const map = {}
  const files = new Set()
  for (const [version, sounds] of Object.entries(allSoundsMap)) {
    const n = versionToNumber(version)
    if (n < min || n > max || !Object.keys(sounds).length) continue
    const subset = {}
    for (const [key, packed] of Object.entries(sounds)) {
      const name = key.split(';')[1]
      const isMusic = name === 'music.game'
      if (isMusic ? !withMusic : !EVENTS.some(re => re.test(name))) continue
      const variants = packed.split(',').filter(v => !isMusic || MUSIC_FILES.has(v.split(';')[1]))
      if (!variants.length) continue
      for (const v of variants) files.add(v.split(';')[1])
      subset[key] = variants.join(',')
    }
    map[version] = subset
  }
  const out = {}
  let bytes = 0
  for (const file of [...files].sort()) {
    const data = await readPacked(file, meta.baseUrl)
    bytes += data.length
    out[file] = data.toString('base64')
  }
  console.log(`[embedded sounds] ${files.size} files, ${(bytes / 1024).toFixed(0)} KB (mp3), ${Object.keys(map).length} versions`)
  return JSON.stringify({ map, files: out })
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file://').href) {
  const json = await buildEmbeddedSounds()
  if (json && process.argv[2]) fs.writeFileSync(process.argv[2], json, 'utf8')
  if (json) console.log(`json: ${(json.length / 1024).toFixed(0)} KB`)
}
