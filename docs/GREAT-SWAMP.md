# TigerCraft • Great Swamp

Use a Codespace on the branch containing this update. Keep the previous classroom session intact. From the repository root, run the following once for a new class, then reuse the same name to resume.

```bash
SESSION=greatswamp01 bash startup.sh --lab 14
```

Wait for **Great Swamp • 60 forms**, **Minecraft Economy ready**, and **Done**. Open the 8080 web client. A fresh Economy session selects the Valley generator before the first chunk is built. The other activities keep their current worlds. See the [classroom instructions](CLASSROOM.md) for profile and backup details.

## Five-minute field test

1. Walk out of town. Watch for the habitat label. Craft redstone dust with a copper, iron or gold ingot or diamond. Throw a ball at a wild creature. Diamond guarantees a full-health common catch.
2. Press **P** and select a card to call it. Click the companion with either button, aim at a mob and click again. A hit consumes the order. Try again after the cooldown. PvP requires wilderness.
3. Buy a tonic from the blue shop and use the matching bottle beneath the card. Zero HP is permanent. With three slots filled, a fourth throw is blocked.
4. Buy land and check the special chest at the deed center. Deposit using the top row, reopen from another deed and withdraw from the lower rows.
5. Call a rideable form and choose its saddle in P. Move with WASD, look to turn, use Space to jump or climb, Left Ctrl to descend, R to aim and Shift to leave. Try Fernie on land, Jawsnapper on water and Hybird in flight.

[Open the creature field guide](https://github.com/SMalone16/MinecraftEconomy/blob/6dfbb8626a79b7690dd0c0630bd8412b8e430df9/GREAT-SWAMP.md)

## Developer checks

The server owns the 60 forms, party, HP, habitat, cooldowns, hit tests and movement. It sends a nearby list through `pawling:swamp`. Each pig body is the server collision and AI carrier. The browser hides its original mesh and mounts a scaled voxel rig on the same entity group. A missing channel leaves other modes alone. Each joint batches its cubes into a single instanced draw. A timeout, removal or disconnect disposes the instance buffers.

When updating the roster, regenerate the browser index and pin the tested Economy jar from the same commit. Install the locked dependencies before running the client tests.

```bash
node tigercraft/swamp-catalog.mjs ../MinecraftEconomy/src/main/resources/swamp.psv
bash startup.sh --test
```

Test two real Chromebooks on the same session before class. Check aiming at moving targets, party selection after closing chat, riding across chunk boundaries, protected PvP and FPS in a crowded habitat.
