import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { Button } from '@/shared/ui/Button'
import { IconBuilding, IconCheck } from '@/shared/ui/icons'
import { useAccount } from '@/app/AccountContext'
import { listActivities, ownerKey, useActivitiesCacheVersion } from '@/app/activityStore'
import { listVerificationRequests, useVerificationVersion } from '@/app/verificationRequestStore'
import {
  MAX_PITCH_LENGTH, MIN_PITCH_LENGTH, PITCHES_PER_30_DAYS, listMyPitches, pitchesLeft, searchDirectOrgs, sendDirectPitch,
  type DirectOrg, type MyPitch, type PitchStatus,
} from '@/app/directConnectStore'

/**
 * §39.13 Direct Connect. A verified professional introduces themselves to a verified organisation that has opted in
 * to being found. There is no shared posting to bid on and no list of contact details: it is one introduction at a
 * time, inside PROFILE, and the organisation decides whether to reply.
 */
const STATUS_LABEL: Record<PitchStatus, string> = { sent: 'Sent', viewed: 'Seen', responded: 'Replied', declined: 'Declined' }
const STATUS_STYLE: Record<PitchStatus, string> = {
  sent: 'bg-surface-sunken text-text-1', viewed: 'bg-accent-soft text-accent', responded: 'bg-success-soft text-success', declined: 'bg-danger-soft text-danger',
}

export function DirectConnectPage() {
  const { account } = useAccount()
  useActivitiesCacheVersion(); useVerificationVersion()
  const email = account ? ownerKey(account) : ''
  const [tab, setTab] = useState<'find' | 'mine'>('find')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [orgs, setOrgs] = useState<DirectOrg[] | null>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [mine, setMine] = useState<MyPitch[] | null>(null)
  const [pitching, setPitching] = useState<DirectOrg | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const seq = useRef(0)

  const identityVerified = listVerificationRequests(email).some((v) => v.moduleKey === 'identity' && v.status === 'verified')
  const left = mine ? pitchesLeft(mine) : null

  const search = useCallback(async (q: string, c: string) => {
    const mySeq = ++seq.current
    setSearchError(null)
    try {
      const r = await searchDirectOrgs(q, c)
      if (mySeq === seq.current) setOrgs(r) // ignore answers that arrive after a newer search
    } catch (e) {
      if (mySeq === seq.current) { setOrgs([]); setSearchError((e as Error).message) }
    }
  }, [])
  const refreshMine = useCallback(() => { listMyPitches().then(setMine).catch(() => setMine([])) }, [])

  useEffect(() => { void search('', '') }, [search])
  useEffect(() => { refreshMine() }, [refreshMine])

  if (!account || account.accountType !== 'individual') {
    return <AppShell><div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-text-1">Direct Connect is for individual professionals. Organisations choose to be found from their own workspace.</div></AppShell>
  }

  const categoryChips = [...new Set((orgs ?? []).flatMap((o) => o.categories))].sort()

  return (
    <AppShell>
      <div className="mx-auto max-w-[860px] px-4 py-6 sm:px-6 sm:py-8">
        <p className="text-[11px] font-bold uppercase tracking-wider text-accent">Opportunities</p>
        <h1 className="mt-1 font-heading text-2xl font-extrabold tracking-tight text-text-0">Direct Connect</h1>
        <p className="mt-1 max-w-xl text-sm text-text-1">
          Introduce yourself to organisations that have said they want to hear from professionals like you. No shared posting to bid on: one introduction, backed by your verified record.
        </p>

        {!identityVerified && (
          <div className="mt-4 rounded-xl border border-warning bg-warning-soft p-3.5 text-sm text-text-0" role="note">
            Verify your identity before you send a pitch, so organisations know who is writing. <Link to="/trust-passport" className="font-semibold text-accent">Open the Trust Center</Link>
          </div>
        )}
        {notice && <div role="status" className="mt-4 rounded-xl border border-success bg-success-soft p-3.5 text-sm text-text-0">{notice}</div>}

        <div role="tablist" aria-label="Direct Connect" className="mt-5 flex gap-1 border-b border-border">
          {([['find', 'Find organisations'], ['mine', `My pitches${mine ? ` (${mine.length})` : ''}`]] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`border-b-2 px-3.5 py-2.5 text-sm font-semibold ${tab === k ? 'border-accent text-accent' : 'border-transparent text-text-1'}`}>{label}</button>
          ))}
        </div>

        {tab === 'find' && (
          <div className="mt-5">
            <form onSubmit={(e: FormEvent) => { e.preventDefault(); void search(query, category) }} className="flex gap-2" role="search">
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, city or country" aria-label="Search organisations" className="h-11 min-w-0 flex-1 rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-0 outline-none focus-visible:border-accent" />
              <Button type="submit" className="flex-none">Search</Button>
            </form>
            {categoryChips.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2" aria-label="Filter by category">
                {['', ...categoryChips].map((c) => (
                  <button key={c || 'all'} aria-pressed={category === c} onClick={() => { setCategory(c); void search(query, c) }} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${category === c ? 'border-accent bg-accent-soft text-accent' : 'border-border bg-surface text-text-1'}`}>{c || 'All'}</button>
                ))}
              </div>
            )}
            {left !== null && <p className="mt-3 text-xs text-text-1">{left} of {PITCHES_PER_30_DAYS} pitches left this month.</p>}

            <div className="mt-4 flex flex-col gap-3">
              {orgs === null && <p className="text-sm text-text-1">Loading…</p>}
              {searchError && <p role="alert" className="text-sm text-danger">{searchError}</p>}
              {orgs !== null && !searchError && orgs.length === 0 && (
                <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center">
                  <h2 className="text-base font-bold text-text-0">{query || category ? 'No organisations match that' : 'No organisations are open to pitches yet'}</h2>
                  <p className="mx-auto mt-1 max-w-md text-sm text-text-1">Organisations appear here only when they have chosen to be found and have been verified. {query || category ? 'Try a different search.' : 'Check back soon.'}</p>
                </div>
              )}
              {orgs?.map((o) => (
                <article key={o.username} className="rounded-2xl border border-border bg-surface p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-accent-soft text-accent"><IconBuilding size={22} /></span>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[15px] font-bold text-text-0">{o.legalName}</h2>
                      <p className="text-xs text-text-1">{[o.orgType, o.city, o.country].filter(Boolean).join(' · ')}</p>
                      {o.categories.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{o.categories.map((c) => <span key={c} className="rounded-full bg-surface-sunken px-2.5 py-0.5 text-[11px] font-semibold text-text-1">{c}</span>)}</div>}
                      {o.responseNote && <p className="mt-2 text-xs text-text-1">Reply time: {o.responseNote}</p>}
                    </div>
                    <Button className="flex-none" disabled={!identityVerified || left === 0} onClick={() => { setNotice(null); setPitching(o) }}>Pitch</Button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {tab === 'mine' && (
          <div className="mt-5 flex flex-col gap-3">
            {mine === null && <p className="text-sm text-text-1">Loading…</p>}
            {mine?.length === 0 && (
              <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center text-sm text-text-1">You have not sent any pitches yet. Find an organisation and introduce yourself.</div>
            )}
            {mine?.map((p) => (
              <article key={p.id} className="rounded-2xl border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-[15px] font-bold text-text-0">{p.orgName}</h2>
                  <span className={`flex-none rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-text-2">{new Date(p.createdAt).toLocaleDateString()}</p>
                <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-text-1">{p.message}</p>
              </article>
            ))}
          </div>
        )}
      </div>

      {pitching && (
        <PitchSheet
          org={pitching}
          left={left}
          counts={{ work: listActivities(email).length, confirmed: listVerificationRequests(email).filter((v) => v.status === 'verified').length }}
          onClose={() => setPitching(null)}
          onSent={() => { setNotice(`Your pitch to ${pitching.legalName} was sent. They will see it in their workspace, and you will be notified if they reply.`); setPitching(null); setTab('mine'); refreshMine() }}
        />
      )}
    </AppShell>
  )
}

function PitchSheet({ org, left, counts, onClose, onSent }: { org: DirectOrg; left: number | null; counts: { work: number; confirmed: number }; onClose: () => void; onSent: () => void }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const len = message.trim().length
  const valid = len >= MIN_PITCH_LENGTH && len <= MAX_PITCH_LENGTH

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, busy])

  async function submit() {
    setBusy(true); setError(null)
    try { await sendDirectPitch(org.username, message.trim()); onSent() } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  return (
    <div role="presentation" onClick={() => !busy && onClose()} className="fixed inset-0 z-[200] flex items-end justify-center bg-[rgba(6,14,28,0.55)] p-0 backdrop-blur-[2px] sm:items-center sm:p-5">
      <div role="dialog" aria-modal="true" aria-labelledby="pitch-title" onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full overflow-auto rounded-t-2xl border border-border bg-surface p-5 shadow-xl sm:w-[min(520px,100%)] sm:rounded-2xl">
        <h2 id="pitch-title" className="text-[17px] font-semibold text-text-0">Pitch {org.legalName}</h2>
        <p className="mt-1 text-sm text-text-1">Say who you are and what you can do for them. Be specific: they will read this alongside your verified record.</p>
        <label className="mt-4 block">
          <span className="text-xs font-medium text-text-0">Your pitch</span>
          <textarea autoFocus value={message} onChange={(e) => setMessage(e.target.value)} rows={7} maxLength={MAX_PITCH_LENGTH + 200} className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface p-3 text-sm text-text-0 outline-none focus-visible:border-accent" placeholder="For example: I photograph gyms and fitness brands in Lagos. I recently shot…" />
          <span className={`mt-1 block text-right text-[11px] ${len > MAX_PITCH_LENGTH ? 'text-danger' : 'text-text-2'}`}>{len} / {MAX_PITCH_LENGTH}{len < MIN_PITCH_LENGTH ? ` · at least ${MIN_PITCH_LENGTH}` : ''}</span>
        </label>
        <div className="mt-3 rounded-xl bg-surface-sunken p-3 text-xs text-text-1">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-text-0"><IconCheck size={14} className="text-success" /> Shown with your pitch</div>
          Your name, headline and profile, that your identity is verified, and counts of your recorded work ({counts.work}) and confirmed records ({counts.confirmed}). PROFILE adds these itself, so they cannot be edited.
        </div>
        {left !== null && <p className="mt-2 text-[11px] text-text-2">This uses 1 of your {left} remaining pitches this month. PROFILE takes nothing from whatever you agree with them.</p>}
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button disabled={!valid || busy} onClick={() => void submit()}>{busy ? 'Sending…' : 'Send pitch'}</Button>
        </div>
      </div>
    </div>
  )
}
