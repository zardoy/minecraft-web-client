import {createHash,randomBytes} from 'node:crypto'
import {readFileSync,existsSync,renameSync,writeFileSync} from 'node:fs'

export function profiles(file){
  const rows=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[]
  const digest=value=>createHash('sha256').update(value).digest('hex')
  return {
    find(name){return rows.find(p=>p.username.toLowerCase()===name.toLowerCase())},
    reserve(name,skin,key){
      if(!/^[A-Za-z0-9_]{3,16}$/.test(name)||/^(lab\d+|console|admin|server|constructor|__proto__|prototype)$/i.test(name)||Object.hasOwn(Object.prototype,name))return null
      const existing=this.find(name)
      if(existing&&(!key||existing.owner!==digest(key)))return null
      const secret=key||randomBytes(32).toString('hex')
      const profile={username:existing?.username??name,skin,owner:digest(secret)}
      const next=rows.filter(p=>p!==existing).concat(profile)
      writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600})
      renameSync(file+'.tmp',file)
      rows.splice(0,rows.length,...next)
      return {username:profile.username,secret}
    }
  }
}
