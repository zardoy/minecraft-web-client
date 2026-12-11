import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import supportedVersions from '../src/supportedVersions.mjs'
const require=createRequire(import.meta.url)
const version='1.21.11', protocol=774
const data=require('minecraft-data')(version)
assert(data,'minecraft-data profile missing')
assert.equal(data.version.minecraftVersion,version)
assert.equal(data.version.version,protocol)
assert(supportedVersions.includes(version),'browser version filter excludes the target')
const dataPaths=require('minecraft-data/minecraft-data/data/dataPaths.json')
assert(dataPaths.pc[version],'build data path missing')
const dep=require('minecraft-data/package.json')
assert.equal(dep.version,'3.117.0')
const mp=require('minecraft-protocol')
if(Array.isArray(mp.supportedVersions))assert(mp.supportedVersions.includes(version),'minecraft-protocol support list excludes target')
console.log(JSON.stringify({version,protocol,minecraftData:dep.version,clientVersionListed:true,protocolLibraryListChecked:Array.isArray(mp.supportedVersions),gameplayVerified:false},null,2))
