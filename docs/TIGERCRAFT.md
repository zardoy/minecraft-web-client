# TigerCraft 2.0 implementation contract

> December 14 update • [Paper lab and plugin results](CLASSROOM.md). The current Bot Lab guest plan supersedes the earlier verified-login and startup instructions below. Use `bash startup.sh` for the numbered guest lab and `bash startup.sh --diagnostic` for the original probe. The numbered lab now hosts browser gameplay on 8080. See the current classroom guide above for access and deployment instructions. The remaining text records the earlier plan.

Primary host repository: this fork, branch `tigercraft`. Upstream-tracking `next` stays untouched. Preserve production [TigerCraft](https://github.com/SMalone16/Eaglercraft-1.21.11-Server) and its ExperimentalUpgrade native backend as reference, not a second required Codespace. Gaius is archived as a research path (not a runtime dependency).

## Scope and milestones

| Phase | Deliverable | Exit gate |
| --- | --- | --- |
| 1 | Reproducible hosting foundation, dependency/profile check, safe HTTPS/WSS probe, gated private build recipe | Fresh Codespace starts with bash startup.sh; HTTP and WebSocket probe passes on managed Chrome; source dependencies/profile and build checked separately |
| 2 | Asset and dependency authorization + actual browser build and native Paper 1.21.11 baseline | Inventory all redistributed assets, remove/replace or obtain permissions; clean build without launcher; actual client reaches main menu, no third-party relay requests |
| 3 | Same-origin authenticated fixed-target gateway and Paper orchestration | Paper bound to loopback, gateway permits only that destination; real licensed account and whitelist validated; no open proxy, no unauthenticated playable session, no external relay fallback |
| 4 | Bot Lab plugin port | Port and test selector/catalog from existing server; pin JAR hashes, preserve data/recovery and UUID mappings; individual mechanic tests |
| 5 | Chromebook rendering and concurrency | 20/20 first joins in repeated cold/warm trials; 30 FPS target on actual managed Chromebooks incl. water; 20 TPS, p95 MSPT <40ms, measure host CPU/RAM/network |
| 6 | Classroom deployment | District/privacy/licensing approval, secure identities and tested backups; one command starts everything, one public port, stop/restart and rollback verified |

## Milestone 1: use today

Create a fresh Codespace on `tigercraft` (not the existing Eaglercraft Codespace). Its requested machine is 4 cores, 16 GB RAM, 32 GB storage. Run:

```bash
bash startup.sh
```

Open the forwarded 8080 port. The diagnostic page is safe to expose for teacher testing: no login, assets, TCP connections, or arbitrary proxy routes. Test private first, then public if school rules allow; close the public port afterwards. The page must explicitly say game not ready. On a school Chromebook, verify HTTP and WebSocket independently. If HTTP passes but WebSocket fails, investigate Codespaces ingress or district network, not Minecraft. No other port should be exposed. `bash startup.sh --test` runs the source-only tests. The probe performs one WebSocket upgrade and fixed response; it does not implement Minecraft networking or demonstrate long-lived gameplay.

For dependency/protocol verification, in another terminal run:

```bash
bash startup.sh --check-client
```

This installs frozen pnpm dependencies (Node 22, pnpm 10.32.1). It verifies the locked minecraft-data 3.117.0 profile, numeric protocol 774, the browser's version filter and protocol library's support list if exposed. It does not prove rendering, a real server connection or successful build.

## Build authorization and known blockers

The original client is MIT-licensed, but the upstream build copies mc-assets textures, models, a Mojangles font and other artwork; the general upstream worldgen preparation downloads a vanilla 26.3 client JAR and extracts game data even though our target is 1.21.11. Phase 2A skips this and the mutable extension in multiplayer mode. Review these files, dependency licenses and transitive downloads, including any cached/generated inputs; use only authorized sources. Public npm/GitHub availability is not a redistribution license. Do not upload game-derived artifacts to Actions or publish them. Student use requires district and appropriate rights/entitlement review; an MIT license for original code is not sufficient.

The private build command is provided for a specifically authorized private build only. A reviewer must supply a local JSON document outside the checkout with fields `commit` (exact current git commit), `scope` (`private-build-only`), and `authorizationReference` (real documented authorization covering the upstream build inputs and private use). Set `TIGERCRAFT_ASSET_REVIEW_FILE` to its absolute path and run `bash startup.sh --build-client`. The script verifies the record's shape and commit, not the truth of the legal authorization. It never serves or publishes the output. Do not fabricate a record. Phase 2 should remove unnecessary singleplayer worldgen downloads and replace or obtain authorization for redistributed assets; review private build before public deployment. No official launcher or teacher desktop game is required by the upstream Node build.

## Threat model

Upstream server.js currently calls net-browserify with allowOrigin '*', enables CORS broadly and forwards arbitrary destinations. Do NOT run or publicly forward upstream prod-start, dev-proxy, server.js, or Docker image unchanged. The new host has a fixed route allowlist and no TCP outbound. Later use the browser's direct WebSocket stream for the fixed backend, not an unrestricted CONNECT service. Authentication must be designed before exposing gameplay; upstream Microsoft sign-in expects auth/session capabilities from a proxy and the bundled server does not implement the whole auth flow. Use approved licensed Microsoft accounts and secure Paper online mode; do not implement password collection or fake authentication. A school account alone does not grant Minecraft entitlement. Decide with IT on accounts and licensing. Prevent cross-origin abuse, third-party relays, token leakage, P2P/voice/chat features not needed by the classroom and stale browser sessions. Public Codespaces URL is not identity. Do not log credentials or student names in CI.

## Repository boundaries and compatibility

Pin original source baseline a781948aeb990980adb8e9150b137ecdb201b4ca; do not update Mineflayer/renderer/protocol independently until the baseline has been measured. README.MD documents older support than code; actual locked browser integration is unverified. Start with Paper 1.21.11, Java 21, protocol 774, then upgrade both together only after all acceptance gates pass. No legacy translation. The production plugin picker and project repositories remain independent. No production worlds or player data are copied in phase 1.

## 2026-12-11 checkpoint: Phase 1 passed

Teacher reported successful port 8080 HTTP/WebSocket diagnostic and frozen dependency installation (1,703 packages, 37 seconds), minecraft-data 3.117.0, version 1.21.11, protocol 774, both supported version lists checked. Gameplay remains unverified. Keep pnpm 10.32.1. School-wide network and 20-device tests remain later gates.

## Phase 2A: multiplayer-only build preparation

`TIGERCRAFT_MULTIPLAYER=true` is set by the controlled private build script. It skips the vanilla 26.3 client JAR/worldgen download, loot/cooking extraction, mutable extension and optional generated sounds; uses distinct empty ZIP/JSON placeholders only for unused local-world imports; blocks local-server starts and hides singleplayer buttons. Existing full upstream build is unchanged. Paper, not the browser, provides world generation. The local placeholders are deliberately not a substitute for real game resources. This is not a claim that every unused module is tree-shaken or every third-party network path is disabled.

Run `bash startup.sh --audit-assets` after the dependency check to list the remaining asset packages and tracked artwork/font files for rights review. This is an inventory, not legal clearance. The private build is still gated by documented authorization and will not be served by the diagnostic host. Actual browser compilation, main-menu rendering, Paper connection and real account sign-in remain open.

## Phase 2B: private interface preview

The Phase 2A source checks completed successfully in [GitHub Actions](https://github.com/SMalone16/mc-web-client2026/actions/runs/48860421181). See [asset decision register](TIGERCRAFT-ASSETS.md) for remaining licensing questions. Upstream analytics was removed. `--build-client` creates a hashed local preview receipt (only after a reviewed private-evaluation build); the new preview command rechecks the commit, review record and every generated file. It does not automatically expose or publish the bundle. This preview is not a gameplay endpoint.

After obtaining applicable private-evaluation authorization, follow the review-record instructions above, using the current commit and the actual reference. Stop the existing diagnostic (`Ctrl+C`), set 8080 to **Private** in Ports, then:

```bash
export TIGERCRAFT_ASSET_REVIEW_FILE=/absolute/path/to/actual-review.json
bash startup.sh --build-client
bash startup.sh --preview
```

Open the private forwarded URL in Chrome and enter the temporary preview code printed in the terminal. Never use a Microsoft password here. Do not share the URL or code with students. The menu must render with no singleplayer button, and attempts to connect must not start gameplay. No TCP/WebSocket proxy is exposed. The same-origin-only CSP blocks external scripts, assets and connections, although navigation to external links is not a network isolation guarantee. The existing diagnostic remains the default startup. No service worker is installed by the build; use a fresh browser profile or clear previous site data if needed.

Optional headless menu check in the Codespace, after authorized build: `corepack pnpm exec playwright install chromium` then `bash startup.sh --preview-smoke` (may require OS browser libraries). It starts a separate loopback-only static preview, blocks external requests and checks for the real Connect to server control; no test account is used. The source-only `--test` uses synthetic HTML, not compiled game assets. Passing source tests does not establish actual browser compilation or gameplay. No client artifact is uploaded to GitHub.
