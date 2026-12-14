/** Scan pages with the phone camera, clean them up, read the text and attach as one PDF. */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { applyFilter, FILTERS, type Filter } from './scanFilters'
import { pagesToPdf } from './pdf'

interface Page { source: ImageBitmap; filter: Filter; turn: number }
const solid = 'min-h-[44px] rounded-full bg-accent-solid px-5 text-sm font-bold text-white disabled:opacity-40'
const quiet = 'min-h-[44px] rounded-full border border-border px-4 text-sm font-bold text-text-0 disabled:opacity-40'

function render(page: Page, canvas: HTMLCanvasElement) {
  const { source, turn, filter } = page
  const scale = Math.min(1, 1800 / Math.max(source.width, source.height))
  const w = Math.round(source.width * scale), h = Math.round(source.height * scale)
  canvas.width = turn % 2 ? h : w
  canvas.height = turn % 2 ? w : h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((turn * Math.PI) / 2)
  ctx.drawImage(source, -w / 2, -h / 2, w, h)
  ctx.putImageData(applyFilter(ctx.getImageData(0, 0, canvas.width, canvas.height), filter), 0, 0)
  return canvas
}

export function DocumentScanner({ onClose, onDone, onText }: { onClose: () => void; onDone: (file: File) => void; onText: (text: string) => void }) {
  const [pages, setPages] = useState<Page[]>([])
  const [at, setAt] = useState(0)
  const [busy, setBusy] = useState('')
  const [text, setText] = useState('')
  const preview = useRef<HTMLCanvasElement>(null)
  const page = pages[at]

  useEffect(() => { if (page && preview.current) render(page, preview.current) }, [page])

  const add = async (files: FileList | null) => {
    if (!files?.length) return
    try {
      const added = await Promise.all(Array.from(files).map(async (f) => ({ source: await createImageBitmap(f), filter: 'Auto' as Filter, turn: 0 })))
      setAt(pages.length); setPages([...pages, ...added]); setText('')
    } catch { setBusy('That image could not be opened.') }
  }
  const change = (patch: Partial<Page>) => { setPages(pages.map((p, i) => (i === at ? { ...p, ...patch } : p))); setText('') }

  const read = async () => {
    setBusy('Reading text…')
    try {
      const { createWorker } = await import('tesseract.js')
      const worker = await createWorker('eng')
      const { data } = await worker.recognize(render(page, document.createElement('canvas')))
      await worker.terminate()
      setText(data.text.trim()); setBusy(data.text.trim() ? '' : 'No readable text found.')
    } catch { setBusy('Text reading needs a connection the first time. Please try again.') }
  }
  const attach = async () => {
    setBusy('Preparing PDF…')
    const out = []
    for (const p of pages) {
      const c = render(p, document.createElement('canvas'))
      const jpeg = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('encode'))), 'image/jpeg', 0.85))
      out.push({ jpeg, width: c.width, height: c.height })
    }
    onDone(await pagesToPdf(out)); onClose()
  }
  const picker = (label: string, camera: boolean, style: string) => (
    <label className={`${style} flex cursor-pointer items-center justify-center`}>
      {label}
      <input type="file" accept="image/*" capture={camera ? 'environment' : undefined} multiple={!camera} className="sr-only" onChange={(e) => { void add(e.target.files); e.target.value = '' }} />
    </label>
  )

  return createPortal(
    <div role="dialog" aria-label="Document scanner" className="fixed inset-0 z-[90] flex flex-col bg-surface pb-[env(safe-area-inset-bottom,0px)] pt-[env(safe-area-inset-top,0px)]">
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <button type="button" className={quiet} onClick={onClose}>Cancel</button>
        <b className="text-sm text-text-0">{pages.length ? `Page ${at + 1} of ${pages.length}` : 'Scan a document'}</b>
        <button type="button" className={solid} disabled={!pages.length || busy.endsWith('…')} onClick={() => void attach()}>Attach</button>
      </div>
      {!page ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
          {picker('Open camera', true, solid)}
          {picker('Choose photos', false, quiet)}
          <p className="text-center text-xs text-text-2">Lay the page flat, in good light, and fill the frame.</p>
        </div>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 items-center justify-center bg-surface-sunken p-3"><canvas ref={preview} className="max-h-full max-w-full shadow-xl" /></div>
          {text && (
            <div className="border-t border-border p-3">
              <textarea aria-label="Text read from the page" rows={4} className="w-full rounded-xl border border-border bg-surface-sunken p-2 text-sm text-text-0" value={text} onChange={(e) => setText(e.target.value)} />
              <div className="mt-2 flex gap-2">
                <button type="button" className={quiet} onClick={() => void navigator.clipboard?.writeText(text)}>Copy</button>
                <button type="button" className={quiet} onClick={() => { onText(text); onClose() }}>Put in message</button>
              </div>
            </div>
          )}
          {busy && <p role="status" className="px-4 py-1 text-center text-xs text-text-1">{busy}</p>}
          <div className="flex gap-2 overflow-x-auto border-t border-border px-3 py-2">
            {FILTERS.map((f) => <button key={f} type="button" aria-pressed={page.filter === f} onClick={() => change({ filter: f })} className={`${page.filter === f ? solid : quiet} flex-none`}>{f}</button>)}
          </div>
          <div className="flex gap-2 overflow-x-auto px-3 pb-3">
            <button type="button" className={`${quiet} flex-none`} onClick={() => change({ turn: (page.turn + 1) % 4 })}>Rotate</button>
            <button type="button" className={`${quiet} flex-none`} disabled={busy.endsWith('…')} onClick={() => void read()}>Read text (OCR)</button>
            {picker('Add page', true, `${quiet} flex-none`)}
            {pages.length > 1 && <>
              <button type="button" className={`${quiet} flex-none`} onClick={() => setAt((at + 1) % pages.length)}>Next page</button>
              <button type="button" className={`${quiet} flex-none`} onClick={() => { setPages(pages.filter((_, i) => i !== at)); setAt(0); setText('') }}>Remove</button>
            </>}
          </div>
        </>
      )}
    </div>, document.body)
}
