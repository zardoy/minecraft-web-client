import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {prepareMultiplayer} from './prepare-multiplayer.mjs'
test('multiplayer placeholders contain no vanilla data and preserve existing upstream cache',()=>{
  const dir=mkdtempSync(join(tmpdir(),'tiger-mp-'))
  try {
    writeFileSync(join(dir,'mc-worldgen-data.zip'),'sentinel')
    prepareMultiplayer(dir)
    const zip=readFileSync(join(dir,'tigercraft-empty-worldgen.zip'))
    assert.equal(zip.length,22);assert.equal(zip.readUInt32LE(0),0x06054b50);assert.equal(zip.subarray(4).every(x=>x===0),true)
    assert.deepEqual(JSON.parse(readFileSync(join(dir,'tigercraft-empty.gamedata'),'utf8')),{})
    assert.equal(readFileSync(join(dir,'mc-worldgen-data.zip'),'utf8'),'sentinel')
  }finally{rmSync(dir,{recursive:true,force:true})}
})
test('multiplayer build keeps vanilla downloads behind the non-multiplayer branch',()=>{
  const cfg=readFileSync(new URL('../rsbuild.config.ts',import.meta.url),'utf8')
  const aliases=readFileSync(new URL('../rsbuildSharedConfig.ts',import.meta.url),'utf8')
  assert.match(cfg,/if \(TIGERCRAFT_MULTIPLAYER\) \{\s*childProcess\.execFileSync[\s\S]*?\} else for[\s\S]*?--vanilla --download 26\.3/)
  assert.match(cfg,/if \(!TIGERCRAFT_MULTIPLAYER && \(!fs\.existsSync\(gamedataFile\)/)
  assert.match(cfg,/if \(!TIGERCRAFT_MULTIPLAYER && !SINGLE_FILE_BUILD && fs\.existsSync\('\.\/generated\/gendata-ext\.zip'\)\)/)
  assert.match(aliases,/tigercraft-empty-worldgen\.zip/)
  assert.match(aliases,/tigercraft-empty\.gamedata/)
})
