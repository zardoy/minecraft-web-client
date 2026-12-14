// Explicitly update one reviewed student build. No execution of downloaded code.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {catalog} from './paper.mjs'

const [id,commit,jar]=process.argv.slice(2)
if(!Object.hasOwn(catalog,id)||!/^[0-9a-f]{40}$/.test(commit))throw Error('Expected activity ID and reviewed 40-character Git commit')
const p=catalog[id]
const path=jar||p.path
if(!/^dist\/[a-zA-Z0-9_.-]+\.jar$/.test(path))throw Error('Expected dist/filename.jar')
const temp=mkdtempSync(join(tmpdir(),'tiger-'))
try {
  const file=join(temp,'candidate.jar')
  execFileSync('curl',['-fsSL','--proto','=https','--max-time','90','--max-filesize','16777216',
    'https://raw.githubusercontent.com/'+p.repo+'/'+commit+'/'+path,'-o',file])
  const yaml=execFileSync('unzip',['-p',file,'plugin.yml'],{encoding:'utf8',maxBuffer:131072})
  const field=name=>yaml.split(/\r?\n/).find(line=>line.startsWith(name+':'))?.split(':')[1].trim().replace(/['"]/g,'')
  const version=field('version'),api=field('api-version')
  if(field('name')!==p.name||!/^\d+\.\d+\.\d+$/.test(version)||!['1.21','1.21.11'].includes(api)||/^(depend|libraries):/m.test(yaml))
    throw Error('Unexpected identity, API, version or dependencies. Review the plugin manually.')
  const sha256=createHash('sha256').update(readFileSync(file)).digest('hex')
  Object.assign(p,{commit,path,version,api,sha256})
  writeFileSync(new URL('./plugins.lock.json',import.meta.url),JSON.stringify(catalog,null,2)+'\n')
  console.log('Pinned',p.name,version,sha256,'Review git diff and use a new SESSION for testing.')
} finally {rmSync(temp,{recursive:true,force:true})}
