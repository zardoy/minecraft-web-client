#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$(realpath "$0")")"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) === 22 ? 0 : 1)'; then
  echo "TigerCraft requires Node.js 22. Create a fresh Codespace using .devcontainer/devcontainer.json." >&2
  exit 1
fi
case "${1:-}" in
  "") echo "TigerCraft milestone 1: browser hosting and WebSocket diagnostic only."
      echo "Open port 8080 in Codespaces. No Minecraft game, credentials or relay are exposed."
      exec node tigercraft/host.mjs ;;
  --check-client) exec bash tigercraft/check-client.sh ;;
  --build-client) exec bash tigercraft/build-client.sh ;;
  --preview) exec bash tigercraft/start-preview.sh ;;
  --preview-smoke) exec node tigercraft/preview-smoke.mjs ;;
  --audit-assets) exec node tigercraft/audit-assets.mjs ;;
  --test) exec node --test tigercraft/host.test.mjs tigercraft/multiplayer.test.mjs tigercraft/preview.test.mjs ;;
  *) echo "Usage: bash startup.sh [--check-client|--build-client|--preview|--preview-smoke|--audit-assets|--test]" >&2; exit 2 ;;
esac
