# Asset decision register — 2026-12-11

The client is independently implemented (MIT source). Its dependency [mc-assets](https://github.com/zardoy/mc-assets) documents that its block models, block states and textures are extracted from Minecraft. The package's code license alone is not a grant for underlying Mojang artwork. See [Minecraft EULA](https://www.minecraft.net/eula) and [Usage Guidelines](https://www.minecraft.net/usage-guidelines). No legal determination is made by this register.

| Input | Current treatment | Classroom decision |
| --- | --- | --- |
| Original TypeScript, Three.js, protocol libraries | Frozen source and package versions | Verify notices and dependency license obligations |
| mc-assets models, textures; renderer/inventory UI assets | Still used by actual client | Replace with compatible original/open assets, or obtain appropriate permission |
| Mojangles font, tracked background/title/UI images | Still used | Review provenance and replace unlicensed assets with original visuals and appropriately licensed font |
| Vanilla 26.3 client JAR and extracted singleplayer recipes/worldgen | Skipped in multiplayer mode | Not needed |
| Mutable extension and optional generated sounds | Skipped | No default remote asset fetch |
| Upstream Umami analytics | Removed from HTML | Do not collect student telemetry without approval |

Run `bash startup.sh --audit-assets > /tmp/tigercraft-assets.json` for candidate paths and package versions. This is not a comprehensive SBOM or clearance. A private evaluation may have different rights from redistribution; use actual authorization applicable to your situation, not a fabricated record. Do not publish compiled assets or upload them to CI. For a future student release, a complete license/provenance review (or a compatible replacement asset pack) and district approval remain required.

The preview does not send credentials, connect to Paper, or permit network relays. It gates access with a temporary local code, blocks external browser resource requests via CSP, and serves only the verified static output. Keep the Codespaces port Private; this gate is not student authentication or a substitute for permission to distribute assets.

## TigerCraft branding and skins

The replacement `assets/loading-bg.jpg` is byte-for-byte the legacy [TigerCraft artwork](https://github.com/SMalone16/Eaglercraft-1.21.11-Server/blob/main/velocity/plugins/eaglerweb/web/js/tigercraft-splash.jpg) (Git blob 647a4cea8e608b3125b73f56d4902ca23ed4a38e). Confirm the original artwork's usage rights as part of the existing asset review. The 22 new character textures in `tigercraft/skin-art.mjs` are original pixel-art archetypes, not imported community or official superhero designs. The optional nine classic textures use wide-arm PNGs already copied from the installed mc-assets dependency; the existing game-derived artwork review applies. No additional third-party texture files or skin-site requests are added. For future community imports, document the artist, source, license/permission, model and any third-party character rights, and review classroom suitability first.
