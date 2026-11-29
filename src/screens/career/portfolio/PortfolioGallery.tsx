import { useEffect, useState, type ReactElement } from 'react'
import { getSignedMediaUrl, listMediaFor, useMediaAssetsCacheVersion } from '@/app/mediaAssetStore'
import type { PortfolioItem } from '@/app/portfolioData'

/** §15.4: three view modes, persisted per viewer (not per profile owner). */
export type PortfolioViewMode = 'thumbnail' | 'grid' | 'card_flip'
const KEY = 'profile:portfolio-view-mode'

function loadMode(): PortfolioViewMode {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'thumbnail' || v === 'grid' || v === 'card_flip') return v
  } catch { /* storage unavailable */ }
  return 'grid'
}

const MODES: { id: PortfolioViewMode; label: string; glyph: ReactElement }[] = [
  { id: 'thumbnail', label: 'Thumbnails', glyph: <g>{[3, 10, 17].flatMap((x) => [3, 10, 17].map((y) => <rect key={`${x}${y}`} x={x} y={y} width="4" height="4" rx="1" />))}</g> },
  { id: 'grid', label: 'Grid', glyph: <g><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="8" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /><rect x="13" y="13" width="8" height="8" rx="1.5" /></g> },
  { id: 'card_flip', label: 'Flip cards', glyph: <g><rect x="4" y="5" width="12" height="14" rx="2" /><path d="M19 8v8M19 8l-2 2M19 8l2 2" strokeLinecap="round" strokeLinejoin="round" fill="none" /></g> },
]

export function PortfolioGallery({ items }: { items: PortfolioItem[] }) {
  const [mode, setMode] = useState<PortfolioViewMode>(loadMode)
  const pick = (m: PortfolioViewMode) => {
    setMode(m)
    try { localStorage.setItem(KEY, m) } catch { /* storage unavailable */ }
  }

  if (items.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border-strong bg-surface p-10 text-center">
        <p className="text-sm font-semibold text-text-0">Your portfolio is empty</p>
        <p className="mx-auto mt-1 max-w-sm text-xs text-text-1">Every activity you record with “Add to Portfolio” appears here automatically, with its media.</p>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-xs text-text-1">{items.length} {items.length === 1 ? 'piece' : 'pieces'} of recorded work</p>
        <div role="radiogroup" aria-label="Portfolio view" className="inline-flex rounded-xl border border-border bg-surface p-1">
          {MODES.map((m) => (
            <button key={m.id} role="radio" aria-checked={mode === m.id} aria-label={m.label} title={m.label} onClick={() => pick(m.id)} className={`flex h-8 w-9 items-center justify-center rounded-lg transition-colors ${mode === m.id ? 'bg-accent-solid text-white' : 'text-text-1 hover:text-text-0'}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">{m.glyph}</svg>
            </button>
          ))}
        </div>
      </div>
      <div className={mode === 'thumbnail' ? 'grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5' : 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'}>
        {items.map((it, i) => (mode === 'thumbnail' ? <ThumbCard key={it.id ?? i} item={it} /> : mode === 'grid' ? <GridCard key={it.id ?? i} item={it} /> : <FlipCard key={it.id ?? i} item={it} />))}
      </div>
    </div>
  )
}

/** First image/video from the activity's real uploads; null when there is none. */
function useCover(item: PortfolioItem) {
  useMediaAssetsCacheVersion()
  const asset = item.id ? listMediaFor('activity', item.id).find((a) => a.fileCategory === 'image') : undefined
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    if (!asset) return setUrl(null)
    getSignedMediaUrl(asset, 3600, 'thumb').then((u) => live && setUrl(u))
    return () => { live = false }
  }, [asset?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return { has: !!asset, url }
}

/** No media yet: a typographic cover, never a broken-image placeholder. */
function TextCover({ item, className, showTitle, bare = false }: { item: PortfolioItem; className?: string; showTitle: boolean; bare?: boolean }) {
  return (
    <div className={`flex items-end bg-gradient-to-br from-[#1565D8] to-[#0A2E8A] p-4 text-white ${className ?? ''}`}>
      {bare ? null : showTitle ? (
        <span className="line-clamp-3 text-sm font-bold leading-snug">{item.title}</span>
      ) : (
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">{item.type.replace(/_/g, ' ')}</span>
      )}
    </div>
  )
}

function Cover({ item, className, showTitle = true, bare = false }: { item: PortfolioItem; className: string; showTitle?: boolean; bare?: boolean }) {
  const { has, url } = useCover(item)
  if (!has) return <TextCover item={item} className={className} showTitle={showTitle} bare={bare} />
  return url ? <img src={url} alt="" loading="lazy" decoding="async" className={`${className} object-cover`} /> : <div className={`${className} animate-pulse bg-surface-sunken`} />
}

function Badge({ type }: { type: string }) {
  return <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent">{type.replace(/_/g, ' ')}</span>
}

function ThumbCard({ item }: { item: PortfolioItem }) {
  return (
    <div className="group relative aspect-square overflow-hidden rounded-xl bg-surface-sunken" title={item.title}>
      <Cover item={item} className="h-full w-full" />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 pt-6 opacity-0 transition-opacity group-hover:opacity-100 max-sm:opacity-100">
        <span className="line-clamp-1 text-[11px] font-semibold text-white">{item.title}</span>
      </div>
    </div>
  )
}

function GridCard({ item }: { item: PortfolioItem }) {
  const [more, setMore] = useState(false)
  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition-shadow hover:shadow-md">
      <Cover item={item} className="aspect-[16/10] w-full" showTitle={false} />
      <div className="p-4">
        <Badge type={item.type} />
        <h3 className="mt-2 text-[15px] font-bold leading-snug text-text-0">{item.title}</h3>
        {item.body && (
          <>
            <p className={`mt-1.5 text-[13px] leading-relaxed text-text-1 ${more ? '' : 'line-clamp-6'}`}>{item.body}</p>
            {item.body.length > 260 && <button onClick={() => setMore((v) => !v)} className="mt-1 text-xs font-semibold text-accent">{more ? 'Show less' : 'Show more'}</button>}
          </>
        )}
      </div>
    </article>
  )
}

function FlipCard({ item }: { item: PortfolioItem }) {
  const [flipped, setFlipped] = useState(false)
  return (
    <button type="button" onClick={() => setFlipped((v) => !v)} aria-pressed={flipped} aria-label={`${item.title}. ${flipped ? 'Showing details' : 'Tap to flip'}`} className="group aspect-[4/3] w-full text-left [perspective:1000px]">
      <span className="relative block h-full w-full transition-transform duration-500 motion-reduce:transition-none [transform-style:preserve-3d]" style={{ transform: flipped ? 'rotateY(180deg)' : undefined }}>
        <span className="absolute inset-0 overflow-hidden rounded-2xl border border-border bg-surface shadow-sm [backface-visibility:hidden]">
          <Cover item={item} className="h-full w-full" bare />
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-10">
            <span className="line-clamp-2 text-sm font-bold text-white">{item.title}</span>
          </span>
        </span>
        <span className="absolute inset-0 flex flex-col overflow-y-auto rounded-2xl border border-border bg-surface p-4 shadow-sm [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <Badge type={item.type} />
          <span className="mt-2 text-[15px] font-bold leading-snug text-text-0">{item.title}</span>
          <span className="mt-1.5 text-[13px] leading-relaxed text-text-1">{item.body || 'No description added.'}</span>
        </span>
      </span>
    </button>
  )
}
