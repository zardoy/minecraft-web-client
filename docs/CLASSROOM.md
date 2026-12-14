# TigerCraft classroom lab • December 14, 2026

[Create a Codespace on tigercraft](https://codespaces.new/SMalone16/mc-web-client2026?ref=tigercraft). Choose 4 cores and 16 GB. Rebuild the container if it predates the Java 21 feature. Keep 8080 private. Never forward 25565.

```bash
bash startup.sh
```

All plugins start off. Type a number and press Enter to toggle it. Repeat to switch it off. Press Enter on a blank line to launch your selection, including vanilla if empty. Use 0 to clear, U to toggle Undercity or Q to quit. You can also use `bash startup.sh --lab 14` for Economy. Review the Minecraft EULA on first use. Wait for Paper's Done message and the activity's own initialization. Open 8080 and run the checks again. In the Paper terminal type `plugins` to check enabled names, `tps` and `mspt` for server timing, then `stop` to save. Running `bash startup.sh --diagnostic` retains the browser-only diagnostic. Neither mode serves gameplay.

## Private guest testing

Paper listens on loopback with offline profiles, a generated whitelist of Lab01–Lab20 and no guest operators. These names can be impersonated by anyone with direct access. Never forward 25565. The web page only serves diagnostics. Guest names are persistent within a world, so reusing a slot can expose previous inventory, scores or property. Use a fresh SESSION for a different group. The server writes game state and logs. Do not enter personal information. Old verified sessions remain separate.

## Temporary worlds

```bash
SESSION=dec14 bash startup.sh --lab underwaterworld
SESSION=dec14 bash startup.sh --lab undercity
SESSION=dec15 bash startup.sh --lab economy
```

The same label and sorted plugin IDs resume the same data on this Codespace. A new label creates a fresh world. Default label is lab. Data lives under .tigercraft/guest-sessions, outside Git. Do not delete the Codespace while you need its data. For a month-long project stop Paper and copy the whole session directory to approved private storage before changing builds or deleting the Codespace. Restore the directory with the same plugin lock. No automatic expiry or legacy player migration. Never transplant a MathWorld vault or Economy ledger separately.

## Verified builds

The [old selector](https://github.com/SMalone16/Eaglercraft-1.21.11-Server/blob/d38fcb1d2ff24cb02eddadbe6bd5074ce15f7631/classroom/plugins.conf) supplied all 15 activities. [The lock](../tigercraft/plugins.lock.json) records exact Git revisions, JAR paths, internal versions and SHA-256. Paper 1.21.11 build 133 and its matching vanilla server input are also pinned. There is no Velocity, Via translation, legacy floor or EaglerX dependency in this lab.

All rows reached plugin enable and Paper Done in local Java 21 boots. Shared boot names indicate plugins tested together. The last column lists **remaining player checks**.

| ID | Boot | Check in Chrome |
|---|---|---|
| luckychests | Undercity | Generate new chunks, open chest once |
| city | Undercity | Verify buildings and resident paths |
| zombies | Undercity | Enter temple and test round transitions |
| eaglervators | Undercity | Ride the generated elevator with two players |
| underwaterworld | Solo | First join ocean spawn, helmet, airlocks, underwater FPS |
| proceduralmaze | Solo | Wait for maze generation, escape, rewards, next dawn |
| economy | Solo | Join after town ready, transact, restart and check ownership |
| themepark | Solo | Check spawn, attraction protection and prizes |
| mathworld | Solo | Enter, leave and reconnect with original inventory |
| soccer | Solo | Two players kick, score and reset |
| airplane | Solo | Takeoff, steering, landing and reconnect |
| triplejump | Mixed | Check jump count and reset on landing |
| space | Mixed | Check altitude transitions and return |
| trees | Mixed | Fell adjacent trees while watching tick time |
| locust | Mixed | Check isolated vs grouped players at night and mannequin display |

Use solo sessions first. UnderwaterWorld checks the plugin count. Flight toggles overlap between Airplane and Triple Jump. The picker blocks that combination and reserves spawn-sensitive activities for solo testing. Other comma-separated combinations are experimental. Eaglervators' filename says 1.0.0 but the descriptor says 1.0.1. Economy's README says 0.1.0 but its JAR is 0.3.0. The original MathWorld printed a missing layers error. This lock uses a [separate corrected build](https://github.com/SMalone16/MathWorldMod/commit/76a55f0e7741c5f7114736574d1ed320090680ef) that passed fresh generation.

## Retest a student change

Use `bash startup.sh --list-plugins` and `bash startup.sh --verify-plugins` to check the catalog. Review source and compiled JAR provenance first. Plugins run with the server's permissions. Keep secrets out of the Codespace. To update one ID run `bash startup.sh --pin-plugin ID FULL_COMMIT_SHA dist/FILENAME.jar` with the actual reviewed values. Requires unzip. Omit the path if unchanged. Review the lock diff and start a fresh SESSION. Revert that lock change to return to the previous build and label.

## Deployment gates

1. In a second terminal run `bash startup.sh --status` while Paper runs. After `bash startup.sh --check-client`, run `bash startup.sh --bridge-smoke`. The latter opens a temporary loopback WebSocket listener with a random test cookie and fixed destination. It checks origin, admission and destination rejection plus concurrent protocol replies. It is intentionally disconnected from the public host. A server status request does not perform login or load chunks.
2. Resolve [client asset permissions](TIGERCRAFT-ASSETS.md) and run the [private build and menu checks](TIGERCRAFT.md). Wire the approved client to short-lived, teacher-controlled guest sessions. Assign each browser a unique server-selected Lab01–Lab20 slot and bind reconnects to that slot. No student account, email, real name or Microsoft sign-in. Test duplicate and expired access before sharing.
3. Verify a single Chromebook join, stop/restart and reconnect. Repeat with two players, then 20 sharing the school network. Compare vanilla, each solo activity and Undercity. Run cold and warm trials, record first-attempt success and disconnect stage. Target 20/20 joins, 20 TPS, p95 below 40 ms/tick and at least 30 FPS in water and at spawn. Measure chunk generation separately. Current distances of 5 view and 4 simulation are starting points. Check distant mobs and activity triggers before tuning.
4. Publish only the approved same-origin HTTPS/WSS service after these tests. Do not distribute the diagnostic, preview or upstream proxy as a student game link.
