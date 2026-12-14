#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export TIGERCRAFT_MULTIPLAYER=true TIGERCRAFT_PREVIEW_ONLY=false GENDATA_EXT_URL=off DISABLE_SERVICE_WORKER=true CONFIG_JSON_SOURCE=BUNDLED
unset SINGLE_FILE_BUILD SLIM_BUILD
export LOCAL_CONFIG_FILE="$PWD/tigercraft/config.lab.json"
export NODE_OPTIONS="--max-old-space-size=6500" RAYON_NUM_THREADS=3
corepack pnpm run build
test -s dist/index.html
