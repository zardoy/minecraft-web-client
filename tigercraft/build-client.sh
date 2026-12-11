#!/usr/bin/env bash
# Build-only, never publish or serve the resulting bundle.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${TIGERCRAFT_ASSET_REVIEW_FILE:?Set an external review record authorizing this exact private build; see docs/TIGERCRAFT.md}"
node --input-type=module - "$TIGERCRAFT_ASSET_REVIEW_FILE" "$(git rev-parse HEAD)" <<'NODE'
import {readFileSync,realpathSync} from 'node:fs'
import {isAbsolute,relative} from 'node:path'
const [file,commit]=process.argv.slice(2)
if(!isAbsolute(file))throw Error('Review path must be absolute')
const actual=realpathSync(file)
const rel=relative(process.cwd(),actual)
if(!rel.startsWith('../'))throw Error('Review record must be outside Git checkout')
const record=JSON.parse(readFileSync(actual,'utf8'))
if(record.commit!==commit||record.scope!=='private-build-only'||typeof record.authorizationReference!=='string'||!record.authorizationReference.trim())throw Error('No matching private build authorization record')
NODE
bash tigercraft/check-client.sh
# Multiplayer only: no vanilla worldgen jar, extracted singleplayer data or mutable extension.
# Other extracted assets still need review. Do not deploy the generated bundle.
export TIGERCRAFT_MULTIPLAYER=true GENDATA_EXT_URL=off DISABLE_SERVICE_WORKER=true CONFIG_JSON_SOURCE=REMOTE
export SINGLE_FILE_BUILD=false SLIM_BUILD=false
# Clean only ignored output, so a prior general-purpose build cannot leak stale artifacts.
rm -rf -- dist
export LOCAL_CONFIG_FILE="$PWD/tigercraft/config.review.json"
export NODE_OPTIONS="--max-old-space-size=8192"
corepack pnpm run build
test -s dist/index.html
echo "Private build produced dist/index.html. Not served by startup.sh. Review and browser testing still required."
