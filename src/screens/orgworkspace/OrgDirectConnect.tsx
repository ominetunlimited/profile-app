import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccount } from '@/app/AccountContext'
import { ownerKey } from '@/app/activityStore'
import { getDirectConnectSettings, saveDirectConnectSettings, useAccountsCacheVersion } from '@/app/demoAccountStore'
import { listReceivedPitches, respondToPitch, type PitchEvidence, type PitchStatus, type ReceivedPitch } from '@/app/directConnectStore'
import { Button } from '@/shared/ui/Button'
import { Field, TextInput } from '@/shared/ui/Field'
import { OrgSubPageShell } from './OrgWorkspaceShell'

/**
 * §39.13 Direct Connect, organisation side. Being found is the organisation's own choice, it is off until switched on,
 * and only verified organisations appear in the directory. Replies happen in PROFILE Messaging; nothing is exported.
 */
const STATUS_LABEL: Record<PitchStatus, string> = { sent: 'New', viewed: 'Seen', responded: 'Replied', declined: 'Declined' }

function Evidence({ e }: { e: PitchEvidence }) {
  const chips = [
    e.identity_verified ? 'Identity verified' : null,
    typeof e.recorded_work === 'number' ? `${e.recorded_work} recorded ${e.recorded_work === 1 ? 'work' : 'works'}` : null,
    typeof e.confirmed_records === 'number' ? `${e.confirmed_records} confirmed ${e.confirmed_records === 1 ? 'record' : 'records'}` : null,
    typeof e.references === 'number' && e.references > 0 ? `${e.references} ${e.references === 1 ? 'reference' : 'references'}` : null,
  ].filter(Boolean) as string[]
  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Verified record of the sender">
      {chips.map((c) => <span key={c} className="rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">{c}</span>)}
    </div>
  )
}

export function OrgDirectConnect() {
  const { account } = useAccount()
  useAccountsCacheVersion()
  const email = account ? ownerKey(account) : ''
  const saved = getDirectConnectSettings(email)
  const [open, setOpen] = useState(saved.open)
  const [categories, setCategories] = useState(saved.categories.join(', '))
  const [response, setResponse] = useState(saved.response)
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [saving, setSaving] = useState(false)
  const [pitches, setPitches] = useState<ReceivedPitch[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // The accounts cache loads after first render, so pick up what was saved before.
  useEffect(() => {
    if (!email) return
    const v = getDirectConnectSettings(email)
    setOpen(v.open); setCategories(v.categories.join(', ')); setResponse(v.response)
  }, [email])

  const markedSeen = useRef(new Set<string>())
  const load = useCallback(() => { listReceivedPitches().then((p) => { setPitches(p); setLoadError(null) }).catch((e: Error) => { setPitches([]); setLoadError(e.message) }) }, [])
  useEffect(() => { load() }, [load])
  // The full message is on screen as soon as the inbox opens, so that is what "Seen" means. Each pitch is marked once.
  useEffect(() => {
    const fresh = (pitches ?? []).filter((p) => p.status === 'sent' && !markedSeen.current.has(p.id))
    if (fresh.length === 0) return
    fresh.forEach((p) => markedSeen.current.add(p.id))
    void Promise.allSettled(fresh.map((p) => respondToPitch(p.id, 'viewed'))).then(() => load())
  }, [pitches, load])

  if (!account || account.accountType !== 'organisation') return null
  const verified = account.registryLevel === 'verified'

  async function save() {
    setSaving(true)
    const r = await saveDirectConnectSettings(email, { open, categories: categories.split(',').map((c) => c.trim()), response })
    setMsg(r.ok ? { text: open ? 'Saved. You can now be found in Direct Connect.' : 'Saved. You are not listed in Direct Connect.', ok: true } : { text: r.message, ok: false })
    setSaving(false)
  }

  async function act(p: ReceivedPitch, status: 'viewed' | 'responded' | 'declined') {
    setActionError(null)
    try { await respondToPitch(p.id, status); load() } catch (e) { setActionError((e as Error).message) }
  }

  return (
    <OrgSubPageShell title="Direct Connect" back={{ to: '/org/me/talent', label: `${account.legalName} workspace` }}>
      <div className="flex max-w-[760px] flex-col gap-6">
        <section className="rounded-2xl border border-border bg-surface p-5" aria-labelledby="dc-found">
          <h2 id="dc-found" className="text-base font-bold text-text-0">Be found by professionals</h2>
          <p className="mt-1 text-sm text-text-1">
            Verified professionals can introduce themselves to you directly. It is off until you turn it on, only you can change it, and you decide whether to reply. Nothing is shared outside PROFILE.
          </p>
          {!verified && (
            <p className="mt-3 rounded-lg border border-warning bg-warning-soft p-3 text-sm text-text-0" role="note">
              Your organisation appears in the directory only once it has been verified. You can set this up now and it takes effect on verification.
            </p>
          )}
          <label className="mt-4 flex items-start gap-3">
            <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--accent-solid)]" />
            <span><span className="block text-sm font-semibold text-text-0">Open to direct pitches</span><span className="block text-xs text-text-1">List {account.legalName} in Direct Connect.</span></span>
          </label>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="What you are open to hearing about">
              <TextInput value={categories} onChange={(e) => setCategories(e.target.value)} placeholder="e.g. photography, design, legal" />
              <span className="mt-1 block text-[11px] text-text-2">Separate with commas. Up to 8.</span>
            </Field>
            <Field label="How quickly you usually reply">
              <TextInput value={response} onChange={(e) => setResponse(e.target.value)} maxLength={120} placeholder="e.g. Within 3 business days" />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save'}</Button>
            <span aria-live="polite" className={`text-sm font-semibold ${msg?.ok ? 'text-success' : 'text-danger'}`}>{msg?.text}</span>
          </div>
        </section>

        <section aria-labelledby="dc-in">
          <h2 id="dc-in" className="mb-3 text-base font-bold text-text-0">Pitches you have received</h2>
          {actionError && <p role="alert" className="mb-3 text-sm text-danger">{actionError}</p>}
          {pitches === null && <p className="text-sm text-text-1">Loading…</p>}
          {loadError && <p role="alert" className="text-sm text-danger">{loadError}</p>}
          {pitches?.length === 0 && !loadError && (
            <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center text-sm text-text-1">
              {open ? 'No pitches yet. They will appear here, each with the sender\u2019s verified record.' : 'Turn on “Open to direct pitches” above to start receiving introductions.'}
            </div>
          )}
          <div className="flex flex-col gap-3">
            {pitches?.map((p) => {
              const final = p.status === 'responded' || p.status === 'declined'
              return (
                <article key={p.id} className="rounded-2xl border border-border bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-bold text-text-0">{p.senderName}</h3>
                      <p className="text-xs text-text-1">{[p.senderHeadline, p.senderCountry].filter(Boolean).join(' · ')}{p.senderUsername && <> · <Link to={`/profile/@${p.senderUsername}`} className="font-semibold text-accent">View profile</Link></>}</p>
                    </div>
                    <span className={`flex-none rounded-full px-2.5 py-0.5 text-[11px] font-bold ${p.status === 'sent' ? 'bg-accent-soft text-accent' : 'bg-surface-sunken text-text-1'}`}>{STATUS_LABEL[p.status]}</span>
                  </div>
                  <div className="mt-2"><Evidence e={p.evidence} /></div>
                  <p className="mt-3 whitespace-pre-line text-sm text-text-0">{p.message}</p>
                  <p className="mt-2 text-[11px] text-text-2">{new Date(p.createdAt).toLocaleDateString()}</p>
                  {!final && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link to={`/messages?with=${encodeURIComponent(p.senderEmail)}`} onClick={() => void act(p, 'responded')} className="inline-flex min-h-[40px] items-center rounded-lg bg-accent-solid px-4 text-sm font-semibold text-white">Reply in Messages</Link>
                      <Button variant="secondary" className="min-h-[40px]" onClick={() => void act(p, 'declined')}>Decline</Button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </section>
      </div>
    </OrgSubPageShell>
  )
}
