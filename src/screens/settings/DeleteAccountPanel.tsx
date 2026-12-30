import { useEffect, useState } from 'react'
import { cancelAccountDeletion, submitDataRequest, type DataRequest } from '@/app/dataRequestStore'
import { listTotpFactors, verifyTotpChallenge } from '@/app/mfaStore'
import { supabase } from '@/app/supabaseClient'
import { friendlyActionError } from '@/shared/friendlyError'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
const field = 'min-h-[36px] w-full rounded-lg border border-border-strong bg-surface px-3 text-xs outline-none focus-visible:border-accent'
const plain = 'rounded-lg border border-border-strong px-3 py-1.5 text-xs font-semibold text-text-0'
const danger = 'rounded-lg border border-danger px-3 py-1.5 text-xs font-semibold text-danger disabled:opacity-50'

/** §37.26.6: consequences first, an export offered, identity re-confirmed, and a window in which to change one's mind. */
export function DeleteAccountPanel({ email, open, onChange, onExport }: { email: string; open: DataRequest | undefined; onChange: () => void; onExport: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [factorId, setFactorId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (confirming) listTotpFactors().then((f) => setFactorId(f[0]?.id ?? null)).catch(() => setFactorId(null))
  }, [confirming])

  async function request() {
    setBusy(true)
    setError(null)
    try {
      const { error: wrong } = await supabase.auth.signInWithPassword({ email, password })
      if (wrong) return setError('That password is not correct.')
      if (factorId) await verifyTotpChallenge(factorId, code.trim())
      await submitDataRequest(email, 'delete')
      setConfirming(false)
      setPassword('')
      setCode('')
      onChange()
    } catch (e) {
      setError(friendlyActionError(e, 'Your request was not sent. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  async function keep() {
    setBusy(true)
    setError(null)
    try {
      await cancelAccountDeletion()
      onChange()
    } catch (e) {
      setError(friendlyActionError(e, 'The request was not cancelled. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pt-1">
      <div className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-sm text-danger">Delete account</span>
          <span className="block text-xs text-text-1">
            {open
              ? open.purgeAfter
                ? `Deletion requested. Your profile is private. PROFILE staff can delete the account from ${day(open.purgeAfter)}.`
                : 'Deletion requested and waiting for review.'
              : 'You have 30 days to change your mind.'}
          </span>
        </span>
        {open ? (
          open.purgeAfter && (
            <button disabled={busy} onClick={() => void keep()} className={`flex-none ${plain}`}>
              Keep my account
            </button>
          )
        ) : (
          <button onClick={() => setConfirming(true)} className={`flex-none ${danger}`}>
            Start deletion
          </button>
        )}
      </div>

      {confirming && !open && (
        <div role="group" aria-label="Confirm account deletion" className="mt-2 rounded-lg border border-danger bg-surface-sunken p-3 text-xs text-text-0">
          <ul className="mb-3 list-disc space-y-1 ps-4">
            <li>Your profile is made private at once: hidden from the public and from search. Your connections can still see it.</li>
            <li>Your Trust Passport and CV go when the account is deleted.</li>
            <li>Records that institutions or employers verified may remain in their own systems, and some are kept where the law requires it.</li>
            <li>You can cancel here at any time in the 30 days.</li>
          </ul>
          <button onClick={onExport} className={`mb-3 ${plain}`}>
            Download my data first
          </button>
          <div className="mb-2 flex max-w-xs flex-col gap-2">
            <input type="password" autoComplete="current-password" aria-label="Your password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
            {factorId && <input inputMode="numeric" autoComplete="one-time-code" aria-label="Authenticator code" placeholder="Authenticator code" value={code} onChange={(e) => setCode(e.target.value)} className={field} />}
          </div>
          <div className="flex gap-2">
            <button disabled={busy || !password || (!!factorId && code.trim().length < 6)} onClick={() => void request()} className={danger}>
              {busy ? 'Sending…' : 'Request deletion'}
            </button>
            <button onClick={() => setConfirming(false)} className={plain}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
