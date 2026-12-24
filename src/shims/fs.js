// node `fs` in the browser is ZenFS (issue #113). A plain copy of its module so src/browserfs.ts can replace `promises` with its wrapper
// (read-only worlds, redirects). Mounts are set up there too.
const { fs: zenFs } = require('@zenfs/core')

globalThis.fs ??= { ...zenFs }

module.exports = globalThis.fs
