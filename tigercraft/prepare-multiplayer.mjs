// Only original, empty placeholders; never reads game jars or cached game data.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
export function prepareMultiplayer(dir){
  mkdirSync(dir,{recursive:true})
  // ZIP end-of-central-directory record, zero entries (22 bytes).
  const emptyZip=Buffer.alloc(22)
  emptyZip.writeUInt32LE(0x06054b50)
  writeFileSync(join(dir,'tigercraft-empty-worldgen.zip'),emptyZip)
  writeFileSync(join(dir,'tigercraft-empty.gamedata'),'{}\n')
}
if(process.argv[1]===fileURLToPath(import.meta.url))prepareMultiplayer('generated')
