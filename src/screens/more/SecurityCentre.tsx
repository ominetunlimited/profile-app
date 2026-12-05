import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { IconCheck, IconWarning, IconShieldCheck, IconLink, IconArrowRight } from '@/shared/ui/icons'
import { useAccount } from '@/app/AccountContext'
import { ownerKey } from '@/app/activityStore'
import { listTotpFactors, type TotpFactor } from '@/app/mfaStore'
import { listLoginHistory, listSecurityEvents, type SecurityEventKind } from '@/app/sessionStore'

/**
 * §37.26 Security & Trust Center — one place that makes the security controls legible.
 * Everything shown here is read from real state. Controls that need a backend this build
 * does not have yet (passkeys, trusted contact, backup codes, cross-device sessions, connected
 * apps) say so plainly instead of showing invented devices or apps (§49.8).
 */
const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'sessions', label: 'Sessions' },
  { key: 'timeline', label: 'Timeline' },
  { key: 'recovery', label: 'Recovery' },
  { key: 'apps', label: 'Connected apps' },
] as const
type TabKey = (typeof TABS)[number]['key']

const EVENT_LABEL: Record<SecurityEventKind, string> = {
  password_changed: 'Password changed',
  authenticator_enabled: 'Authenticator app turned on',
  authenticator_removed: 'Authenticator app removed',
}

function maskEmail(email: string): string {
  const [name, domain] = email.split('@')
  if (!domain) return email
  return `${name.slice(0, 1)}${'•'.repeat(Math.max(2, name.length - 1))}@${domain}`
}

function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      {title && <h2 className="mb-3 text-sm font-bold text-text-0">{title}</h2>}
      {children}
    </section>
  )
}

function Row({ ok, label, detail, action }: { ok: boolean | null; label: string; detail: string; action?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b border-border py-3 last:border-0">
      <span className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full ${ok === true ? 'bg-success-soft text-success' : ok === false ? 'bg-warning-soft text-warning' : 'bg-surface-sunken text-text-2'}`}>
        {ok === true ? <IconCheck size={14} /> : ok === false ? <IconWarning size={14} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-text-0">{label}</div>
        <div className="text-xs text-text-1">{detail}</div>
      </div>
      {action}
    </div>
  )
}

const linkCls = 'flex-none text-xs font-semibold text-accent'

export function SecurityCentre() {
  const { account } = useAccount()
  const email = account ? ownerKey(account) : ''
  const [tab, setTab] = useState<TabKey>('overview')
  const [factors, setFactors] = useState<TotpFactor[] | null>(null)

  useEffect(() => {
    listTotpFactors().then(setFactors).catch(() => setFactors([]))
  }, [])

  const logins = listLoginHistory(email)
  const events = listSecurityEvents(email)
  const authOn = (factors?.length ?? 0) > 0

  const timeline = [
    ...logins.map((l) => ({ id: l.id, at: l.signedInAt, label: 'Signed in', detail: l.device })),
    ...events.map((e) => ({ id: e.id, at: e.at, label: EVENT_LABEL[e.kind], detail: 'Made from this device' })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <AppShell>
      <div className="mx-auto max-w-[860px] px-4 py-6 sm:px-6 sm:py-8">
        <p className="text-[11px] font-bold uppercase tracking-wider text-accent">Account</p>
        <h1 className="mt-1 font-heading text-2xl font-extrabold tracking-tight text-text-0">Security Centre</h1>
        <p className="mt-1 max-w-xl text-sm text-text-1">See how well your account is protected, what has happened on it, and how you would get back in if you lost access.</p>

        <div role="tablist" aria-label="Security sections" className="mt-5 flex gap-1 overflow-x-auto border-b border-border">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`flex-none whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-semibold ${tab === t.key ? 'border-accent text-accent' : 'border-transparent text-text-1'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-4">
          {tab === 'overview' && (
            <>
              <div className={`flex items-start gap-3 rounded-2xl border p-4 ${authOn ? 'border-success bg-success-soft' : 'border-warning bg-warning-soft'}`}>
                <IconShieldCheck size={24} className={authOn ? 'text-success' : 'text-warning'} />
                <div>
                  <div className="text-sm font-bold text-text-0">{factors === null ? 'Checking your protection…' : authOn ? 'Two-step sign-in is on' : 'Your account relies on a password alone'}</div>
                  <div className="text-xs text-text-1">{authOn ? 'Signing in needs your password and a code from your authenticator app.' : 'Turn on an authenticator app so a stolen password is not enough to get in.'}</div>
                </div>
              </div>
              <Card title="Protection checklist">
                <Row ok label="Password" detail={events.find((e) => e.kind === 'password_changed') ? `Last changed ${new Date(events.find((e) => e.kind === 'password_changed')!.at).toLocaleDateString()}` : 'Set. Change it any time in Settings.'} action={<Link to="/settings?tab=security" className={linkCls}>Change</Link>} />
                <Row ok={factors === null ? null : authOn} label="Authenticator app" detail={authOn ? `${factors!.length} ${factors!.length === 1 ? 'device' : 'devices'} enrolled` : 'Not turned on yet'} action={<Link to="/settings?tab=security" className={linkCls}>{authOn ? 'Manage' : 'Turn on'}</Link>} />
                <Row ok label="Sign-in email" detail={maskEmail(email)} />
                <Row ok={null} label="Passkeys" detail="Sign in with your device instead of a password. Not available yet." />
                <Row ok={null} label="Trusted contact" detail="Nominate someone to help you recover your account. Not available yet." />
              </Card>
            </>
          )}

          {tab === 'sessions' && (
            <Card title="Where you are signed in">
              {logins.length === 0 ? (
                <p className="text-sm text-text-1">No sign-ins recorded on this device yet.</p>
              ) : (
                logins.slice(0, 8).map((l, i) => (
                  <Row key={l.id} ok label={l.device} detail={`${i === 0 ? 'This session · ' : ''}${new Date(l.signedInAt).toLocaleString()}`} />
                ))
              )}
              <p className="mt-3 text-xs text-text-2">Only sign-ins from this device are listed. Sessions on other devices cannot be seen or ended from here yet, so if you suspect a problem, change your password in Settings.</p>
            </Card>
          )}

          {tab === 'timeline' && (
            <Card title="Security timeline">
              {timeline.length === 0 ? (
                <p className="text-sm text-text-1">Nothing has happened on this device yet. Sign-ins and security changes appear here as they happen.</p>
              ) : (
                timeline.slice(0, 30).map((t) => (
                  <Row key={t.id} ok label={t.label} detail={`${t.detail} · ${new Date(t.at).toLocaleString()}`} />
                ))
              )}
            </Card>
          )}

          {tab === 'recovery' && (
            <Card title="Getting back in">
              <Row ok label="Email reset link" detail={`A reset link is sent to ${maskEmail(email)}.`} action={<Link to="/auth?mode=recover" className={linkCls}>Open</Link>} />
              <Row ok={authOn} label="Authenticator app" detail={authOn ? 'Also protects the recovery step.' : 'Turn it on to protect recovery as well as sign-in.'} action={<Link to="/settings?tab=security" className={linkCls}>{authOn ? 'Manage' : 'Turn on'}</Link>} />
              <Row ok={null} label="Backup codes" detail="One-time codes for when your phone is gone. Not available yet." />
              <Row ok={null} label="Trusted contact" detail="A verified PROFILE member who can confirm it is you. Not available yet." />
            </Card>
          )}

          {tab === 'apps' && (
            <Card title="Connected apps">
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft text-accent"><IconLink size={22} /></span>
                <p className="text-sm font-semibold text-text-0">No apps have access to your account</p>
                <p className="max-w-sm text-xs text-text-1">When you authorise an app or an API key, it will be listed here with what it can do, and you will be able to revoke it in one tap.</p>
                <Link to="/api-centre" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent">Open API Centre <IconArrowRight size={12} /></Link>
              </div>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  )
}
