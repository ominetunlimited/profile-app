/** Group interviews: one host, two or more candidates, one shared room. */
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/app/supabaseClient'

interface Room { id: string; title: string; starts_at: string; host_name: string; people: number }
interface Line { id: number; sender: string; mine: boolean; body: string; sent_at: string }
interface Contact { email: string; name: string }

const field = 'w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text-0'
const primary = 'rounded-full bg-accent-solid px-4 py-2 text-sm font-bold text-white disabled:opacity-40'
const when = (s: string) => new Date(s).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

export function InterviewRooms() {
  const [rooms, setRooms] = useState<Room[] | null>(null)
  const [contacts, setContacts] = useState<Contact[]>([])
  const [open, setOpen] = useState<Room | 'new' | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [draft, setDraft] = useState('')
  const [title, setTitle] = useState('')
  const [starts, setStarts] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [error, setError] = useState('')

  // Stays hidden until the database migration has been applied.
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('my_interview_rooms')
    if (!error) setRooms(data as Room[])
  }, [])
  useEffect(() => { void load() }, [load])

  const room = open && open !== 'new' ? open : null
  const read = useCallback(async () => {
    if (!room) return
    const { data } = await supabase.rpc('interview_feed', { rid: room.id })
    if (data) setLines(data as Line[])
  }, [room])
  useEffect(() => {
    setLines([]); void read()
    const timer = window.setInterval(() => void read(), 5000)
    return () => window.clearInterval(timer)
  }, [read])

  if (!rooms) return null

  const schedule = async () => {
    const { error } = await supabase.rpc('create_interview_room', { p_title: title, p_starts: new Date(starts).toISOString(), p_candidates: picked })
    if (error) return setError(error.message)
    setOpen(null); setTitle(''); setPicked([]); setError(''); void load()
  }
  const send = async () => {
    const body = draft.trim()
    if (!room || !body) return
    const { error } = await supabase.rpc('send_interview_message', { rid: room.id, p_body: body })
    if (error) return setError(error.message)
    setDraft(''); setError(''); void read()
  }

  return (
    <section aria-label="Group interviews" className="mb-3 rounded-2xl border border-border bg-surface p-3">
      <div className="flex items-center gap-2 overflow-x-auto">
        <button type="button" className={`${primary} flex-none`} onClick={async () => { setOpen('new'); const { data } = await supabase.rpc('interview_contacts'); setContacts((data as Contact[]) ?? []) }}>New group interview</button>
        {rooms.map((r) => (
          <button key={r.id} type="button" onClick={() => setOpen(open !== 'new' && open?.id === r.id ? null : r)} className="flex-none rounded-2xl border border-border px-3 py-1.5 text-start text-text-0">
            <span className="block text-sm font-bold">{r.title}</span>
            <span className="block text-[11px] text-text-2">{when(r.starts_at)} · {r.people} people</span>
          </button>
        ))}
      </div>

      {open === 'new' && (
        <div className="mt-3 flex flex-col gap-2">
          <input className={field} placeholder="Interview title" aria-label="Interview title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className={field} type="datetime-local" aria-label="Date and time" value={starts} onChange={(e) => setStarts(e.target.value)} />
          <p className="text-xs text-text-2">Choose two or more candidates from people you already message. Everyone in the room sees each other’s names and messages.</p>
          <div className="max-h-40 overflow-y-auto">
            {contacts.map((c) => (
              <label key={c.email} className="flex items-center gap-2 py-1 text-sm text-text-0">
                <input type="checkbox" checked={picked.includes(c.email)} onChange={() => setPicked((p) => (p.includes(c.email) ? p.filter((x) => x !== c.email) : [...p, c.email]))} />
                {c.name}
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" className={primary} disabled={title.trim().length < 3 || !starts || picked.length < 2} onClick={() => void schedule()}>Schedule</button>
            <button type="button" className="px-3 text-sm text-text-1" onClick={() => setOpen(null)}>Cancel</button>
          </div>
        </div>
      )}

      {room && (
        <div className="mt-3">
          <p className="text-xs text-text-2">Hosted by {room.host_name}</p>
          <div className="chat-canvas mt-1 flex max-h-72 flex-col gap-2 overflow-y-auto rounded-xl p-3">
            {lines.map((l) => (
              <div key={l.id} className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${l.mine ? 'self-end bg-accent-solid text-white' : 'self-start bg-surface text-text-0'}`}>
                {!l.mine && <span className="block text-[11px] font-bold opacity-70">{l.sender}</span>}
                <span className="whitespace-pre-wrap break-words">{l.body}</span>
                <span className="block text-end text-[10px] opacity-60">{when(l.sent_at)}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input className={field} placeholder="Message the room" aria-label="Message the room" maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void send()} />
            <button type="button" className={primary} disabled={!draft.trim()} onClick={() => void send()}>Send</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-text-0">{error}</p>}
    </section>
  )
}
