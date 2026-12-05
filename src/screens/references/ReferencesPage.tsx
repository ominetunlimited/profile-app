import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { Button } from '@/shared/ui/Button'
import { Field, SelectInput, TextInput } from '@/shared/ui/Field'
import { IconBadgeCheck, IconClose, IconDocument, IconPlus } from '@/shared/ui/icons'
import { useAccount } from '@/app/AccountContext'
import { findAccountByEmail } from '@/app/demoAccountStore'
import { listActivities, ownerKey, useActivitiesCacheVersion } from '@/app/activityStore'
import { listVerificationRequests, useVerificationVersion } from '@/app/verificationRequestStore'
import {
  ratingsFor, referencesAboutMe, referencesIWrote, referencesReady, requestsForMeToWrite, requestsILeftOpen,
  respondToReferenceRequest, sendReferenceRequest, setReferenceVisibility, submitReference, useReferencesVersion,
  withdrawReference, withdrawReferenceRequest, type ProfessionalReference, type ReferenceRequest,
} from '@/app/referenceStore'
import {
  CATEGORY_LABEL, RATING_DIMENSIONS, RATING_LABEL, REFERENCE_TEMPLATES, RELATIONSHIPS, type RatingLevel, type ReferenceCategory,
} from '@/app/referenceTemplates'

type Tab = 'received' | 'sent' | 'write'
const PURPOSES = ['Employment', 'Promotion', 'Scholarship', 'University', 'Immigration', 'Recruitment', 'Professional registration', 'Grant']
const nameOf = (email: string) => {
  const a = findAccountByEmail(email)
  return a && 'legalName' in a && a.legalName ? a.legalName : email
}
const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const STATUS_STYLE: Record<string, string> = {
  requested: 'bg-warning-soft text-warning',
  accepted: 'bg-accent-soft text-accent',
  completed: 'bg-success-soft text-success',
  declined: 'bg-danger-soft text-danger',
  withdrawn: 'bg-surface-secondary text-text-2',
  expired: 'bg-surface-secondary text-text-2',
}
const STATUS_LABEL: Record<string, string> = { requested: 'Waiting', accepted: 'Accepted, being written', completed: 'Received', declined: 'Declined', withdrawn: 'Withdrawn', expired: 'Expired' }

function Pill({ status }: { status: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[status] ?? ''}`}>{STATUS_LABEL[status] ?? status}</span>
}

function Sheet({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`}>
        <div className="flex flex-none items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="font-heading text-base font-bold text-text-0">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-lg text-text-1 hover:text-text-0"><IconClose size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  )
}

function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-border-strong bg-surface-sunken p-8 text-center">
      <p className="mx-auto max-w-[44ch] text-sm text-text-1">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ReferencesPage() {
  const { account } = useAccount()
  useReferencesVersion()
  useActivitiesCacheVersion()
  useVerificationVersion()
  const email = account && 'email' in account ? account.email : account && 'officialEmail' in account ? account.officialEmail : ''
  const owner = account ? ownerKey(account) : ''
  const isOrg = account?.accountType === 'organisation'
  const [tab, setTab] = useState<Tab>(isOrg ? 'write' : 'received')
  const [requesting, setRequesting] = useState(false)
  const [writing, setWriting] = useState<ReferenceRequest | null>(null)
  const [letter, setLetter] = useState<ProfessionalReference | null>(null)
  const [error, setError] = useState<string | null>(null)

  const received = referencesAboutMe(email)
  const sent = requestsILeftOpen(email)
  const toWrite = requestsForMeToWrite(email)
  const written = referencesIWrote(email)
  const pendingToWrite = toWrite.filter((r) => r.status === 'requested' || r.status === 'accepted')
  const identityVerified = listVerificationRequests(owner).some((v) => v.moduleKey === 'identity' && v.status === 'verified')

  async function guard(fn: () => Promise<void>) {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
    }
  }

  const allTabs: { key: Tab; label: string; count: number }[] = [
    { key: 'received', label: 'Received', count: received.length },
    { key: 'sent', label: 'Requested', count: sent.filter((r) => r.status === 'requested' || r.status === 'accepted').length },
    { key: 'write', label: 'To write', count: pendingToWrite.length },
  ]
  // References are about people and their recorded work, so an organisation only ever writes them (§40.5).
  const tabs = isOrg ? allTabs.filter((t) => t.key === 'write') : allTabs

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl px-4 py-6 pb-24 lg:pb-8">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Trust</div>
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-text-0">References</h1>
            <p className="mt-1 max-w-[56ch] text-sm text-text-1">{isOrg ? 'References are written about people and the work they recorded. Requests addressed to your organisation appear here for you to answer.' : 'A reference here is tied to real work you recorded and written by someone whose own identity is verified. It is not an anonymous testimonial.'}</p>
          </div>
          {!isOrg && <Button onClick={() => setRequesting(true)} className="gap-2"><IconPlus size={16} /> Request a reference</Button>}
        </div>

        <div role="tablist" aria-label="References" className="mb-5 flex gap-2 overflow-x-auto">
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`min-h-[40px] flex-none rounded-xl px-4 text-sm font-semibold transition ${tab === t.key ? 'bg-accent-solid text-white' : 'border border-border bg-surface text-text-1 hover:text-text-0'}`}>
              {t.label}{t.count > 0 ? ` (${t.count})` : ''}
            </button>
          ))}
        </div>

        {error && <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
        {!referencesReady() && <Empty>References are not available right now. Check back shortly.</Empty>}

        {referencesReady() && tab === 'received' && (
          received.length === 0 ? (
            <Empty action={<Button onClick={() => setRequesting(true)}>Request your first reference</Button>}>
              No references yet. Ask someone who saw your work first-hand. Pick the piece of work they can speak to, and they write about that.
            </Empty>
          ) : (
            <ul className="space-y-3">
              {received.map((r) => (
                <li key={r.id} className="rounded-2xl border border-border bg-surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-heading text-[15px] font-bold text-text-0">{r.refereeName}</div>
                      <div className="text-xs text-text-2">{r.relationship} · {CATEGORY_LABEL[r.category]} · {fmt(r.issuedAt)}</div>
                    </div>
                    {r.refereeIdentityVerified && <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success"><IconBadgeCheck size={13} /> Referee identity verified</span>}
                  </div>
                  <div className="mt-2 text-xs text-text-2">On: <span className="font-medium text-text-1">{r.evidenceTitle || 'Recorded work'}</span></div>
                  <p className="mt-2 line-clamp-4 text-sm text-text-1">{r.narrative}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Button variant="secondary" className="min-h-[38px] px-3" onClick={() => setLetter(r)}><IconDocument size={15} className="mr-1.5" /> View letter</Button>
                    <label className="flex min-h-[38px] items-center gap-2 rounded-lg border border-border px-3 text-xs text-text-1">
                      <span>Show on my profile</span>
                      <input type="checkbox" role="switch" checked={r.visibility === 'public'} onChange={(e) => void guard(() => setReferenceVisibility(r.id, e.target.checked ? 'public' : 'private'))} className="h-4 w-4 accent-[var(--accent-solid)]" />
                    </label>
                  </div>
                </li>
              ))}
            </ul>
          )
        )}

        {referencesReady() && tab === 'sent' && (
          sent.length === 0 ? (
            <Empty action={<Button onClick={() => setRequesting(true)}>Request a reference</Button>}>You haven't asked anyone yet.</Empty>
          ) : (
            <ul className="space-y-3">
              {sent.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-text-0">{nameOf(r.refereeEmail)}</div>
                    <div className="truncate text-xs text-text-2">{r.relationship} · on “{r.evidenceTitle || 'Recorded work'}” · {fmt(r.requestedAt)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Pill status={r.status} />
                    {(r.status === 'requested' || r.status === 'accepted') && (
                      <Button variant="secondary" className="min-h-[34px] px-3 text-xs" onClick={() => void guard(() => withdrawReferenceRequest(r.id))}>Withdraw</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )
        )}

        {referencesReady() && tab === 'write' && (
          <div className="space-y-6">
            {!identityVerified && pendingToWrite.length > 0 && (
              <div className="rounded-2xl border border-warning bg-warning-soft p-4 text-sm text-text-0">
                To write a reference, your own identity has to be verified first. That is what makes a reference worth trusting.{' '}
                <Link to="/trust-passport" className="font-semibold text-accent">Verify your identity</Link>
              </div>
            )}
            {pendingToWrite.length === 0 ? (
              <Empty>Nobody is waiting on a reference from you.</Empty>
            ) : (
              <ul className="space-y-3">
                {pendingToWrite.map((r) => (
                  <li key={r.id} className="rounded-2xl border border-border bg-surface p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-heading text-[15px] font-bold text-text-0">{nameOf(r.subjectEmail)}</div>
                        <div className="text-xs text-text-2">Asked you as their {r.relationship.toLowerCase()} · {fmt(r.requestedAt)}</div>
                      </div>
                      <Pill status={r.status} />
                    </div>
                    <div className="mt-2 text-xs text-text-2">About: <span className="font-medium text-text-1">{r.evidenceTitle || 'Recorded work'}</span></div>
                    {r.message && <p className="mt-2 rounded-xl bg-surface-sunken p-3 text-sm text-text-1">{r.message}</p>}
                    <div className="mt-4 flex flex-wrap gap-2">
                      {r.status === 'requested' ? (
                        <>
                          <Button className="min-h-[38px] px-4" disabled={!identityVerified} onClick={() => void guard(() => respondToReferenceRequest(r.id, 'accepted'))}>Accept</Button>
                          <Button variant="secondary" className="min-h-[38px] px-4" onClick={() => void guard(() => respondToReferenceRequest(r.id, 'declined'))}>Decline</Button>
                        </>
                      ) : (
                        <Button className="min-h-[38px] px-4" onClick={() => setWriting(r)}>Write reference</Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {written.length > 0 && (
              <section>
                <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-text-2">References you have written</h2>
                <ul className="space-y-2">
                  {written.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm">
                      <span className="text-text-0">For {nameOf(r.subjectEmail)} · {fmt(r.issuedAt)}</span>
                      <span className="flex items-center gap-2">
                        {r.status === 'withdrawn' ? <Pill status="withdrawn" /> : (
                          <>
                            <button type="button" className="text-xs font-semibold text-accent" onClick={() => setLetter(r)}>View</button>
                            <button type="button" className="text-xs font-semibold text-danger" onClick={() => void guard(() => withdrawReference(r.id))}>Withdraw</button>
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>

      {requesting && <RequestSheet email={email} subjectName={account && 'legalName' in account ? account.legalName : email} onClose={() => setRequesting(false)} onSent={() => { setRequesting(false); setTab('sent') }} />}
      {writing && <WriteSheet request={writing} refereeName={account && 'legalName' in account ? account.legalName : ''} onClose={() => setWriting(null)} onDone={() => setWriting(null)} />}
      {letter && <LetterSheet reference={letter} viewerIsParty={!!email && (letter.subjectEmail === email || letter.refereeEmail === email)} onClose={() => setLetter(null)} />}
    </AppShell>
  )
}

function RequestSheet({ email, subjectName, onClose, onSent }: { email: string; subjectName: string; onClose: () => void; onSent: () => void }) {
  const activities = listActivities(email)
  const [category, setCategory] = useState<ReferenceCategory>('employment')
  const [relationship, setRelationship] = useState(RELATIONSHIPS.employment[0])
  const [refereeEmail, setRefereeEmail] = useState('')
  const [activityId, setActivityId] = useState(activities[0]?.id ?? '')
  const [purpose, setPurpose] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const activity = activities.find((a) => a.id === activityId)
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(refereeEmail) && refereeEmail.toLowerCase() !== email.toLowerCase() && !!activity

  async function submit() {
    if (!activity) return
    setBusy(true)
    setError(null)
    try {
      await sendReferenceRequest({ subjectEmail: email, refereeEmail, relationship, category, purpose: purpose || null, evidenceActivityId: activity.id, evidenceTitle: activity.title, message, subjectName })
      onSent()
    } catch {
      setError("Couldn't send that. The person needs a PROFILE account, and you can only ask once per piece of work.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title="Request a reference" onClose={onClose}>
      {activities.length === 0 ? (
        <Empty action={<Link to="/record" className="font-semibold text-accent">Record a piece of work</Link>}>
          A reference has to be about something real. Record the work first, then ask someone who saw it.
        </Empty>
      ) : (
        <div className="flex flex-col gap-4">
          <Field label="Who are you asking?" hint="They need a PROFILE account. Use the email they signed up with.">
            <TextInput type="email" inputMode="email" value={refereeEmail} onChange={(e) => setRefereeEmail(e.target.value)} placeholder="name@example.com" />
          </Field>
          <Field label="The work they can speak to" hint="The reference is attached to this record.">
            <SelectInput value={activityId} onChange={(e) => setActivityId(e.target.value)}>
              {activities.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
            </SelectInput>
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Kind of reference">
              <SelectInput value={category} onChange={(e) => { const c = e.target.value as ReferenceCategory; setCategory(c); setRelationship(RELATIONSHIPS[c][0]) }}>
                {(Object.keys(CATEGORY_LABEL) as ReferenceCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </SelectInput>
            </Field>
            <Field label="They are your">
              <SelectInput value={relationship} onChange={(e) => setRelationship(e.target.value)}>
                {RELATIONSHIPS[category].map((r) => <option key={r}>{r}</option>)}
              </SelectInput>
            </Field>
          </div>
          <Field label="What is it for? (optional)">
            <SelectInput value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              <option value="">Not specified</option>
              {PURPOSES.map((p) => <option key={p}>{p}</option>)}
            </SelectInput>
          </Field>
          <Field label="A note to them (optional)">
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} rows={3} className="w-full rounded-lg border border-border-strong bg-surface p-3 text-sm text-text-0" placeholder="Remind them what you worked on together." />
          </Field>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button disabled={!valid || busy} onClick={() => void submit()}>{busy ? 'Sending…' : 'Send request'}</Button>
        </div>
      )}
    </Sheet>
  )
}

function WriteSheet({ request, refereeName, onClose, onDone }: { request: ReferenceRequest; refereeName: string; onClose: () => void; onDone: () => void }) {
  const templates = useMemo(() => {
    const own = REFERENCE_TEMPLATES.filter((t) => t.category === request.category)
    return own.length ? own : REFERENCE_TEMPLATES
  }, [request.category])
  const [templateKey, setTemplateKey] = useState(templates[0].key)
  const template = REFERENCE_TEMPLATES.find((t) => t.key === templateKey) ?? templates[0]
  const [ratings, setRatings] = useState<Partial<Record<string, RatingLevel>>>({})
  const [overall, setOverall] = useState<RatingLevel | ''>('')
  const [recommend, setRecommend] = useState<'yes' | 'no' | ''>('')
  const [narrative, setNarrative] = useState('')
  const [name, setName] = useState(refereeName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const valid = narrative.trim().length >= 40 && name.trim().length > 0

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await submitReference({ requestId: request.id, template: template.label, ratings, narrative: narrative.trim(), overall: overall || null, wouldRecommend: recommend === '' ? null : recommend === 'yes', refereeName: name.trim() })
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title="Write a reference" onClose={onClose} wide>
      <div className="flex flex-col gap-4">
        <div className="rounded-xl bg-surface-sunken p-3 text-sm text-text-1">
          For <strong className="text-text-0">{nameOf(request.subjectEmail)}</strong>, about <strong className="text-text-0">{request.evidenceTitle || 'recorded work'}</strong>. Say only what you saw yourself.
        </div>
        <Field label="Your name as it should appear">
          <TextInput value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Template">
          <SelectInput value={templateKey} onChange={(e) => setTemplateKey(e.target.value)}>
            {templates.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </SelectInput>
        </Field>
        <Field label="Your reference" hint={`${template.prompt} At least 40 characters. ${narrative.trim().length}/4000`}>
          <textarea value={narrative} onChange={(e) => setNarrative(e.target.value)} maxLength={4000} rows={7} className="w-full rounded-lg border border-border-strong bg-surface p-3 text-sm text-text-0" />
        </Field>
        <fieldset className="rounded-xl border border-border p-4">
          <legend className="px-1 text-xs font-bold uppercase tracking-wider text-text-2">Private ratings (optional)</legend>
          <p className="mb-3 text-xs text-text-2">Only you and {nameOf(request.subjectEmail)} can see these. They are never shown on a public profile. Skip any you cannot judge.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {RATING_DIMENSIONS.map(([key, label]) => (
              <Field key={key} label={label}>
                <SelectInput value={ratings[key] ?? ''} onChange={(e) => setRatings((r) => ({ ...r, [key]: (e.target.value || undefined) as RatingLevel | undefined }))}>
                  <option value="">Not rated</option>
                  {(Object.keys(RATING_LABEL) as RatingLevel[]).map((l) => <option key={l} value={l}>{RATING_LABEL[l]}</option>)}
                </SelectInput>
              </Field>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Overall">
            <SelectInput value={overall} onChange={(e) => setOverall(e.target.value as RatingLevel | '')}>
              <option value="">Not rated</option>
              {(Object.keys(RATING_LABEL) as RatingLevel[]).map((l) => <option key={l} value={l}>{RATING_LABEL[l]}</option>)}
            </SelectInput>
          </Field>
          <Field label="Would you recommend them?">
            <SelectInput value={recommend} onChange={(e) => setRecommend(e.target.value as 'yes' | 'no' | '')}>
              <option value="">Prefer not to say</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </SelectInput>
          </Field>
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button disabled={!valid || busy} onClick={() => void submit()}>{busy ? 'Submitting…' : 'Submit reference'}</Button>
      </div>
    </Sheet>
  )
}

function LetterSheet({ reference: r, viewerIsParty, onClose }: { reference: ProfessionalReference; viewerIsParty: boolean; onClose: () => void }) {
  const ratings = viewerIsParty ? ratingsFor(r.id) : {}
  const rated = RATING_DIMENSIONS.filter(([k]) => ratings[k])
  return (
    <Sheet title="Reference letter" onClose={onClose} wide>
      <article className="print-letter rounded-xl border border-border bg-white p-6 text-[#1E293B] sm:p-8">
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1565D8]">Professional reference</div>
        <h3 className="mt-1 font-heading text-xl font-extrabold">For {nameOf(r.subjectEmail)}</h3>
        <p className="mt-1 text-xs text-[#64748B]">{r.template} · {CATEGORY_LABEL[r.category]} · {fmt(r.issuedAt)}</p>
        <p className="mt-4 text-xs text-[#64748B]">Written about: <strong className="text-[#1E293B]">{r.evidenceTitle || 'Recorded work'}</strong></p>
        <p className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed">{r.narrative}</p>
        <div className="mt-6 border-t border-[#E2E8F0] pt-4">
          <div className="font-semibold">{r.refereeName}</div>
          <div className="text-sm text-[#64748B]">{r.relationship}</div>
          <div className="mt-2 text-xs font-semibold text-[#00A844]">{r.refereeIdentityVerified ? 'Referee identity verified by PROFILE' : 'Referee identity not verified'}</div>
          <div className="mt-1 text-[11px] text-[#64748B]">Reference ID {r.id.slice(0, 8).toUpperCase()}</div>
        </div>
      </article>
      {rated.length > 0 && (
        <div className="mt-4 rounded-xl border border-border p-4">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-text-2">Private ratings, visible only to you and the referee</div>
          <ul className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            {rated.map(([k, label]) => <li key={k} className="flex justify-between gap-2"><span className="text-text-1">{label}</span><span className="font-medium text-text-0">{RATING_LABEL[ratings[k] as RatingLevel]}</span></li>)}
          </ul>
        </div>
      )}
      <div className="mt-4 flex justify-end">
        <Button variant="secondary" onClick={() => window.print()}>Print or save as PDF</Button>
      </div>
    </Sheet>
  )
}
