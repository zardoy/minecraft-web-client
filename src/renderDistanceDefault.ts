import { isIosDevice, type DeviceInfo } from './worldgen/lowMemoryDevice'

const isPhoneOrTablet = (device: DeviceInfo) => isIosDevice(device) ||
  /android|mobi/i.test(device.userAgent) ||
  // Android tablets ask for the desktop site and call themselves Linux
  (device.userAgent.includes('Linux') && (device.maxTouchPoints ?? 0) > 1)

/**
 * In chunks, for players who never chose one.
 * - Low-end phones (weak GPU, and a weak CPU with it): 2. Replay of a real play.mcraft.fun walk on a Mali-G57 phone (60 FPS cap): 3 had ~30
 *   frames over 50 ms per minute and a hitch in a quarter of all seconds, 2 had 2 per minute (3 % of seconds) at 56 FPS.
 * - Computers with WebGPU: 6. Far land starts where the real chunks end and looks best from there on; 8 chunks take 1.4 ms per frame on
 *   an M5 Mac. Not with 4 GB of memory or less: the own world needs about 0.8 MB per chunk.
 * - All others: 3.
 */
export const defaultRenderDistance = (device: DeviceInfo, { isWeakGpu, isWebgpu }: { isWeakGpu: boolean, isWebgpu: boolean }): number => {
  if (isWeakGpu) return 2
  // only Chromium tells the memory
  return isWebgpu && !isPhoneOrTablet(device) && (device.deviceMemory ?? 8) > 4 ? 6 : 3
}
