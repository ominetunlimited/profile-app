/** Community polls: one vote per member, changeable, with secret ballots. */
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/app/supabaseClient'

interface Poll { id: string; question: string; options: string[]; totals: number[]; mine: number | null }
const field = 'w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text-0'

export function CommunityPolls({ communityId, canPost }: { communityId: string; canPost: boolean }) {
  const [polls, setPolls] = useState<Poll[] | null>(null)
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('poll_feed', { cid: communityId })
    if (!error) setPolls(data as Poll[])
  }, [communityId])
  useEffect(() => { void load() }, [load])
  if (!polls || (!polls.length && !canPost)) return null

  const choices = options.split('\n').map((o) => o.trim()).filter(Boolean)
  const done = (e: { message: string } | null) => { setError(e?.message ?? ''); void load(); return !e }

  return (
    <section aria-label="Polls" className="mb-4 flex flex-col gap-3">
      {canPost && (
        <details className="rounded-2xl border border-border bg-surface p-3">
          <summary className="cursor-pointer text-sm font-bold text-text-0">Start a poll</summary>
          <div className="mt-2 flex flex-col gap-2">
            <input className={field} placeholder="Ask a question" aria-label="Question" maxLength={200} value={question} onChange={(e) => setQuestion(e.target.value)} />
            <textarea className={field} rows={3} placeholder="One option on each line (2 to 8)" aria-label="Options" value={options} onChange={(e) => setOptions(e.target.value)} />
            <button type="button" className="self-start rounded-full bg-accent-solid px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
              disabled={question.trim().length < 5 || choices.length < 2 || choices.length > 8}
              onClick={async () => {
                const { error } = await supabase.from('community_polls').insert({ community_id: communityId, question: question.trim(), options: choices })
                if (done(error)) { setQuestion(''); setOptions('') }
              }}>Post poll</button>
          </div>
        </details>
      )}
      {polls.map((p) => {
        const total = p.totals.reduce((a, b) => a + b, 0)
        return (
          <div key={p.id} className="rounded-2xl border border-border bg-surface p-3">
            <p className="text-sm font-bold text-text-0">{p.question}</p>
            {p.options.map((o, i) => {
              const share = total ? Math.round((p.totals[i] / total) * 100) : 0
              return (
                <button key={i} type="button" disabled={!canPost} aria-pressed={p.mine === i}
                  onClick={async () => done((await supabase.from('community_poll_votes').upsert({ poll_id: p.id, choice: i }, { onConflict: 'poll_id,voter_email' })).error)}
                  className={`relative mt-2 flex w-full justify-between overflow-hidden rounded-xl border px-3 py-2 text-sm text-text-0 ${p.mine === i ? 'border-accent font-bold' : 'border-border'}`}>
                  <span aria-hidden className="absolute inset-y-0 start-0 bg-accent opacity-15 transition-[width] duration-500" style={{ width: `${share}%` }} />
                  <span className="relative">{o}</span><span className="relative">{share}%</span>
                </button>
              )
            })}
            <p className="mt-2 text-[11px] text-text-2">{total} {total === 1 ? 'vote' : 'votes'}</p>
          </div>
        )
      })}
      {error && <p role="alert" className="text-xs text-text-0">{error}</p>}
    </section>
  )
}
