/** Scan filters. All but Original and Lighten first remove shadows by estimating the bare paper. */
export const FILTERS = ['Original', 'Auto', 'Perfect', 'Lighten', 'Spark', 'Polish', 'Gray', 'B&W', 'B&W2', 'B&W3'] as const
export type Filter = (typeof FILTERS)[number]

/** Paper colour per tile (bright percentile, so ink is ignored), blended smoothly between tiles. */
function paperMap(d: Uint8ClampedArray, w: number, h: number) {
  const t = Math.max(16, Math.round(Math.max(w, h) / 24)), cols = Math.ceil(w / t), rows = Math.ceil(h / t)
  const map = new Float32Array(cols * rows * 3)
  // The page's own brightness. A dark table is never mistaken for shaded paper and washed out.
  const sample: number[] = []
  for (let i = 0; i < d.length; i += 4 * 97) sample.push(d[i] + d[i + 1] + d[i + 2])
  sample.sort((a, b) => a - b)
  const floor = Math.max(70, (sample[Math.floor(sample.length * 0.9)] / 3) * 0.55)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let k = 0; k < 3; k++) {
    const v: number[] = []
    for (let y = r * t; y < Math.min(h, (r + 1) * t); y += 3) for (let x = c * t; x < Math.min(w, (c + 1) * t); x += 3) v.push(d[(y * w + x) * 4 + k])
    v.sort((a, b) => a - b)
    map[(r * cols + c) * 3 + k] = Math.max(floor, v[Math.floor(v.length * 0.9)] ?? 255)
  }
  // Each tile takes the brightest value nearby, so the edge of a page casts no halo onto the table.
  const raw = map.slice()
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let k = 0; k < 3; k++) {
    for (let y = Math.max(0, r - 2); y <= Math.min(rows - 1, r + 2); y++) for (let x = Math.max(0, c - 2); x <= Math.min(cols - 1, c + 2); x++) {
      map[(r * cols + c) * 3 + k] = Math.max(map[(r * cols + c) * 3 + k], raw[(y * cols + x) * 3 + k])
    }
  }
  return (x: number, y: number, k: number) => {
    const fx = Math.min(cols - 1, Math.max(0, x / t - 0.5)), fy = Math.min(rows - 1, Math.max(0, y / t - 0.5))
    const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(cols - 1, x0 + 1), y1 = Math.min(rows - 1, y0 + 1), a = fx - x0, b = fy - y0
    const at = (cx: number, cy: number) => map[(cy * cols + cx) * 3 + k]
    return (at(x0, y0) * (1 - a) + at(x1, y0) * a) * (1 - b) + (at(x0, y1) * (1 - a) + at(x1, y1) * a) * b
  }
}

// [black point, white point, saturation] applied after the paper is flattened.
const TONE: Partial<Record<Filter, [number, number, number]>> = {
  Auto: [25, 240, 1], Perfect: [70, 228, 1.1], Spark: [60, 232, 1.5], Polish: [35, 248, 1.15],
  Gray: [35, 238, 0], 'B&W': [178, 188, 0], 'B&W2': [150, 215, 0], 'B&W3': [110, 232, 0],
}

export function applyFilter(image: ImageData, filter: Filter, brightness = 0, contrast = 0) {
  const { data: d, width: w, height: h } = image
  const tone = TONE[filter]
  const paper = tone ? paperMap(d, w, h) : null
  const gain = 1 + contrast / 100
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const px = [d[i], d[i + 1], d[i + 2]]
      if (tone) {
        const [lo, hi] = tone
        for (let k = 0; k < 3; k++) px[k] = (((px[k] * 255) / paper!(x, y, k) - lo) * 255) / (hi - lo)
        const grey = 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2]
        for (let k = 0; k < 3; k++) px[k] = grey + (px[k] - grey) * tone[2]
      }
      for (let k = 0; k < 3; k++) {
        let v = Math.min(255, Math.max(0, px[k]))
        if (filter === 'Lighten') v = 255 * Math.pow(v / 255, 0.65)
        d[i + k] = (v - 128) * gain + 128 + brightness * 1.2
      }
    }
  }
  return image
}
