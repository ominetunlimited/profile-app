/** The connection pipeline between people: suggested, sent, received, connected. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { acceptConnectionRequest, listConnectionRecordsFor, removeConnection, sendConnectionRequest, useConnectionsCacheVersion } from '@/app/connectionStore'
import { suggestPeopleFor } from '@/app/connectionSuggestions'
import { findAccountByEmail } from '@/app/demoAccountStore'
import { UserAvatar } from '@/shared/ui/UserAvatar'

const STEPS = ['Suggested', 'Sent', 'Received', 'Connected'] as const
const solid = 'min-h-[36px] rounded-full bg-accent-solid px-4 text-xs font-bold text-white disabled:opacity-40'
const quiet = 'min-h-[36px] rounded-full border border-border px-4 text-xs font-bold text-text-1'

export function NetworkPipeline({ owner, onMessage }: { owner: string; onMessage: (email: string) => void }) {
  useConnectionsCacheVersion()
  const [step, setStep] = useState<(typeof STEPS)[number]>('Received')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const me = owner.toLowerCase()
  const records = listConnectionRecordsFor(owner)
  const sentByMe = (r: (typeof records)[number]) => r.requesterEmail.toLowerCase() === me
  const other = (r: (typeof records)[number]) => (sentByMe(r) ? r.recipientEmail : r.requesterEmail)
  const people: Record<(typeof STEPS)[number], string[]> = {
    Suggested: suggestPeopleFor(owner, 12).map((p) => p.email),
    Sent: records.filter((r) => r.status !== 'accepted' && sentByMe(r)).map(other),
    Received: records.filter((r) => r.status !== 'accepted' && !sentByMe(r)).map(other),
    Connected: records.filter((r) => r.status === 'accepted').map(other),
  }
  const run = async (email: string, job: () => Promise<void>) => {
    setBusy(email); setError('')
    try { await job() } catch { setError('That did not go through. Please try again.') }
    setBusy('')
  }

  return (
    <section aria-label="Your network" className="mb-3 overflow-hidden rounded-3xl border border-border bg-surface">
      <div role="tablist" className="grid grid-cols-4 border-b border-border">
        {STEPS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={step === s} onClick={() => setStep(s)} className={`flex flex-col items-center gap-0.5 border-b-[3px] py-3 ${step === s ? 'border-accent text-text-0' : 'border-transparent text-text-2'}`}>
            <span className="text-lg font-extrabold leading-none">{people[s].length}</span>
            <span className="text-[11px] font-semibold">{s}</span>
          </button>
        ))}
      </div>
      {!people[step].length && <p className="p-8 text-center text-sm text-text-2">No one here yet.</p>}
      <ul className="divide-y divide-border">
        {people[step].map((email) => {
          const account = findAccountByEmail(email)
          const name = account?.legalName ?? 'PROFILE member'
          const off = busy === email
          return (
            <li key={email} className="flex items-center gap-3 px-4 py-3">
              <UserAvatar ownerEmail={email} name={name} size={44} />
              <div className="min-w-0 flex-1">
                {account?.username
                  ? <Link to={`/u/${account.username}`} className="block truncate text-sm font-bold text-text-0">{name}</Link>
                  : <span className="block truncate text-sm font-bold text-text-0">{name}</span>}
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {step === 'Suggested' && <button type="button" disabled={off} className={solid} onClick={() => void run(email, () => sendConnectionRequest(owner, email))}>Connect</button>}
                  {step === 'Sent' && <button type="button" disabled={off} className={quiet} onClick={() => void run(email, () => removeConnection(owner, email))}>Withdraw</button>}
                  {step === 'Received' && <>
                    <button type="button" disabled={off} className={solid} onClick={() => void run(email, () => acceptConnectionRequest(owner, email))}>Accept</button>
                    <button type="button" disabled={off} className={quiet} onClick={() => void run(email, () => removeConnection(owner, email))}>Ignore</button>
                  </>}
                  {step === 'Connected' && <button type="button" className={solid} onClick={() => onMessage(email)}>Message</button>}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="p-3 text-xs text-text-0">{error}</p>}
    </section>
  )
}
