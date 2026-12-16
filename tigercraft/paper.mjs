import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, rmSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync, copyFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export const catalog = JSON.parse(readFileSync(new URL('./plugins.lock.json', import.meta.url)))
export const numbers=['luckychests','soccer','zombies','eaglervators','locust','triplejump','airplane','space','trees','city','themepark','mathworld','proceduralmaze','economy','underwaterworld','backrooms','amongeveryone','wrestling']
const undercity = ['city','zombies','luckychests','eaglervators']
export function select(value) {
  const ids = value === 'undercity' || value === 'u' ? undercity :
    value === 'vanilla' ? [] : value.split(',').map(x=>x.trim()).map(x=>/^[1-9][0-9]*$/.test(x)?numbers[Number(x)-1]:x)
  if (ids.some(id=>!Object.hasOwn(catalog,id)) || new Set(ids).size !== ids.length)
    throw Error('Unknown or repeated plugin. See --list-plugins.')
  if (ids.length > 1 && ids.some(id=>['economy','proceduralmaze','underwaterworld','themepark','soccer','backrooms','amongeveryone','wrestling'].includes(id)))
    throw Error('Run this activity alone to isolate spawn, world or player state.')
  if (ids.includes('airplane') && ids.includes('triplejump'))
    throw Error('Airplane and Triple Jump both handle flight toggles.')
  return [...ids].sort()
}
const root = resolve('.tigercraft')
function artifact(url, hash) {
  const path = root+'/cache/'+hash
  const tmp = path+'.'+process.pid
  const valid = file=>existsSync(file) && createHash('sha256').update(readFileSync(file)).digest('hex')===hash
  if (!valid(path)) {
    execFileSync('curl',['-fLsS','--proto','=https','--retry','3','--max-time','240','-A','TigerCraft/2 (https://github.com/SMalone16/mc-web-client2026)',url,'-o',tmp],{stdio:'inherit'})
    if (!valid(tmp)) throw Error('SHA-256 mismatch for '+url)
    renameSync(tmp,path)
  }
  return path
}
// Source releases pin the manifest and each file. Never run a downloaded
// build script or substitute an older dist jar if compilation fails.
function wrestlingSources (p) {
  if (p.repo !== 'SMalone16/WrestlingMod' ||
      createHash('sha256').update(JSON.stringify(p.sources)).digest('hex') !== p.sha256)
    throw Error('Invalid Wrestling source manifest')
  return ['Bout.java','Check.java','Mat.java','Wrestling.java','plugin.yml'].map(name => {
    const path = name === 'plugin.yml' ? name : 'src/club/' + name
    const hash = p.sources[path]
    if (!/^[0-9a-f]{64}$/.test(hash)) throw Error('Missing hash for '+path)
    return [name, artifact('https://raw.githubusercontent.com/'+p.repo+'/'+p.commit+'/'+path, hash)]
  })
}

function buildWrestling (p, dir, destination) {
  const files = wrestlingSources(p)
  const work = mkdtempSync(root+'/cache/wrestling-')
  const run = (cmd, args, cwd = work) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 2, 2] })
  try {
    for (const [name, file] of files) copyFileSync(file, work+'/'+name)
    // Extract the verified Paperclip libraries without starting a server.
    run('java', ['-Dpaperclip.patchonly=true','-jar','paper.jar'], dir)
    const libs = dir+'/libraries'
    const jars = readdirSync(libs, {recursive:true}).filter(name => name.endsWith('.jar'))
      .map(name => libs+'/'+name)
    if (!jars.length) throw Error('Paper libraries missing for Wrestling')
    run('javac', ['--release','21','-encoding','UTF-8','-proc:none','-cp',jars.join(':'),'-d','.',
      'Bout.java','Check.java','Mat.java','Wrestling.java'])
    run('java', ['-ea','-cp','.','club.Check'])
    for (const name of readdirSync(work+'/club')) {
      if (name.startsWith('Check') && name.endsWith('.class')) rmSync(work+'/club/'+name)
    }
    run('jar', ['--create','--file','WrestlingMod.jar','plugin.yml','club'])
    renameSync(work+'/WrestlingMod.jar', destination)
  } finally {
    rmSync(work, {recursive:true,force:true})
  }
}

export function provision(ids, label) {
  if (!/^[a-zA-Z0-9_-]{1,40}$/.test(label)) throw Error('Use 1–40 letters, digits, underscores or hyphens for SESSION')
  const dir = root+'/named-sessions/'+label+'/'+(ids.join('+')||'vanilla')
  mkdirSync(root+'/cache',{recursive:true})
  mkdirSync(dir+'/plugins',{recursive:true})
  const selected = ids.map(id=>catalog[id])
  const names = selected.map(p=>p.path.split('/').pop())
  const unexpected = readdirSync(dir+'/plugins').filter(x=>/\.jar$/i.test(x)&&!names.includes(x))
  if (unexpected.length || existsSync(dir+'/plugins/update')) throw Error('Unexpected plugins or update directory. Inspect '+dir)
  const pin = JSON.stringify(selected,null,2)
  if (existsSync(dir+'/selection.json') && readFileSync(dir+'/selection.json','utf8')!==pin)
    throw Error('Plugin revision changed. Keep the previous session and use a new SESSION.')
  const hash='2b1e11c038d4ea44d7932c3bbd00c41b120f7e5b7824dd008fdc4dd18e5e8db1'
  const paper=artifact('https://fill-data.papermc.io/v1/objects/'+hash+'/paper-1.21.11-133.jar',hash)
  // Match the Paperclip download context and avoid a second download per world.
  const vanilla=artifact('https://piston-data.mojang.com/v1/objects/64bb6d763bed0a9f1d632ec347938594144943ed/server.jar',
    'f83b8e093865806f931c7e34aae41b177d4c076335263dd124c75d6d65dd1726')
  mkdirSync(dir+'/cache',{recursive:true})
  copyFileSync(vanilla,dir+'/cache/mojang_1.21.11.jar')
  copyFileSync(paper,dir+'/paper.jar')
  selected.forEach((p,i)=>{
    const destination=dir+'/plugins/'+names[i]
    if (p.sources) buildWrestling(p,dir,destination)
    else copyFileSync(artifact('https://raw.githubusercontent.com/'+p.repo+'/'+p.commit+'/'+p.path,p.sha256),destination)
  })
  // The generator must be selected before Paper creates its first overworld.
  if (ids.includes('economy') && !existsSync(dir+'/bukkit.yml')) {
    writeFileSync(dir+'/bukkit.yml','worlds:\n  world:\n    generator: MinecraftEconomy\n')
  }
  writeFileSync(dir+'/selection.json',pin)
  if(existsSync(dir+'/ops.json') && JSON.parse(readFileSync(dir+'/ops.json','utf8')).length)
    throw Error('Guest sessions cannot contain operators. Use a new SESSION.')
  // The loopback gateway validates a named profile and one-use ticket before login.
  writeFileSync(dir+'/server.properties',`server-ip=127.0.0.1
server-port=25565
online-mode=false
white-list=false
enforce-whitelist=false
enforce-secure-profile=false\nlog-ips=false
enable-rcon=false
enable-query=false
max-players=20
view-distance=5
simulation-distance=4
spawn-protection=0
motd=TigerCraft Lab
`)
  return dir
}
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const arg=process.argv[2]
  if (arg==='--list') {
    numbers.forEach((id,i)=>console.log(String(i+1).padStart(2),id.padEnd(20),catalog[id].title,catalog[id].version))
    console.log('undercity            City + Zombies + Lucky Chests + Eaglervators\nvanilla              No classroom plugins')
  } else if (arg==='--verify') {
    mkdirSync(root+'/cache',{recursive:true})
    for (const p of Object.values(catalog)) {
      if (p.sources) wrestlingSources(p)
      else artifact('https://raw.githubusercontent.com/'+p.repo+'/'+p.commit+'/'+p.path,p.sha256)
      console.log('Verified',p.name,p.version)
    }
  } else console.log(provision(select(arg),process.env.SESSION||'lab'))
}
