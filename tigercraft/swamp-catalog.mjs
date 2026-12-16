// node tigercraft/swamp-catalog.mjs ../MinecraftEconomy/src/main/resources/swamp.psv
import {readFileSync,writeFileSync} from 'node:fs'
const rows=readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/).slice(1)
const lines=rows.map(row=>{
  const [id,name,hp,,,move,,charged,,,mood,motion,size,pace,,,rig,traits,colors]=row.split('|')
  return '  '+id+': '+JSON.stringify({name,hp:+hp,move,charged,mood,motion,scale:size/100,pace:+pace,rig,traits:traits.split(' '),colors:colors.split(' ')})
})
writeFileSync(new URL('../src/swampCatalog.mjs',import.meta.url),
  '// Generated from the pinned Economy swamp.psv by tigercraft/swamp-catalog.mjs\nexport const forms = {\n'+lines.join(',\n')+'\n}\n')
