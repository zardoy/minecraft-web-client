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
# Disable the mutable remote extension and optional sound downloads. Upstream
# still bundles extracted assets and downloads vanilla worldgen inputs; the
# review must cover those. Do not deploy a generated bundle from this script.
export GENDATA_EXT_URL=off DISABLE_SERVICE_WORKER=true CONFIG_JSON_SOURCE=REMOTE
export LOCAL_CONFIG_FILE="$PWD/tigercraft/config.review.json"
export NODE_OPTIONS="--max-old-space-size=8192"
corepack pnpm run build
test -s dist/index.html
echo "Private build produced dist/index.html. Not served by startup.sh. Review and browser testing still required."
