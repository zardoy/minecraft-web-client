# TigerCraft • Great Swamp

Use a Codespace on the branch containing this update. Keep the previous classroom session intact. From the repository root, run the following once for a new class, then reuse the same name to resume.

```bash
SESSION=swamp08 bash startup.sh --lab 14
```

Wait for **Great Swamp • 60 forms**, **Minecraft Economy ready**, and **Done**. Open the 8080 web client. A fresh Economy session selects the Valley generator before the first chunk is built. The other activities keep their current worlds. See the [classroom instructions](CLASSROOM.md) for profile and backup details.

## Five-minute field test

1. Look for the green, orange and red stripes at Frost Mart. Buy a ball, or walk out of town and gather resources. Craft redstone dust with a copper, iron or gold ingot or diamond. Aim at a wild creature, check the name and level above the crosshair, then right-click to throw. Diamond guarantees a full-health common catch.
2. Press **P**. Check the Field guide for seen and captured forms. Seen entries show base stats. Choose a party portrait and click Call. Click the companion with either button, aim at a mob and click again. A hit consumes the order. Try again after the cooldown. PvP requires wilderness.
3. Right-click the bright counter on the right at Frost Mart for free healing. Buy a $15 ice on the left for 60 seconds of double catch chance. Buy tonics from the General Store and use them from a companion’s profile. Zero HP is permanent. With three slots filled, a fourth throw is blocked.
4. Buy land and check the special chest at the deed center. Deposit using the top row, reopen from another deed and withdraw from the lower rows.
5. Call a rideable form and choose Ride on its P profile. Move with WASD, look to turn, use Space to jump or climb, Left Ctrl to descend, R to aim and Shift to leave. Try Fernie on land, Jawsnapper on water and Hybird in flight.

[Open the creature field guide](https://github.com/SMalone16/MinecraftEconomy/blob/964f54938decea22189d80a948519b5ee11147f3/GREAT-SWAMP.md)

## Developer checks

The server owns the 60 forms, party, HP, habitat, cooldowns, hit tests and movement. It sends a nearby list through `pawling:swamp`. Each pig body is the server collision and AI carrier. The browser hides its original mesh and mounts a scaled voxel rig on the same entity group. A missing channel leaves other modes alone. Each moving joint has one opaque vertex-colored mesh with baked shading. A timeout, removal or disconnect releases its geometry and material. The authenticated host serves the same 60-form plate as the plugin repository. The browser uses fixed sprite regions and never downloads individual cards. The Playwright smoke test renders six rigs from eight angles under dense blue fog and checks pixel color and menu actions.

The range is level 5 through 30. Wild creatures gain a level per 32 blocks from spawn. Captured forms earn battle XP, with a rising price per level and 4% extra base damage per level. New sessions generate the furnished square with five guilds. Test the office map after the initial survey and again on rejoin. Old towns retain their layout.

When updating the roster, regenerate the browser index and pin the tested Economy jar from the same commit. Install the locked dependencies before running the client tests.

```bash
node tigercraft/swamp-catalog.mjs ../MinecraftEconomy/src/main/resources/swamp.psv
bash startup.sh --test
```

Test two real Chromebooks on the same session before class. Check aiming at moving targets, party selection after closing chat, riding across chunk boundaries, protected PvP and FPS in a crowded habitat.
