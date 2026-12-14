/** Recruiter-style inbox: filtered list, conversation, relationship panel and a pipeline board. */
import { useState, type ReactNode } from 'react'
import { OminetIcon } from '@/shared/ui/ominet/OminetIcon.jsx'

export const STAGES = ['New', 'Contacted', 'Replied', 'Interview', 'Offer', 'Hired', 'Closed'] as const
const TONE = ['#2B58E8', '#0B8CD0', '#0D9488', '#7C3AED', '#D97706', '#16A34A', '#64748B']
export interface Meta { stage?: number; star?: boolean; note?: string; due?: string }
export interface Row { id: string; name: string; preview: string; at: string; unread: number; mine: boolean; seen: boolean; archived: boolean; avatar: ReactNode }

const TEMPLATES = [
  ['Introduction', 'Hello {name}, your work caught my attention. Would you be open to a short conversation about an opportunity?'],
  ['Interview invite', 'Hello {name}, we would like to invite you to an interview. Which day and time this week suit you?'],
  ['Gentle follow-up', 'Hello {name}, just following up on my last message. No rush, I would be glad to hear your thoughts.'],
  ['Close kindly', 'Hello {name}, thank you for your time. We will not be moving forward now, and we wish you well.'],
]
const FILTERS = ['All', 'Unread', 'Starred', 'Awaiting reply', 'Archived'] as const
const date = (s: string) => (s ? new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '')
const ico = (name: string, on = false, size = 18) => <OminetIcon name={name} size={size} className="oi-icon" variant={on ? 'branded' : 'outline'} title=" " aria-hidden />
const panel = 'rounded-3xl border border-border bg-surface shadow-[0_20px_50px_-35px_rgba(22,40,143,.45)]'
const field = 'w-full rounded-xl border border-border bg-surface-sunken px-3 py-2 text-[13px] text-text-0'

export function InboxView({ rows, meta, activeId, onOpen, onMeta, onDraft, thread, extra }: {
  rows: Row[]; meta: Record<string, Meta>; activeId: string | null; onOpen: (id: string | null) => void
  onMeta: (id: string, patch: Meta) => void; onDraft: (text: string) => void; thread: ReactNode; extra?: ReactNode
}) {
  const [view, setView] = useState<'Inbox' | 'Pipeline'>('Inbox')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All')
  const [stage, setStage] = useState(-1)
  const [q, setQ] = useState('')
  const [details, setDetails] = useState(false)
  const stageOf = (id: string) => meta[id]?.stage ?? 0
  const shown = rows.filter((r) =>
    (filter === 'Archived' ? r.archived : !r.archived) &&
    (filter !== 'Unread' || r.unread > 0) && (filter !== 'Starred' || meta[r.id]?.star) && (filter !== 'Awaiting reply' || r.mine) &&
    (stage < 0 || stageOf(r.id) === stage) && `${r.name} ${r.preview}`.toLowerCase().includes(q.toLowerCase()))
  const active = rows.find((r) => r.id === activeId)
  const m = active ? meta[active.id] ?? {} : {}
  const chip = (on: boolean) => `flex-none rounded-full border px-3 py-1.5 text-xs font-semibold transition ${on ? 'border-transparent bg-accent-solid text-white' : 'border-border text-text-1 hover:border-accent'}`
  const pill = (i: number) => <span className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white" style={{ background: TONE[i] }}>{STAGES[i]}</span>
  const stageSelect = (id: string) => (
    <select aria-label="Pipeline stage" className={field} value={stageOf(id)} onChange={(e) => onMeta(id, { stage: Number(e.target.value) })}>
      {STAGES.map((s, i) => <option key={s} value={i}>{s}</option>)}
    </select>
  )

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="flex rounded-full border border-border bg-surface p-1">
          {(['Inbox', 'Pipeline'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-full px-5 py-1.5 text-sm font-bold ${view === v ? 'bg-accent-solid text-white' : 'text-text-1'}`}>{v}</button>)}
        </div>
        <p className="text-xs text-text-2">{rows.filter((r) => r.unread).length} unread · {rows.filter((r) => r.mine && !r.archived).length} awaiting reply</p>
      </div>

      {view === 'Pipeline' ? (
        <div>
          {extra}
          <div className="flex snap-x gap-3 overflow-x-auto pb-3">
            {STAGES.map((name, i) => {
              const cards = rows.filter((r) => !r.archived && stageOf(r.id) === i)
              return (
                <section key={name} aria-label={name} className="w-[240px] flex-none snap-start rounded-3xl bg-surface-sunken p-3"
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => onMeta(e.dataTransfer.getData('text/plain'), { stage: i })}>
                  <h3 className="mb-3 flex items-center justify-between text-sm font-bold text-text-0"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: TONE[i] }} />{name}</span><span className="text-text-2">{cards.length}</span></h3>
                  <div className="flex min-h-[160px] flex-col gap-2">
                    {cards.map((r) => (
                      <article key={r.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', r.id)} className={`${panel} cursor-grab p-3`}>
                        <button type="button" className="flex w-full items-center gap-2 text-start" onClick={() => { setView('Inbox'); onOpen(r.id) }}>{r.avatar}<span className="truncate text-sm font-bold text-text-0">{r.name}</span></button>
                        <p className="my-2 line-clamp-2 text-xs text-text-1">{r.preview}</p>
                        {meta[r.id]?.due && <p className="mb-2 text-[11px] font-semibold text-text-0">Follow up {date(meta[r.id].due!)}</p>}
                        {stageSelect(r.id)}
                      </article>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="flex h-[calc(100dvh-13rem)] min-h-[520px] gap-3">
          <aside className={`${panel} ${activeId ? 'hidden md:flex' : 'flex'} w-full flex-col overflow-hidden md:w-[340px] md:flex-none`}>
            <div className="border-b border-border p-3">
              <input className={field} placeholder="Search names and messages" aria-label="Search messages" value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="mt-2 flex gap-1.5 overflow-x-auto">{FILTERS.map((f) => <button key={f} type="button" aria-pressed={filter === f} className={chip(filter === f)} onClick={() => setFilter(f)}>{f}</button>)}</div>
              <select aria-label="Filter by stage" className={`${field} mt-2`} value={stage} onChange={(e) => setStage(Number(e.target.value))}>
                <option value={-1}>All pipeline stages</option>
                {STAGES.map((s, i) => <option key={s} value={i}>{s}</option>)}
              </select>
            </div>
            <div className="flex-1 overflow-y-auto">
              {!shown.length && <p className="p-8 text-center text-sm text-text-2">Nothing here yet. Message someone from their profile to begin.</p>}
              {shown.map((r) => (
                <button key={r.id} type="button" onClick={() => onOpen(r.id)} className={`flex w-full gap-3 border-b border-border px-4 py-3 text-start transition hover:bg-surface-sunken ${r.id === activeId ? 'bg-accent-soft shadow-[inset_4px_0_0_var(--accent)]' : ''}`}>
                  {r.avatar}
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2"><span className={`truncate text-sm text-text-0 ${r.unread ? 'font-extrabold' : 'font-semibold'}`}>{r.name}</span><span className="flex-none text-[11px] text-text-2">{date(r.at)}</span></span>
                    <span className="mt-0.5 block truncate text-xs text-text-1">{r.preview}</span>
                    <span className="mt-1.5 flex items-center gap-1.5">{pill(stageOf(r.id))}{r.mine && <span className="text-[10px] text-text-2">{r.seen ? 'Seen' : 'Sent'}</span>}{meta[r.id]?.star && ico('favourite', true, 14)}{r.unread > 0 && <span className="ms-auto rounded-full bg-accent-solid px-2 text-[10px] font-bold text-white">{r.unread}</span>}</span>
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <section className={`${panel} ${activeId ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col overflow-hidden`}>
            {active && (
              <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                {pill(stageOf(active.id))}
                <button type="button" aria-label="Star conversation" aria-pressed={!!m.star} className="ms-auto p-2" onClick={() => onMeta(active.id, { star: !m.star })}>{ico('favourite', !!m.star)}</button>
                <button type="button" aria-expanded={details} className={`${chip(details)} xl:hidden`} onClick={() => setDetails((d) => !d)}>Details</button>
              </div>
            )}
            <div className="min-h-0 flex-1">{thread}</div>
          </section>

          {active && (
            <aside aria-label="Relationship details" className={`${panel} ${details ? 'fixed inset-x-3 bottom-20 top-24 z-40 block' : 'hidden'} overflow-y-auto p-4 xl:static xl:block xl:w-[280px] xl:flex-none`}>
              <button type="button" className={`${chip(false)} float-end xl:hidden`} onClick={() => setDetails(false)}>Close</button>
              <div className="flex flex-col items-center gap-2 text-center">{active.avatar}<h3 className="text-base font-extrabold text-text-0">{active.name}</h3></div>
              <p className="mb-1 mt-4 text-xs font-bold text-text-2">Pipeline stage</p>{stageSelect(active.id)}
              <p className="mb-1 mt-3 text-xs font-bold text-text-2">Follow up on</p>
              <input type="date" aria-label="Follow-up date" className={field} value={m.due ?? ''} onChange={(e) => onMeta(active.id, { due: e.target.value })} />
              <p className="mb-1 mt-3 text-xs font-bold text-text-2">Private note</p>
              <textarea key={active.id} rows={4} aria-label="Private note" className={field} placeholder="Only you can see this" value={m.note ?? ''} onChange={(e) => onMeta(active.id, { note: e.target.value })} />
              <p className="mb-1 mt-3 text-xs font-bold text-text-2">Quick replies</p>
              {TEMPLATES.map(([title, text]) => <button key={title} type="button" className="mb-1.5 w-full rounded-xl border border-border px-3 py-2 text-start text-xs font-semibold text-text-0 hover:border-accent" onClick={() => { onDraft(text.replace('{name}', active.name.split(' ')[0])); setDetails(false) }}>{title}</button>)}
              <p className="mt-3 text-[11px] text-text-2">Stages, stars, notes and dates are saved on this device only.</p>
            </aside>
          )}
        </div>
      )}
    </div>
  )
}
