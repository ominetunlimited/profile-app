/** Find the page in a photo and flatten it. Corners are fractions of the image, clockwise from top left. */
export type Quad = [number, number][]
export const FULL: Quad = [[0, 0], [1, 0], [1, 1], [0, 1]]

function pixels(source: CanvasImageSource, w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h)
}

/** Paper is the largest bright region. Returns the whole image when the result is not a believable page. */
export function detectPage(source: ImageBitmap): Quad {
  const s = 360 / Math.max(source.width, source.height)
  const w = Math.round(source.width * s), h = Math.round(source.height * s), n = w * h
  const d = pixels(source, w, h).data
  // Paper is bright and fairly colourless, so subtract saturation from brightness.
  const g = new Uint8Array(n), hist = new Array<number>(256).fill(0)
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], gr = d[i * 4 + 1], b = d[i * 4 + 2]
    g[i] = Math.max(0, (r + gr + b) / 3 - (Math.max(r, gr, b) - Math.min(r, gr, b)) * 0.5)
    hist[g[i]]++ // count the stored whole number, not the fraction
  }
  const sum = hist.reduce((a, c, v) => a + c * v, 0)
  let wb = 0, sb = 0, best = 0, cut = 127
  for (let v = 0; v < 256; v++) {
    wb += hist[v]; sb += hist[v] * v
    if (!wb || wb === n) continue
    const gap = wb * (n - wb) * (sb / wb - (sum - sb) / (n - wb)) ** 2
    if (gap > best) { best = gap; cut = v }
  }
  const seen = new Uint8Array(n)
  let page: number[] = []
  for (let start = 0; start < n; start++) {
    if (seen[start] || g[start] <= cut) continue
    const region = [start]
    seen[start] = 1
    for (let k = 0; k < region.length; k++) {
      const p = region[k], x = p % w
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < n && !seen[q] && g[q] > cut) { seen[q] = 1; region.push(q) }
      }
    }
    if (region.length > page.length) page = region
  }
  if (page.length < n * 0.2) return FULL
  const pick = (score: (x: number, y: number) => number): [number, number] => {
    let at = page[0], top = -Infinity
    for (const p of page) { const v = score(p % w, (p / w) | 0); if (v > top) { top = v; at = p } }
    return [(at % w) / (w - 1), ((at / w) | 0) / (h - 1)]
  }
  const quad: Quad = [pick((x, y) => -x - y), pick((x, y) => x - y), pick((x, y) => x + y), pick((x, y) => y - x)]
  const area = Math.abs(quad.reduce((a, [x, y], i) => a + x * quad[(i + 1) % 4][1] - quad[(i + 1) % 4][0] * y, 0)) / 2
  if (area <= 0.2) return FULL
  // Pull the corners in very slightly so no sliver of the table is left on the page.
  const cx = quad.reduce((a, p) => a + p[0], 0) / 4, cy = quad.reduce((a, p) => a + p[1], 0) / 4
  return quad.map(([x, y]) => [x + (cx - x) * 0.012, y + (cy - y) * 0.012])
}

/** Perspective correction: map each output pixel back into the photo. */
export function warp(source: ImageBitmap, quad: Quad, longest: number) {
  const s = Math.min(1, 2400 / Math.max(source.width, source.height))
  const W = Math.round(source.width * s), H = Math.round(source.height * s)
  const from = pixels(source, W, H).data
  const [p0, p1, p2, p3] = quad.map(([x, y]) => [x * (W - 1), y * (H - 1)])
  const len = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
  let w = Math.max(len(p0, p1), len(p3, p2)), h = Math.max(len(p0, p3), len(p1, p2))
  const k = Math.min(1, longest / Math.max(w, h))
  w = Math.max(2, Math.round(w * k)); h = Math.max(2, Math.round(h * k))
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dx3 = p0[0] - p1[0] + p2[0] - p3[0]
  const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], dy3 = p0[1] - p1[1] + p2[1] - p3[1]
  const den = dx1 * dy2 - dx2 * dy1 || 1
  const g = (dx3 * dy2 - dx2 * dy3) / den, hh = (dx1 * dy3 - dx3 * dy1) / den
  const a = p1[0] - p0[0] + g * p1[0], b = p3[0] - p0[0] + hh * p3[0]
  const d = p1[1] - p0[1] + g * p1[1], e = p3[1] - p0[1] + hh * p3[1]
  const out = new ImageData(w, h)
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const u = x / (w - 1), v = y / (h - 1), z = g * u + hh * v + 1
      const sx = Math.min(W - 1.001, Math.max(0, (a * u + b * v + p0[0]) / z))
      const sy = Math.min(H - 1.001, Math.max(0, (d * u + e * v + p0[1]) / z))
      const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, o = (y0 * W + x0) * 4
      for (let c = 0; c < 3; c++) {
        out.data[i + c] = (from[o + c] * (1 - fx) + from[o + 4 + c] * fx) * (1 - fy) + (from[o + W * 4 + c] * (1 - fx) + from[o + W * 4 + 4 + c] * fx) * fy
      }
      out.data[i + 3] = 255
    }
  }
  return out
}
