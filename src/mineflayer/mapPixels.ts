export type MapPatch = {
  columns: number, rows: number, x?: number, y?: number, data?: Uint8Array
}

// Paper sends a full tile followed by rectangular changes during the survey.
export function mergePixels (pixels: Uint8Array, patch: MapPatch) {
  const { columns: w, rows: h, x = 0, y = 0, data } = patch
  if (!data || !w || !h || x < 0 || y < 0 || x + w > 128 || y + h > 128 || data.length !== w * h) return false
  let changed = false
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const offset = (row + y) * 128 + x + col
      const color = data[row * w + col]
      if (pixels[offset] !== color) changed = true
      pixels[offset] = color
    }
  }
  return changed
}
