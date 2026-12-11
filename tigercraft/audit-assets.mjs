import {readFileSync,readdirSync,statSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
function packageInfo(name){
  try{
    const p=require(name+'/package.json')
    return {name,version:p.version,declaredLicense:p.license??null,repository:p.repository??null,review:'Package metadata is not proof of rights to embedded assets.'}
  }catch{
    return {name,review:'Package metadata unavailable; inspect manually.'}
  }
}
const artwork=[]
function walk(dir){
  if(!existsSync(dir))return
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    const p=join(dir,entry.name)
    if(entry.isDirectory())walk(p)
    else if(entry.isFile()&&/\.(png|jpe?g|webp|gif|svg|ttf|otf|woff2?|ogg|mp3|wav|zip|jar|nbt)$/i.test(p))artwork.push({path:p,bytes:statSync(p).size})
  }
}
walk('assets')
const report={status:'review-required',sourcePackages:['mc-assets','minecraft-data','minecraft-renderer','minecraft-inventory','flying-squid','minecraft-worldgen'].map(packageInfo),trackedAssetCandidates:artwork,upstreamBuildInputs:['mc-assets blockStatesModels.json and entity textures','assets/mojangles.ttf','assets/background, loading-bg, favicon and UI art','Other imported assets and transitive dependencies not exhaustively enumerated'],excludedByMultiplayerMode:['Vanilla client jar worldgen download','Local-world loot and cooking extraction','Remote extension datapack','Optional generated sounds'],note:'Inventory only. Verify provenance, license, and redistribution rights; no game artifact is created or served.'}
console.log(JSON.stringify(report,null,2))
