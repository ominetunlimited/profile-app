import { AppShell } from '@/shared/ui/AppShell'
import { useAccount } from '@/app/AccountContext'
import { listActivities, ownerKey, useActivitiesCacheVersion } from '@/app/activityStore'
import type { IndividualAccount } from '@/app/accountTypes'
import { useOverview } from '@/screens/home/OverviewWidgets'
import { MonthlyAreaChart, RadarChart } from './analyticsCharts'
import { IconBadgeCheck, IconDocument, IconMedal, IconTag } from '@/shared/ui/icons'
import { TRUST_WEIGHTS } from '@/app/trustScore'
import { hubForOrgType } from '@/app/accountTypes'
import { listJobsByOrg, useJobsCacheVersion } from '@/app/jobStore'
import { listApplicationsFor, listApplicationsForOrg, useApplicationsCacheVersion } from '@/app/applicationStore'
import { listRequestsForIssuerEmail, useVerificationVersion } from '@/app/verificationRequestStore'
import { listStaffFor, useOrgStaffVersion } from '@/app/orgStaffStore'

/**
 * §10.4 Hamburger Menu's "Analytics". Individual accounts get §23.1's
 * INDIVIDUAL_METRICS below. institutional_hub/regulatory_console orgs already
 * have their own dedicated Institution/Government Analytics screens (§16).
 * business_hub and community_hub orgs (Company/Startup/Recruitment
 * Agency/Guild/Cooperative) had neither — a real §23.2 ORG_METRICS gap, now
 * closed by BusinessAnalytics below, computed from this organisation's own data.
 */
export function AnalyticsPage() {
  const { account } = useAccount()
  if (account?.accountType === 'organisation') {
    const hub = hubForOrgType(account.orgType)
    if (hub === 'business_hub' || hub === 'community_hub') return <BusinessAnalytics orgEmail={account.officialEmail} />
    return (
      <AppShell>
        <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-text-1">
          <h1 className="font-sans font-normal">Analytics for your organisation type lives in its own workspace — see Institution or Government Analytics.</h1>
        </div>
      </AppShell>
    )
  }
  if (!account || account.accountType !== 'individual') {
    return (
      <AppShell>
        <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-text-1"><h1 className="font-sans font-normal">Sign in to view Analytics.</h1></div>
      </AppShell>
    )
  }
  return <IndividualAnalytics account={account} />
}

const FUNNEL_STAGES: { key: string; label: string; reached: string[] }[] = [
  { key: 'applied', label: 'Applied', reached: ['submitted', 'under_review', 'shortlisted', 'interview', 'offer', 'hired', 'rejected'] },
  { key: 'review', label: 'Under review', reached: ['under_review', 'shortlisted', 'interview', 'offer', 'hired'] },
  { key: 'shortlisted', label: 'Shortlisted', reached: ['shortlisted', 'interview', 'offer', 'hired'] },
  { key: 'interview', label: 'Interview', reached: ['interview', 'offer', 'hired'] },
  { key: 'offer', label: 'Offer', reached: ['offer', 'hired'] },
]

function Card({ title, sub, children, right }: { title: string; sub?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-text-0">{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-text-2">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-border-strong bg-surface-sunken p-5 text-center text-sm text-text-1">{children}</div>
}

/** Figma Analytics layout, fed only by this person's own records: no views, no market averages, nothing estimated. */
function IndividualAnalytics({ account }: { account: IndividualAccount }) {
  useActivitiesCacheVersion()
  useApplicationsCacheVersion()
  useVerificationVersion()
  useJobsCacheVersion()
  const owner = ownerKey(account)
  const activities = listActivities(owner)
  const overview = useOverview(account)
  const { trust, health, verifiedCount } = overview
  const apps = listApplicationsFor(account.email)
  const byType = new Map<string, number>()
  for (const a of activities) byType.set(a.type, (byType.get(a.type) ?? 0) + 1)
  const skillCounts = new Map<string, number>()
  for (const a of activities) for (const sk of a.skills) skillCounts.set(sk, (skillCounts.get(sk) ?? 0) + 1)
  const topSkills = [...skillCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)

  const now = new Date()
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
    return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleString('en', { month: 'short' }), value: 0 }
  })
  for (const a of activities) {
    const d = new Date(a.createdAt)
    const m = months.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`)
    if (m) m.value += 1
  }
  const inWindow = months.reduce((n, m) => n + m.value, 0)
  const funnel = FUNNEL_STAGES.map((st) => ({ ...st, count: apps.filter((a) => st.reached.includes(a.status)).length }))
  const kpis = [
    { label: 'Evidence recorded', value: activities.length, Icon: IconDocument, tone: 'bg-accent-soft text-accent' },
    { label: 'Verified records', value: verifiedCount, Icon: IconBadgeCheck, tone: 'bg-success-soft text-success' },
    { label: 'Skills mapped', value: skillCounts.size, Icon: IconTag, tone: 'bg-surface-secondary text-text-0' },
    { label: 'Trust Score', value: trust.total > 0 ? trust.total : '—', sub: trust.total > 0 ? trust.tier.label : 'Starts at your first verified record', Icon: IconMedal, tone: 'bg-trust/15 text-trust' },
  ]

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 sm:px-6 lg:pb-8">
        <div className="mb-6">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Insights</div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-0">Analytics</h1>
          <p className="mt-1 text-sm text-text-1">Computed from your own records. Nothing here is estimated, and nothing is a popularity count.</p>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map(({ label, value, sub, Icon, tone }) => (
            <div key={label} className="rounded-2xl border border-border bg-surface p-4">
              <span className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${tone}`} aria-hidden><Icon size={18} /></span>
              <div className="text-2xl font-extrabold text-text-0">{value}</div>
              <div className="text-xs text-text-1">{label}</div>
              {sub && <div className="mt-0.5 text-[11px] text-text-2">{sub}</div>}
            </div>
          ))}
        </div>

        <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Evidence recorded" sub="Records you added, last 6 months">
            {activities.length === 0 ? <EmptyNote>Nothing recorded yet. Record your first activity from Home and it shows up here.</EmptyNote>
              : inWindow === 0 ? <EmptyNote>No new records in the last 6 months.</EmptyNote>
              : <MonthlyAreaChart points={months} label="Records added per month over the last six months" />}
          </Card>
          <Card title="Application funnel" sub="Where your applications have reached">
            {apps.length === 0 ? <EmptyNote>No applications yet. Apply to an opportunity and its progress is tracked here.</EmptyNote> : (
              <div className="space-y-2.5">
                {funnel.map((f) => (
                  <div key={f.key}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium text-text-1">{f.label}</span>
                      <span className="font-mono font-semibold text-text-0">{f.count}</span>
                    </div>
                    <div className="h-4 overflow-hidden rounded-full bg-surface-sunken">
                      <div className="h-4 rounded-full bg-accent-solid" style={{ width: `${Math.max(3, (f.count / apps.length) * 100)}%`, opacity: 0.35 + (f.count / apps.length) * 0.65 }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Skills by evidence" sub="How many records back each skill">
            {topSkills.length === 0 ? <EmptyNote>No skills tagged yet. Add them when you record an activity.</EmptyNote> : (
              <div className="space-y-2.5">
                {topSkills.map(([skill, count]) => (
                  <div key={skill} className="flex items-center gap-3">
                    <span className="w-32 flex-none truncate text-xs text-text-1">{skill}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-sunken"><div className="h-full rounded-full bg-accent-solid" style={{ width: `${(count / topSkills[0][1]) * 100}%` }} /></div>
                    <span className="w-5 flex-none text-right font-mono text-xs text-text-2">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card title="Profile health" sub="Evidence and verification depth">
            <RadarChart axes={health.map((h) => ({ label: h.label.replace(' confirmed', '').replace(' coverage', '').replace(' depth', '').replace(' mapped', ''), pct: h.pct }))} label="Profile health across identity, evidence, verification and skills" />
            <ul className="mt-2 grid grid-cols-2 gap-2 text-center">
              {health.map((h) => (
                <li key={h.label}><div className="text-sm font-bold text-text-0">{h.value}</div><div className="text-[10.5px] leading-tight text-text-2">{h.label}</div></li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card title="Activity by type">
            {byType.size === 0 ? <EmptyNote>Nothing recorded yet.</EmptyNote> : (
              <div className="flex flex-col gap-2">
                {[...byType.entries()].sort((a, b) => b[1] - a[1]).map(([type, count]) => (
                  <div key={type} className="flex items-center gap-3">
                    <span className="w-36 flex-none truncate text-sm text-text-0">{type}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-sunken"><div className="h-full rounded-full bg-accent" style={{ width: `${(count / activities.length) * 100}%` }} /></div>
                    <span className="w-6 flex-none text-right font-mono text-xs text-text-2">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card title="Trust Score breakdown" sub="A signal counts only once an institution, employer or client has confirmed it.">
            <div className="grid grid-cols-1 gap-1.5">
              {Object.entries(TRUST_WEIGHTS).map(([signal, weight]) => (
                <div key={signal} className="flex items-center justify-between rounded-lg border border-border px-3 py-1.5 text-xs">
                  <span className="text-text-1">{signal.replace(/_/g, ' ')}</span>
                  <span className="font-mono text-text-2">{trust.signals.filter((x) => x.type === signal && x.verified).reduce((sum, x) => sum + x.weight, 0)} / {weight}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  )
}

const PIPELINE_LABEL: Record<string, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  shortlisted: 'Shortlisted',
  interview: 'Interview scheduled',
  offer: 'Offer',
  hired: 'Hired',
  rejected: 'Not progressed',
}

/** §23.2 organisation metrics for business and community organisations, computed from this organisation's own postings, applications, verification requests and staff. */
function BusinessAnalytics({ orgEmail }: { orgEmail: string }) {
  useJobsCacheVersion()
  useApplicationsCacheVersion()
  useVerificationVersion()
  useOrgStaffVersion()
  const jobs = listJobsByOrg(orgEmail)
  const apps = listApplicationsForOrg(orgEmail)
  const requests = listRequestsForIssuerEmail(orgEmail)
  const staff = listStaffFor(orgEmail).filter((m) => m.status === 'active')
  const decided = requests.filter((r) => r.status === 'verified' || r.status === 'rejected')
  const byStatus = new Map<string, number>()
  for (const a of apps) byStatus.set(a.status, (byStatus.get(a.status) ?? 0) + 1)

  return (
    <AppShell>
      <div className="mx-auto max-w-[820px] px-4 py-8 sm:px-6">
        <h1 className="mb-1 text-2xl font-bold tracking-tight text-text-0">Analytics</h1>
        <p className="mb-6 text-sm text-text-1">Computed from your organisation's own postings, applications, verification requests and staff. Nothing here is estimated.</p>

        <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Open postings" value={jobs.filter((j) => j.status === 'open').length} />
          <Stat label="Applications received" value={apps.length} />
          <Stat label="Verification requests" value={requests.length} sub={decided.length ? `${Math.round((decided.length / requests.length) * 100)}% decided` : undefined} />
          <Stat label="Active staff" value={staff.length} />
        </div>

        <section className="mb-8">
          <h2 className="mb-3 font-semibold text-text-0">Hiring pipeline</h2>
          {apps.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-surface-sunken p-6 text-center text-sm text-text-1">No applications yet. They appear here as people apply to your postings.</div>
          ) : (
            <div className="flex flex-col gap-2">
              {[...byStatus.entries()].map(([status, count]) => (
                <div key={status} className="flex items-center gap-3">
                  <span className="w-40 flex-none truncate text-sm text-text-0">{PIPELINE_LABEL[status] ?? status.replace(/_/g, ' ')}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-sunken">
                    <div className="h-full rounded-full bg-accent-solid" style={{ width: `${(count / apps.length) * 100}%` }} />
                  </div>
                  <span className="w-6 flex-none text-right font-mono text-xs text-text-2">{count}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-surface p-4">
          <h2 className="mb-2 font-semibold text-text-0">Posting performance</h2>
          {jobs.length === 0 ? (
            <p className="text-xs text-text-1">You haven't posted an opportunity yet.</p>
          ) : (
            jobs.map((j) => (
              <div key={j.id} className="flex items-center justify-between gap-3 border-b border-border py-2 text-sm last:border-0">
                <span className="min-w-0 truncate text-text-0">{j.title}</span>
                <span className="flex-none font-mono text-xs text-text-1">
                  {apps.filter((a) => a.jobId === j.id).length} application{apps.filter((a) => a.jobId === j.id).length === 1 ? '' : 's'} · {j.status}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    </AppShell>
  )
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3 text-center">
      <div className="font-mono text-xl font-semibold text-text-0">{value}</div>
      <div className="text-[11px] text-text-1">{label}</div>
      {sub && <div className="text-[10px] text-text-2">{sub}</div>}
    </div>
  )
}
