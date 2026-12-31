import { isIosDevice, type DeviceInfo } from './worldgen/lowMemoryDevice'

export const isOffscreenRenderer = (id: string | null | undefined) => !!id?.endsWith('-off-thread')

/** What the player gives up with a renderer in a worker, shown before switching to it. */
export const offscreenRendererLimits = (id: string, device: DeviceInfo): string[] => [
  // the worker's loop runs on a timer there (iOS 26.5: about 65 times a second on a 60 Hz screen)
  ...(isIosDevice(device) ? ['Movement is less even on iPhone and iPad'] : []),
  ...(id === 'threejs-off-thread' && device.userAgent.includes('Android') ? ['Known to be unstable on Android'] : []),
  'Signs, name tags and waypoints use a different font',
  'Videos in the world do not play',
  'VR does not work',
  'Uses a little more memory and power',
]
