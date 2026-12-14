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
revision=$(git rev-parse HEAD)
if [[ ! -s dist/index.html || ! -d node_modules/ws || $(cat dist/.lab-revision 2>/dev/null || true) != "$revision" || ${REBUILD_CLIENT:-0} == 1 ]]; then
  echo "Preparing the classroom browser client. The first build may take several minutes."
  bash tigercraft/check-client.sh
  bash tigercraft/build-lab.sh
  echo "$revision" >dist/.lab-revision
fi
echo "Bot Lab guest mode • 20 named seats • no Microsoft login"
echo "Lab data: $dir"
echo "Game on 8080. Wait for Paper Done before sharing the link. Never forward 25565. Type stop in Paper to save."
TIGERCRAFT_WORLD="$dir" node tigercraft/game.mjs &
host=$!
trap 'kill "$host" 2>/dev/null || true' EXIT
sleep 1
kill -0 "$host"
cd "$dir"
java -XX:ActiveProcessorCount=4 -Xms1G -Xmx5G -jar paper.jar --nogui
