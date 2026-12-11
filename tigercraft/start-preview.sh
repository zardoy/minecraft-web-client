#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${TIGERCRAFT_ASSET_REVIEW_FILE:?Use the same external private-evaluation review record as the build; see docs/TIGERCRAFT.md}"
# Build and preview must be on the same clean source revision, with the same review scope.
if [ -n "$(git status --porcelain --untracked-files=normal)" ]; then
  echo "Commit or set aside source changes before previewing. Ignored build files are fine." >&2
  exit 1
fi
echo "TEACHER ONLY: ensure port 8080 is Private in the Codespaces Ports tab."
exec node tigercraft/preview.mjs
