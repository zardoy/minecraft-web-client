#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
java -version 2>&1 | grep -E 'version "21[.]' >/dev/null || { echo "Rebuild the dev container for Java 21."; exit 1; }
mkdir -p .tigercraft
exec 9>.tigercraft/lab.lock
flock -n 9 || { echo "Stop the running lab first."; exit 1; }
choice=${1:-${CLASSROOM_PLUGINS:-}}
if [[ -z $choice ]]; then
  choice=$(node tigercraft/picker.mjs)
fi
dir=$(node tigercraft/paper.mjs "$choice")
if ! grep -qx 'eula=true' "$dir/eula.txt" 2>/dev/null; then
  answer=${EULA:-}
  if [[ -z $answer ]]; then
    read -rp "If you accept https://aka.ms/MinecraftEULA type true: " answer
  fi
  [[ $answer == true ]] || exit 1
  echo eula=true > "$dir/eula.txt"
fi
echo "Bot Lab guest mode • Lab01 through Lab20 • no Microsoft login • local only"
echo "Lab data: $dir"
echo "Private diagnostics on 8080. Never forward 25565. Type stop in Paper to save."
TIGERCRAFT_BACKEND=1 node tigercraft/host.mjs &
host=$!
trap 'kill "$host" 2>/dev/null || true' EXIT
sleep 1
kill -0 "$host"
cd "$dir"
java -XX:ActiveProcessorCount=4 -Xms1G -Xmx5G -jar paper.jar --nogui
