import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,lstatSync,mkdirSync,writeFileSync,realpathSync} from 'node:fs'
import {resolve,relative,join,isAbsolute} from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
export const sha = data => createHash('sha256').update(data).digest('hex')
export const revision = () => execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
export function readReview(file,commit){
  if(!file||!isAbsolute(file))throw Error('Set TIGERCRAFT_ASSET_REVIEW_FILE to an absolute path outside this checkout')
  const path=realpathSync(file)
  if(!relative(process.cwd(),path).startsWith('../'))throw Error('Review record must remain outside checkout')
  const raw=readFileSync(path)
  const record=JSON.parse(raw)
  if(record.commit!==commit||record.scope!=='private-build-only'||typeof record.authorizationReference!=='string'||!record.authorizationReference.trim())throw Error('Review scope or revision does not match')
  return sha(raw)
}
export function inventory(root){
  const result={}
  if(!lstatSync(root).isDirectory())throw Error('Build directory must be a real directory')
  function walk(dir){
    for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      const full=join(dir,entry.name)
      if(entry.isSymbolicLink())throw Error('Symlinks in build output are not allowed')
      if(entry.isDirectory())walk(full)
      else if(entry.isFile()){
        const path=relative(root,full).split('\\').join('/')
        if(path.split('/').some(part=>part.startsWith('.')))throw Error('Hidden build file: '+path)
        if(/\.(?:jar|exe|dll|so|pem|key|env)$/i.test(path))throw Error('Unexpected build file: '+path)
        result[path]={bytes:lstatSync(full).size,sha256:sha(readFileSync(full))}
      }else throw Error('Unexpected filesystem entry')
    }
  }
  walk(root)
  if(!result['index.html']||!result['config.json'])throw Error('Missing browser index or config')
  if(result['service-worker.js']||result['gendata-ext.zip'])throw Error('Unexpected service worker or remote extension')
  return result
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const commit=revision()
  const review=readReview(process.env.TIGERCRAFT_ASSET_REVIEW_FILE,commit)
  const files=inventory(resolve('dist'))
  mkdirSync('.tigercraft',{recursive:true})
  writeFileSync('.tigercraft/preview.json',JSON.stringify({commit,review,mode:'teacher-interface-only',files},null,2)+'\n',{mode:0o600})
  console.log('Verified preview inventory: '+Object.keys(files).length+' files. No artifacts published.')
}
