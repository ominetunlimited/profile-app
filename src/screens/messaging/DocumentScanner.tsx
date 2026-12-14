/** Scan with the phone camera: auto-straighten, crop, filter, adjust, erase, read text, attach as PDF. */
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { applyFilter, FILTERS, type Filter } from './scanFilters'
import { detectPage, FULL, warp, type Quad } from './geometry'
import { pagesToPdf } from './pdf'

type Stroke = [number, number][]
interface Page { source: ImageBitmap; url: string; quad: Quad; filter: Filter; turn: number; bright: number; contrast: number; strokes: Stroke[] }
type Mode = 'filter' | 'crop' | 'erase' | 'text'

const solid = 'min-h-[44px] rounded-full bg-accent-solid px-5 text-sm font-bold text-white disabled:opacity-40'
const quiet = 'min-h-[44px] flex-none rounded-full border border-border px-4 text-sm font-bold text-text-0 disabled:opacity-40'
const busyNow = (s: string) => s.endsWith('…')

function render(page: Page, longest: number) {
  const flat = warp(page.source, page.quad, longest)
  const plain = document.createElement('canvas')
  plain.width = flat.width; plain.height = flat.height
  plain.getContext('2d')!.putImageData(applyFilter(flat, page.filter, page.bright, page.contrast), 0, 0)
  const out = document.createElement('canvas'), side = page.turn % 2
  out.width = side ? plain.height : plain.width
  out.height = side ? plain.width : plain.height
  const ctx = out.getContext('2d')!
  ctx.translate(out.width / 2, out.height / 2)
  ctx.rotate((page.turn * Math.PI) / 2)
  ctx.drawImage(plain, -plain.width / 2, -plain.height / 2)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.strokeStyle = '#fff'; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = out.width * 0.035
  for (const s of page.strokes) {
    ctx.beginPath()
    s.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * out.width, y * out.height))
    ctx.lineTo(s[s.length - 1][0] * out.width + 0.1, s[s.length - 1][1] * out.height)
    ctx.stroke()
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
  const corner = useRef(-1)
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
    setBusy('Finding the page…')
    try {
      const added: Page[] = []
      for (const f of Array.from(files)) {
        const source = await createImageBitmap(f)
        added.push({ source, url: URL.createObjectURL(f), quad: detectPage(source), filter: 'Perfect', turn: 0, bright: 0, contrast: 0, strokes: [] })
      }
      if (replace) setPages(pages.map((p, i) => (i === at ? added[0] : p)))
      else { setAt(pages.length); setPages([...pages, ...added]) }
      setMode('filter'); setText(''); setBusy('')
    } catch { setBusy('That image could not be opened.') }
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
          <p className="text-center text-xs text-text-2">A darker surface behind the page helps it straighten itself.</p>
        </div>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 bg-surface-sunken">
            {mode !== 'crop' && <Slider label="Contrast" icon="◐" value={page.contrast} onChange={(contrast) => change({ contrast })} />}
            <div className={`flex min-w-0 flex-1 items-center justify-center [container-type:size] ${mode === 'crop' ? 'p-6' : 'p-2'}`}>
              {mode === 'crop' ? (
                <div className="relative touch-none select-none"
                  onPointerMove={(e) => { if (corner.current >= 0) { const p = point(e); change({ quad: page.quad.map((q, i) => (i === corner.current ? p : q)) }) } }}
                  onPointerUp={() => { corner.current = -1 }}>
                  <img src={page.url} alt="Original photo" draggable={false} className="max-h-[calc(100cqh-48px)] max-w-[calc(100cqw-48px)]" />
                  <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1 1" preserveAspectRatio="none"><polygon points={page.quad.join(' ')} fill="rgba(5,225,247,.15)" stroke="#05E1F7" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
                  {page.quad.map(([x, y], i) => (
                    <button key={i} type="button" aria-label={`Corner ${i + 1}`} className="absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-accent-solid shadow-lg" style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
                      onPointerDown={(e) => { corner.current = i; e.currentTarget.parentElement!.setPointerCapture(e.pointerId) }} />
                  ))}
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

          <div className="flex min-h-[60px] items-center gap-2 overflow-x-auto border-t border-border px-3 py-2">
            {mode === 'filter' && FILTERS.map((f) => <button key={f} type="button" aria-pressed={page.filter === f} onClick={() => change({ filter: f })} className={page.filter === f ? `${solid} flex-none` : quiet}>{f}</button>)}
            {mode === 'crop' && <>
              <button type="button" className={quiet} onClick={() => change({ quad: detectPage(page.source), strokes: [] })}>Auto align</button>
              <button type="button" className={quiet} onClick={() => change({ quad: FULL, strokes: [] })}>Whole photo</button>
              <button type="button" className={`${solid} flex-none`} onClick={() => setMode('filter')}>Done</button>
            </>}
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
          </div>

          <div className="flex gap-1 border-t border-border px-2 py-1">
            {tool('Filter', '✨', () => setMode('filter'), mode === 'filter')}
            {tool('Crop', '⛶', () => setMode('crop'), mode === 'crop')}
            {tool('Rotate', '⟳', () => change({ turn: (page.turn + 1) % 4, strokes: [] }))}
            {tool('Eraser', '🧽', () => setMode('erase'), mode === 'erase')}
            {tool('OCR', '🔤', () => void read(), mode === 'text')}
            {picker(<><span aria-hidden className="text-xl leading-none">↺</span>Retake</>, true, 'min-w-[60px] flex-1 flex-col gap-1 rounded-2xl py-2 text-[11px] font-bold text-text-0', true)}
          </div>
        </>
      )}
    </div>, document.body)
}
