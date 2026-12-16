# TigerCraft classroom lab • December 14, 2026

**Economy 14** now includes [Great Swamp creatures and controls](GREAT-SWAMP.md). Start with a fresh session label.

[Create a Codespace on tigercraft](https://codespaces.new/SMalone16/mc-web-client2026?ref=tigercraft). Choose 4 cores and 16 GB. Rebuild the container if it predates the Java 21 feature. Start with 8080 private. Never forward 25565.

```bash
bash startup.sh
```

All plugins start off. Type a number and press Enter to toggle it. Repeat to switch it off. Press Enter on a blank line to launch your selection, including vanilla if empty. Use 0 to clear, U to toggle Undercity or Q to quit. You can also use `bash startup.sh --lab 14` for Economy. Review the Minecraft EULA on first use. Wait for Paper's Done message and the activity's own initialization. Open 8080. Pick a nickname and a skin, then click Join world. In Economy type /jobs and confirm a profession with the emerald. In the Paper terminal type `plugins` to check enabled names, `tps` and `mspt` for server timing, then `stop` to save. Running `bash startup.sh --diagnostic` retains the browser-only diagnostic. If the page still shows network checks, stop the old process, update tigercraft and run the default command.

## Skin gallery and branding

The login and game loader reuse the original TigerCraft splash from the legacy repo. The gallery contains six original robot suits and 22 new original wide-arm designs grouped into Adventurers, Heroes, Fantasy and Animals. The nine Minecraft classic wide-arm textures are also listed if present and valid in the existing locally built entity assets; no new Mojang textures are downloaded or committed. See [asset register](TIGERCRAFT-ASSETS.md). Existing skin IDs and profile ownership are preserved. Choose another skin using the same nickname to change your appearance. The gallery never loads from external skin sites or accepts unmoderated uploads.

Keep classroom development on `tigercraft`; `next` is the base web client. Review and test upstream changes before integrating them.

## Browser playtest

The first run installs locked dependencies and compiles the supplied client locally before starting Paper. Subsequent runs reuse the build at the same commit. Use `REBUILD_CLIENT=1 bash startup.sh` after local edits. This build uses three chunks of client render distance on ChromeOS or devices reporting four or fewer logical cores, four on other devices, omits optional sounds, and disables singleplayer. Do not run the upstream proxy.

Use the terminal URL in a full Chrome tab. For approved student testing, share just the forwarded 8080 HTTPS link with your group. A private Codespaces port requires GitHub access. If permitted, change only 8080 to Public for the session and return it to Private after testing. Anyone with access to the link can choose a nickname and join. Never enter a real name or password. Guest slots are per browser profile, one connected tab per profile. Refresh the same tab to reconnect. A disconnected seat is reserved for ten minutes. Use separate devices or isolated browser profiles for concurrent testing.

The bundle is generated from this fork and its dependencies, including game-derived resources. Hosting capability does not establish redistribution rights or district approval. See [asset inventory](TIGERCRAFT-ASSETS.md). No compiled client is committed.

## Private guest testing

Paper listens on loopback with offline profiles, the static whitelist disabled and no guest operators. These names can be impersonated by anyone with direct access. Never forward 25565. The same-origin HTTP client exchanges its guest cookie for a single-use ticket valid for 30 seconds. The browser sends it in the first WebSocket frame on `/play`. The gateway checks the ticket and matches the login name to the assigned slot before forwarding login packets to Paper. Nicknames are reserved per world using a hashed browser key in profiles.json. The corresponding cookie lasts 31 days. Use the same Chrome profile and Codespace URL with the same nickname to resume a balance. A different nickname starts a separate character. Clearing cookies, switching devices or changing Codespace URLs loses that browser’s proof of ownership. Changing skins preserves identity. Do not share a browser profile between students. Use a fresh SESSION for a different group. The server writes game state and logs. Do not enter personal information. Old verified sessions remain separate.

## Temporary worlds

```bash
SESSION=dec14 bash startup.sh --lab underwaterworld
SESSION=dec14 bash startup.sh --lab undercity
SESSION=dec15 bash startup.sh --lab economy
```

The same label and sorted plugin IDs resume the same data on this Codespace. A new label creates a fresh world. Default label is lab. Data lives under .tigercraft/named-sessions, outside Git. Do not delete the Codespace while you need its data. For a month-long project stop Paper and copy the whole session directory to approved private storage before changing builds or deleting the Codespace. Restore the directory with the same plugin lock. No automatic expiry or legacy player migration. Never transplant a MathWorld vault or Economy ledger separately.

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

Use solo sessions first. UnderwaterWorld checks the plugin count. Flight toggles overlap between Airplane and Triple Jump. The picker blocks that combination and reserves spawn-sensitive activities for solo testing. Other comma-separated combinations are experimental. Eaglervators' filename says 1.0.0 but the descriptor says 1.0.1. Economy 0.4.0 comes from the dedicated named-player branch. The old guest worlds remain untouched. The original MathWorld printed a missing layers error. This lock uses a [separate corrected build](https://github.com/SMalone16/MathWorldMod/commit/76a55f0e7741c5f7114736574d1ed320090680ef) that passed fresh generation.

## Retest a student change

Use `bash startup.sh --list-plugins` and `bash startup.sh --verify-plugins` to check the catalog. Review source and compiled JAR provenance first. Plugins run with the server's permissions. Keep secrets out of the Codespace. To update one ID run `bash startup.sh --pin-plugin ID FULL_COMMIT_SHA dist/FILENAME.jar` with the actual reviewed values. Requires unzip. Omit the path if unchanged. Review the lock diff and start a fresh SESSION. Revert that lock change to return to the previous build and label.

## Deployment gates

1. In a second terminal run `bash startup.sh --status` while Paper runs. After `bash startup.sh --check-client`, run `bash startup.sh --bridge-smoke`. The latter opens a temporary loopback WebSocket listener with a random test cookie and fixed destination. It checks origin, admission and destination rejection plus concurrent protocol replies. It is intentionally disconnected from the public host. A server status request does not perform login or load chunks.
2. Verify first login, visible terrain, movement, reconnect and a restart on the forwarded URL. Check the browser console and Paper log separately. Guest slots do not verify identity.
3. Test two players, then 20 on the school network. Compare vanilla, solo activities and Undercity on cold and warm starts. Target 20/20 joins, 20 TPS, p95 below 40 ms/tick and at least 30 FPS in water and at spawn. Server view and simulation distances start at 5 and 4. Measure chunk generation separately.
