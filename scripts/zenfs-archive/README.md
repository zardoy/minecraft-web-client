Browser tests used for the ZenFS migration (see the PR). Run against a dev server or a served production build:

- `ORIGIN=http://localhost:8091 node scripts/zenfs-archive/migrate.cjs $PWD/node_modules/playwright <path to BrowserFS dist/browserfs.js>`
  seeds the old `browserfs` IndexedDB with real BrowserFS, loads the app and checks the copied files byte for byte (and that a deleted file doesn't come back on reload).
- `ORIGIN=http://localhost:8091 node scripts/zenfs-archive/worlds.cjs $PWD`
  creates a world in /data, places a block, saves, then opens it from /data (`?loadSave`), as a zip (`?map`) and as an HTTP dir (`?mapDir`) and checks the block.

The dev config has `writeToDisk: true`: don't run a production build into `dist` while the dev server is running.
