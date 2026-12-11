#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v corepack >/dev/null || { echo "Corepack is missing; use the Node 22 Codespace image." >&2; exit 1; }
# Frozen lock: no branch-tip upgrades, no regenerated lock.
corepack pnpm --version
test "$(corepack pnpm --version)" = "10.32.1"
corepack pnpm install --frozen-lockfile
node tigercraft/check-protocol.mjs
