import { isIosDevice, type DeviceInfo } from './worldgen/lowMemoryDevice'

// Safari kills the page when it runs out of memory, while the game still runs at 60 FPS, so nothing slower warns before it.
// Measured in singleplayer on an iPhone 14 Pro (2026-12-26): render distance 4 never died. 6 restarted the page in 2 of 3 loads with a WebGL
// renderer and held with WebGPU, where 8 died in 1 of 2 loads. Pages cannot read the memory, so these are fixed numbers.
const IOS_WEBGL_STABLE = 4
const IOS_WEBGPU_STABLE = 6

/** The highest render distance that is known to hold on this device; undefined = no known limit. */
export const stableRenderDistance = (device: DeviceInfo, rendererId: string | undefined): number | undefined => {
  if (!isIosDevice(device)) return undefined
  return rendererId?.startsWith('webgpu') ? IOS_WEBGPU_STABLE : IOS_WEBGL_STABLE
}

/** What to go on with after the browser killed the page at `current`: a step down, and at most the stable one. */
export const renderDistanceAfterCrash = (current: number, stable: number): number => {
  return Math.min(current, Math.max(2, Math.min(stable, current - 1)))
}

/** Chat text that may be kept in the browser storage: login commands contain a password. */
export const draftToKeep = (text: string): string | undefined => {
  if (!text.trim() || /^\/(l|login|reg|register|unregister|cp|changepw|changepass|changepassword)(\s|$)/i.test(text.trim())) return undefined
  return text
}
