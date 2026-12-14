/** Pixel filters for scanned pages. Pure functions over RGBA data. */
export const FILTERS = ['Original', 'Auto', 'Perfect', 'Lighten', 'Spark', 'Polish', 'Gray', 'B&W', 'B&W2', 'B&W3'] as const
export type Filter = (typeof FILTERS)[number]

const lum = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]

function histogram(d: Uint8ClampedArray) {
  const h = new Array<number>(256).fill(0)
  for (let i = 0; i < d.length; i += 4) h[lum(d, i) | 0]++
  return h
}
function percentile(h: number[], share: number, total: number) {
  let n = 0
  for (let v = 0; v < 256; v++) if ((n += h[v]) >= total * share) return v
  return 255
}
function otsu(h: number[], total: number) {
  const sum = h.reduce((a, c, v) => a + c * v, 0)
  let w = 0, s = 0, best = 0, at = 127
  for (let v = 0; v < 256; v++) {
    w += h[v]; s += h[v] * v
    if (!w || w === total) continue
    const gap = w * (total - w) * (s / w - (sum - s) / (total - w)) ** 2
    if (gap > best) { best = gap; at = v }
  }
  return at
}
/** Mean brightness around each pixel, for lighting that varies across the page. */
function localMean(d: Uint8ClampedArray, width: number, height: number, part = 40) {
  const sums = new Float64Array((width + 1) * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += lum(d, (y * width + x) * 4)
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row
    }
  }
  const r = Math.max(8, Math.round(width / part))
  return (x: number, y: number) => {
    const x0 = Math.max(0, x - r), x1 = Math.min(width, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(height, y + r + 1)
    const w = width + 1
    return (sums[y1 * w + x1] - sums[y0 * w + x1] - sums[y1 * w + x0] + sums[y0 * w + x0]) / ((x1 - x0) * (y1 - y0))
  }
}

export function applyFilter(image: ImageData, filter: Filter) {
  if (filter === 'Original') return image
  const { data: d, width, height } = image
  const total = width * height
  const h = histogram(d)
  const low = percentile(h, 0.02, total)
  const high = Math.max(low + 40, percentile(h, 0.96, total))
  const cut = otsu(h, total)
  const mean = filter === 'Perfect' || filter === 'B&W2' || filter === 'B&W3' ? localMean(d, width, height, filter === 'Perfect' ? 7 : 40) : null
  // White balance for Perfect: bring the paper colour in each channel to white.
  const paper = [0, 1, 2].map((c) => {
    const ch = new Array<number>(256).fill(0)
    for (let i = 0; i < d.length; i += 4) ch[d[i + c]]++
    return Math.max(60, percentile(ch, 0.85, total))
  })
  const bg = percentile(h, 0.85, total)
  const stretch = (v: number) => ((v - low) * 255) / (high - low)

  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const g = lum(d, i)
      if (filter === 'Gray') d[i] = d[i + 1] = d[i + 2] = g
      else if (filter === 'B&W') d[i] = d[i + 1] = d[i + 2] = g > cut ? 255 : 0
      else if (filter === 'B&W2') d[i] = d[i + 1] = d[i + 2] = g > mean!(x, y) - 10 ? 255 : 0
      else if (filter === 'B&W3') {
        // Soft black and white: keeps faint strokes and stamps readable.
        d[i] = d[i + 1] = d[i + 2] = 255 + (g - mean!(x, y) + 8) * 9
      } else {
        const shade = filter === 'Perfect' ? Math.min(1.8, bg / Math.max(60, mean!(x, y))) : 1
        for (let c = 0; c < 3; c++) {
          let v = d[i + c]
          if (filter === 'Auto') v = stretch(v)
          if (filter === 'Perfect') v = (((v * 255) / paper[c]) * shade - 50) * 1.28
          if (filter === 'Lighten') v = 255 * Math.pow(v / 255, 0.65)
          if (filter === 'Spark') v = (stretch(v) - 128) * 1.3 + 138
          if (filter === 'Polish') v = stretch(v) * 0.9 + 18
          d[i + c] = v
        }
        if (filter === 'Spark' || filter === 'Polish') {
          const grey = lum(d, i), boost = filter === 'Spark' ? 1.45 : 1.15
          for (let c = 0; c < 3; c++) d[i + c] = grey + (d[i + c] - grey) * boost
        }
      }
    }
  }
  return image
}
