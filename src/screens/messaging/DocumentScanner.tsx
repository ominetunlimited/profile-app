/** Scan with the phone camera: manual crop, paper size, filter, adjust, erase, read text, attach as PDF. */
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { applyFilter, FILTERS, type Filter } from './scanFilters'
import { FULL, warp, type Quad } from './geometry'
import { pagesToPdf } from './pdf'

type Stroke = [number, number][]
interface Page { source: ImageBitmap; url: string; quad: Quad; filter: Filter; turn: number; bright: number; contrast: number; strokes: Stroke[]; size: string }
type Mode = 'filter' | 'crop' | 'erase' | 'text' | 'size'

/** Short side divided by long side. 0 keeps the shape of the crop. */
const SIZES: Record<string, number> = { Original: 0, A3: 297 / 420, A4: 210 / 297, A5: 148 / 210, Letter: 8.5 / 11, Legal: 8.5 / 14, '4×6': 4 / 6, '5×7': 5 / 7, '1×1': 1, 'ID card': 54 / 85.6 }

/** Place the whole scan on the chosen sheet with white margins. Nothing is cut off. */
function onSheet(scan: HTMLCanvasElement, ratio: number) {
  if (!ratio) return scan
  const wide = scan.width > scan.height, long = Math.max(scan.width, scan.height)
  const c = document.createElement('canvas')
  c.width = Math.round(wide ? long : long * ratio)
  c.height = Math.round(wide ? long * ratio : long)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
  const k = Math.min(c.width / scan.width, c.height / scan.height)
  ctx.drawImage(scan, (c.width - scan.width * k) / 2, (c.height - scan.height * k) / 2, scan.width * k, scan.height * k)
  return c
}

/** A tool row that swipes, with arrow buttons for phones where the swipe does not register. */
function ScrollRow({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const move = (by: number) => row.current?.scrollBy({ left: by, behavior: 'smooth' })
  const arrow = 'flex h-11 w-8 flex-none items-center justify-center text-2xl font-bold text-text-1'
  return (
    <div className="flex w-full items-center border-t border-border">
      <button type="button" aria-label="Scroll left" className={arrow} onClick={() => move(-220)}>‹</button>
      <div ref={row} data-row className="flex min-h-[60px] min-w-0 flex-1 touch-pan-x items-center gap-2 overflow-x-auto overscroll-x-contain py-2">{children}</div>
      <button type="button" aria-label="Scroll right" className={arrow} onClick={() => move(220)}>›</button>
    </div>
  )
}

const solid = 'min-h-[44px] rounded-full bg-accent-solid px-5 text-sm font-bold text-white disabled:opacity-40'
const quiet = 'min-h-[44px] flex-none rounded-full border border-border px-4 text-sm font-bold text-text-0 disabled:opacity-40'
const busyNow = (s: string) => s.endsWith('…')

function render(page: Page, longest: number) {
  const flat = warp(page.source, page.quad, longest)
  const plain = document.createElement('canvas')
  plain.width = flat.width; plain.height = flat.height
  plain.getContext('2d')!.putImageData(applyFilter(flat, page.filter, page.bright, page.contrast), 0, 0)
  let out = document.createElement('canvas')
  const side = page.turn % 2
  out.width = side ? plain.height : plain.width
  out.height = side ? plain.width : plain.height
  const ctx = out.getContext('2d')!
  ctx.translate(out.width / 2, out.height / 2)
  ctx.rotate((page.turn * Math.PI) / 2)
  ctx.drawImage(plain, -plain.width / 2, -plain.height / 2)
  out = onSheet(out, SIZES[page.size])
  const pen = out.getContext('2d')!
  pen.strokeStyle = '#fff'; pen.lineCap = pen.lineJoin = 'round'; pen.lineWidth = out.width * 0.035
  for (const s of page.strokes) {
    pen.beginPath()
    s.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * out.width, y * out.height))
    pen.lineTo(s[s.length - 1][0] * out.width + 0.1, s[s.length - 1][1] * out.height)
    pen.stroke()
  }
  return out
}

const point = (e: PointerEvent<Element>): [number, number] => {
  const r = e.currentTarget.getBoundingClientRect()
  return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]
}

function Slider({ label, icon, value, onChange }: { label: string; icon: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex w-11 flex-none flex-col items-center justify-center gap-2">
      <span aria-hidden className="text-lg">{icon}</span>
      <input type="range" min={-60} max={60} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))}
        className="h-[min(38vh,260px)] w-8 accent-[var(--accent)]" style={{ writingMode: 'vertical-lr', direction: 'rtl' }} />
      <span className="text-[10px] font-bold text-text-2">{value}</span>
    </div>
  )
}

export function DocumentScanner({ onClose, onDone, onText }: { onClose: () => void; onDone: (file: File) => void; onText: (text: string) => void }) {
  const [pages, setPages] = useState<Page[]>([])
  const [at, setAt] = useState(0)
  const [mode, setMode] = useState<Mode>('filter')
  const [busy, setBusy] = useState('')
  const [text, setText] = useState('')
  const [shown, setShown] = useState('')
  const stroke = useRef<Stroke | null>(null)
  const [skew, setSkew] = useState(false)
  const drag = useRef<{ ids: number[]; from: [number, number]; quad: Quad } | null>(null)
  const page = pages[at]

  // Debounced so the sliders stay responsive on modest phones.
  useEffect(() => {
    if (!page) return
    const t = window.setTimeout(() => setShown(render(page, 1000).toDataURL('image/jpeg', 0.9)), 60)
    return () => window.clearTimeout(t)
  }, [page])

  const change = (patch: Partial<Page>) => { setPages((all) => all.map((p, i) => (i === at ? { ...p, ...patch } : p))); setText('') }

  const add = async (files: FileList | null, replace = false) => {
    if (!files?.length) return
    setBusy('Opening…')
    try {
      const added: Page[] = []
      for (const f of Array.from(files)) {
        const source = await createImageBitmap(f)
        added.push({ source, url: URL.createObjectURL(f), quad: FULL, size: 'Original', filter: 'Original', turn: 0, bright: 0, contrast: 0, strokes: [] })
      }
      if (replace) setPages(pages.map((p, i) => (i === at ? added[0] : p)))
      else { setAt(pages.length); setPages([...pages, ...added]) }
      setMode('filter'); setText(''); setBusy('')
    } catch { setBusy('That image could not be opened.') }
  }
  const rotate = async () => {
    const c = document.createElement('canvas')
    c.width = page.source.height; c.height = page.source.width
    const ctx = c.getContext('2d')!
    ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(page.source, 0, 0)
    const turned = page.quad.map(([x, y]) => [1 - y, x] as [number, number])
    change({ source: await createImageBitmap(c), url: c.toDataURL('image/jpeg', 0.92), quad: [turned[3], turned[0], turned[1], turned[2]], strokes: [] })
  }
  const read = async () => {
    setMode('text'); setBusy('Reading text…')
    try {
      const { createWorker } = await import('tesseract.js')
      const worker = await createWorker('eng')
      const { data } = await worker.recognize(render(page, 2000))
      await worker.terminate()
      setText(data.text.trim()); setBusy(data.text.trim() ? '' : 'No readable text found.')
    } catch { setBusy('Text reading needs a connection the first time. Please try again.') }
  }
  const attach = async () => {
    setBusy('Preparing PDF…')
    const out = []
    for (const p of pages) {
      const c = render(p, 2000)
      const jpeg = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('encode'))), 'image/jpeg', 0.88))
      out.push({ jpeg, width: c.width, height: c.height })
    }
    onDone(await pagesToPdf(out)); onClose()
  }
  const picker = (label: ReactNode, camera: boolean, style: string, replace = false) => (
    <label className={`${style} flex cursor-pointer items-center justify-center`}>
      {label}
      <input type="file" accept="image/*" capture={camera ? 'environment' : undefined} multiple={!camera} className="sr-only" onChange={(e) => { void add(e.target.files, replace); e.target.value = '' }} />
    </label>
  )
  const tool = (label: string, icon: string, run: () => void, on = false) => (
    <button type="button" onClick={run} aria-pressed={on} className={`flex min-w-[60px] flex-1 flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-bold ${on ? 'bg-accent-soft text-accent' : 'text-text-0'}`}>
      <span aria-hidden className="text-xl leading-none">{icon}</span>{label}
    </button>
  )

  return createPortal(
    <div role="dialog" aria-label="Document scanner" className="fixed inset-0 z-[90] flex flex-col bg-surface pb-[env(safe-area-inset-bottom,0px)] pt-[env(safe-area-inset-top,0px)]">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <button type="button" className={quiet} onClick={onClose}>Cancel</button>
        <b className="text-sm text-text-0">{pages.length ? `Page ${at + 1} of ${pages.length}` : 'Scan a document'}</b>
        <button type="button" className={solid} disabled={!pages.length || busyNow(busy)} onClick={() => void attach()}>Attach</button>
      </div>
      {busy && <p role="status" className="py-1 text-center text-xs text-text-1">{busy}</p>}
      {!page ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
          {picker('Open camera', true, solid)}
          {picker('Choose photos', false, quiet)}
          <p className="text-center text-xs text-text-2">Nothing is cropped unless you crop it.</p>
        </div>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 bg-surface-sunken">
            {mode !== 'crop' && <Slider label="Contrast" icon="◐" value={page.contrast} onChange={(contrast) => change({ contrast })} />}
            <div className={`flex min-w-0 flex-1 items-center justify-center [container-type:size] ${mode === 'crop' ? 'p-6' : 'p-2'}`}>
              {mode === 'crop' ? (
                <div className="relative touch-none select-none"
                  onPointerMove={(e) => {
                    const g = drag.current
                    if (!g) return
                    const p = point(e)
                    let dx = p[0] - g.from[0], dy = p[1] - g.from[1]
                    // Stop at the photo's edge so the box keeps its shape when moved.
                    for (const i of g.ids) { dx = Math.min(1 - g.quad[i][0], Math.max(-g.quad[i][0], dx)); dy = Math.min(1 - g.quad[i][1], Math.max(-g.quad[i][1], dy)) }
                    if (skew || g.ids.length === 4) {
                      change({ quad: g.quad.map(([x, y], i) => (g.ids.includes(i) ? [x + dx, y + dy] : [x, y])), strokes: [] })
                      return
                    }
                    // A rectangle: a corner moves its two sides, an edge handle moves one.
                    const raw = [p[0] - g.from[0], p[1] - g.from[1]]
                    const xs = g.quad.map((q) => q[0]), ys = g.quad.map((q) => q[1])
                    let l = Math.min(...xs), t = Math.min(...ys), r = Math.max(...xs), b = Math.max(...ys)
                    const key = g.ids.join('')
                    if (['0', '3', '30'].includes(key)) l = Math.min(r - 0.08, Math.max(0, l + raw[0]))
                    if (['1', '2', '12'].includes(key)) r = Math.max(l + 0.08, Math.min(1, r + raw[0]))
                    if (['0', '1', '01'].includes(key)) t = Math.min(b - 0.08, Math.max(0, t + raw[1]))
                    if (['2', '3', '23'].includes(key)) b = Math.max(t + 0.08, Math.min(1, b + raw[1]))
                    change({ quad: [[l, t], [r, t], [r, b], [l, b]], strokes: [] })
                  }}
                  onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
                  <img src={page.url} alt="Original photo" draggable={false} className="max-h-[calc(100cqh-48px)] max-w-[calc(100cqw-48px)]" />
                  <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1 1" preserveAspectRatio="none">
                    <polygon points={page.quad.join(' ')} fill="rgba(5,225,247,.12)" stroke="#05E1F7" strokeWidth="2" vectorEffect="non-scaling-stroke"
                      onPointerDown={(e) => { const svg = e.currentTarget.ownerSVGElement!; const r = svg.getBoundingClientRect(); drag.current = { ids: [0, 1, 2, 3], from: [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height], quad: page.quad }; svg.parentElement!.setPointerCapture(e.pointerId) }} />
                  </svg>
                  {[[0], [1], [2], [3], [0, 1], [1, 2], [2, 3], [3, 0]].map((ids) => {
                    const x = ids.reduce((a, i) => a + page.quad[i][0], 0) / ids.length, y = ids.reduce((a, i) => a + page.quad[i][1], 0) / ids.length
                    return (
                      <button key={ids.join('')} type="button" aria-label={ids.length === 1 ? `Corner ${ids[0] + 1}` : 'Edge'}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-accent-solid shadow-lg ${ids.length === 1 ? 'h-9 w-9' : 'h-5 w-5'}`} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
                        onPointerDown={(e) => { const r = e.currentTarget.parentElement!.getBoundingClientRect(); drag.current = { ids, from: [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height], quad: page.quad }; e.currentTarget.parentElement!.setPointerCapture(e.pointerId) }} />
                    )
                  })}
                </div>
              ) : (
                shown && <img src={shown} alt="Scanned page" draggable={false} className={`max-h-[100cqh] max-w-[100cqw] shadow-2xl ${mode === 'erase' ? 'touch-none cursor-crosshair' : ''}`}
                  onPointerDown={(e) => { if (mode === 'erase') { e.currentTarget.setPointerCapture(e.pointerId); stroke.current = [point(e)] } }}
                  onPointerMove={(e) => stroke.current?.push(point(e))}
                  onPointerUp={() => { if (stroke.current) change({ strokes: [...page.strokes, stroke.current] }); stroke.current = null }} />
              )}
            </div>
            {mode !== 'crop' && <Slider label="Brightness" icon="🔆" value={page.bright} onChange={(bright) => change({ bright })} />}
          </div>

          <ScrollRow>
            {mode === 'filter' && FILTERS.map((f) => <button key={f} type="button" aria-pressed={page.filter === f} onClick={() => change({ filter: f })} className={page.filter === f ? `${solid} flex-none` : quiet}>{f}</button>)}
            {mode === 'crop' && <>
              <button type="button" aria-pressed={skew} className={skew ? `${solid} flex-none` : quiet} onClick={() => { setSkew(!skew); if (skew) change({ quad: FULL, strokes: [] }) }}>Straighten</button>
              <button type="button" className={quiet} onClick={() => change({ quad: FULL, strokes: [] })}>Reset</button>
              <button type="button" className={`${solid} flex-none`} onClick={() => setMode('filter')}>Done</button>
            </>}
            {mode === 'size' && Object.keys(SIZES).map((n) => <button key={n} type="button" aria-pressed={page.size === n} onClick={() => change({ size: n, strokes: [] })} className={page.size === n ? `${solid} flex-none` : quiet}>{n}</button>)}
            {mode === 'erase' && <>
              <span className="flex-1 text-xs text-text-1">Rub over marks to remove them.</span>
              <button type="button" className={quiet} disabled={!page.strokes.length} onClick={() => change({ strokes: page.strokes.slice(0, -1) })}>Undo</button>
              <button type="button" className={`${solid} flex-none`} onClick={() => setMode('filter')}>Done</button>
            </>}
            {mode === 'text' && (text ? <>
              <textarea aria-label="Text read from the page" rows={3} className="min-w-0 flex-1 rounded-xl border border-border bg-surface-sunken p-2 text-sm text-text-0" value={text} onChange={(e) => setText(e.target.value)} />
              <button type="button" className={quiet} onClick={() => void navigator.clipboard?.writeText(text)}>Copy</button>
              <button type="button" className={`${solid} flex-none`} onClick={() => { onText(text); onClose() }}>Send</button>
            </> : <span className="text-xs text-text-2">Text will appear here.</span>)}
            {mode === 'filter' && <>
              {picker('+ Page', true, quiet)}
              {pages.length > 1 && <button type="button" className={quiet} onClick={() => setAt((at + 1) % pages.length)}>Next page</button>}
              {pages.length > 1 && <button type="button" className={quiet} onClick={() => { setPages(pages.filter((_, i) => i !== at)); setAt(0) }}>Delete</button>}
            </>}
          </ScrollRow>

          <div className="grid grid-cols-4 gap-1 border-t border-border px-2 py-1">
            {tool('Filter', '✨', () => setMode('filter'), mode === 'filter')}
            {tool('Crop', '⛶', () => setMode('crop'), mode === 'crop')}
            {tool('Size', '📐', () => setMode('size'), mode === 'size')}
            {tool('Rotate', '⟳', () => void rotate())}
            {tool('Eraser', '🧽', () => setMode('erase'), mode === 'erase')}
            {tool('OCR', '🔤', () => void read(), mode === 'text')}
            {picker(<><span aria-hidden className="text-xl leading-none">↺</span>Retake</>, true, 'min-w-[60px] flex-1 flex-col gap-1 rounded-2xl py-2 text-[11px] font-bold text-text-0', true)}
          </div>
        </>
      )}
    </div>, document.body)
}
