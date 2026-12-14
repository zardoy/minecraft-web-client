import {catalog,numbers,select} from './paper.mjs'
import {fileURLToPath} from 'node:url'
import {readSync} from 'node:fs'

export function toggle(current, input) {
  if(input==='0'||input==='vanilla')return []
  const changed=new Set(current)
  for(const id of select(input)){
    if(changed.has(id))changed.delete(id)
    else changed.add(id)
  }
  return changed.size?select([...changed].join(',')):[]
}

// Read only one line at a time so a subsequent EULA answer stays in stdin.
function line(){
  const byte=Buffer.alloc(1)
  let input=''
  while(readSync(0,byte,0,1,null)){
    if(byte[0]===10)return input.trim().toLowerCase()
    input+=byte.toString()
  }
  return 'q'
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  let active=[]
  let notice=''
  for(;;){
    console.error('\nBot Lab   •   Choose plugins')
    numbers.forEach((id,i)=>console.error(String(i+1).padStart(2),active.includes(id)?'[ON]':'[  ]',catalog[id].title))
    console.error('Selected:',active.join(', ')||'None (vanilla)')
    if(notice)console.error(notice)
    process.stderr.write('Number to toggle • U Undercity • 0 clear • Enter start • Q quit > ')
    const input=line()
    if(input==='q')process.exit(1)
    if(!input||input==='start'){
      console.log(active.join(',')||'vanilla')
      break
    }
    try {active=toggle(active,input);notice=''}
    catch(e){notice=e.message+' Toggle off conflicting choices first, or press 0.'}
  }
}
