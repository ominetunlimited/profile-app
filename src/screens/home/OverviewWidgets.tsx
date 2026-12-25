import { InfoViews, InfoVerified, InfoOpportunity, InfoScore } from '@/shared/ui/ominet/navIcons'
import { Link } from 'react-router-dom'
import { IconBriefcase, IconCheck, IconChevronRight, IconSearch, IconTrendingUp, IconWarning } from '@/shared/ui/icons'
import { listActivities, ownerKey } from '@/app/activityStore'
import { computeTrustScore } from '@/app/trustScore'
import { listVerificationRequests } from '@/app/verificationRequestStore'
import { listOpenJobs, orgDisplayName } from '@/app/jobStore'
import type { Account } from '@/app/accountTypes'

/** Real, derived overview data for the signed-in account. Shared by Home (desktop sidebar),
 *  the /me overview page and the avatar menu, so nothing is computed or shown twice differently. */
export function useOverview(account: Account | null) {
  const owner = ownerKey(account)
  const myActivities = listActivities(owner)
  const distinctSkills = Array.from(new Set(myActivities.flatMap((a) => a.skills.map((s) => s.trim()).filter(Boolean))))
  const trust = computeTrustScore(account)
  const verifications = listVerificationRequests(owner)
  const verifiedCount = verifications.filter((v) => v.status === 'verified').length
  const identityConfirmed = verifications.some((v) => v.moduleKey === 'identity' && v.status === 'verified')
  const verificationCoveragePct = verifications.length > 0 ? Math.round((verifiedCount / verifications.length) * 100) : 0
  const health = [
    { label: 'Identity confirmed', value: identityConfirmed ? 'Yes' : 'No', pct: identityConfirmed ? 100 : 10, tone: identityConfirmed ? 'bg-success' : 'bg-warning' },
    { label: 'Evidence depth', value: `${myActivities.length} record${myActivities.length === 1 ? '' : 's'}`, pct: Math.max(2, Math.min(100, myActivities.length * 8)), tone: 'bg-accent' },
    { label: 'Verification coverage', value: `${verificationCoveragePct}%`, pct: Math.max(2, verificationCoveragePct), tone: 'bg-trust' },
    { label: 'Skills mapped', value: `${distinctSkills.length}`, pct: Math.max(2, Math.min(100, distinctSkills.length * 5)), tone: 'bg-accent' },
  ]
  const matchedOpportunities = listOpenJobs()
    .map((job) => {
      const overlap = job.requiredSkills.filter((req) => distinctSkills.some((s) => s.toLowerCase() === req.toLowerCase()))
      const matchPct = job.requiredSkills.length > 0 ? Math.round((overlap.length / job.requiredSkills.length) * 100) : 0
      return { job, matchPct, overlap }
    })
    .filter((m) => m.matchPct > 0)
    .sort((a, b) => b.matchPct - a.matchPct)
  return { trust, health, verifications, verifiedCount, matchedOpportunities, matchedTop: matchedOpportunities.slice(0, 3) }
}
export type Overview = ReturnType<typeof useOverview>

export function StatTiles({ o, className = '' }: { o: Overview; className?: string }) {
  const { trust, verifiedCount, matchedOpportunities } = o
  return (
      <div className={`grid grid-cols-2 gap-3 lg:grid-cols-4 ${className}`}>
        {[
          { label: 'Profile views', value: '—', note: 'By verifiers only', Icon: InfoViews, tone: 'bg-surface-secondary text-accent' },
          { label: 'Verified records', value: String(verifiedCount), note: 'Confirmed by an issuer', Icon: InfoVerified, tone: 'bg-trust-soft text-trust' },
          { label: 'Opportunities', value: String(matchedOpportunities.length), note: 'Matched to your skills', Icon: InfoOpportunity, tone: 'bg-gold-soft text-gold' },
          { label: 'Trust Score', value: trust.total > 0 ? String(trust.total) : '—', note: trust.total > 0 ? `${trust.tier.label} tier` : 'Starts at your first verified record', Icon: InfoScore, tone: 'bg-surface-secondary text-accent' },
        ].map(({ label, value, note, Icon, tone }) => (
          <div key={label} className="rounded-2xl border border-border bg-surface p-4 shadow-sm transition hover:shadow-md">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`} aria-hidden>
              <Icon size={20} />
            </span>
            <div className="mt-3 font-heading text-2xl font-extrabold leading-none tracking-tight text-text-0">{value}</div>
            <div className="mt-1 text-xs font-semibold text-text-1">{label}</div>
            <div className="mt-0.5 text-[11px] text-text-2">{note}</div>
          </div>
        ))}
      </div>
  )
}

export function TrustProfileCard({ o }: { o: Overview }) {
  const { trust, health, verifications, verifiedCount, matchedTop } = o
  void trust; void health; void verifications; void verifiedCount; void matchedTop
  return (
    <div id="trust" className="scroll-mt-20 rounded-2xl border border-border bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-heading text-sm font-extrabold text-text-0">Trust Profile</h2>
        <Link to="/trust-passport" className="text-xs font-semibold text-accent">View Report</Link>
      </div>
      <div className="flex items-center gap-4">
        <div className="relative h-[84px] w-[84px] flex-none">
          <div className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(var(--accent) 0turn ${trust.total / 1000}turn, var(--surface-sunken) ${trust.total / 1000}turn 1turn)` }} />
          <div className="absolute inset-[8px] flex flex-col items-center justify-center rounded-full bg-surface">
            <span className="font-heading text-[22px] font-extrabold tabular-nums text-text-0">{trust.total > 0 ? trust.total : '—'}</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {health.map((h) => (
            <div key={h.label}>
              <div className="mb-0.5 flex justify-between gap-2 text-xs text-text-1">
                <span>{h.label}</span>
                <span className="font-mono">{h.value}</span>
              </div>
              <div className="h-1.5 rounded-full bg-surface-sunken"><div className={`h-1.5 rounded-full ${h.tone}`} style={{ width: `${h.pct}%` }} /></div>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-text-2">Measures evidence and verification depth. It is not a popularity score.</p>
    </div>
  )
}

export function VerificationCard({ o }: { o: Overview }) {
  const { trust, health, verifications, verifiedCount, matchedTop } = o
  void trust; void health; void verifications; void verifiedCount; void matchedTop
  return (
    <div id="verification" className="scroll-mt-20 rounded-2xl border border-border bg-surface p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-heading text-sm font-extrabold text-text-0">Verification Status</h2>
        <span className="rounded-full bg-surface-secondary px-2 py-0.5 text-[11px] font-semibold text-accent">{verifiedCount} of {verifications.length}</span>
      </div>
      {verifications.length === 0 ? (
        <p className="text-xs text-text-1">No verification requests yet. Verified records are what raise your Trust Score.</p>
      ) : (
        <div className="space-y-2.5">
          {verifications.slice(0, 5).map((v) => {
            const done = v.status === 'verified'
            const rejected = v.status === 'rejected'
            return (
              <div key={v.id} className="flex items-center gap-2.5">
                <span className={`flex h-5 w-5 flex-none items-center justify-center rounded-full ${done ? 'bg-accent-solid text-white' : rejected ? 'bg-surface-sunken text-text-2' : 'bg-warning-soft text-warning'}`}>
                  {done ? <IconCheck size={12} /> : <IconWarning size={11} />}
                </span>
                <span className="min-w-0 flex-1 text-xs leading-tight text-text-0">{v.moduleName}</span>
                {!done && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${rejected ? 'bg-surface-sunken text-text-1' : 'bg-warning-soft text-warning'}`}>{rejected ? 'Action' : 'Pending'}</span>}
              </div>
            )
          })}
        </div>
      )}
      <Link to="/trust-passport" className="mt-3 flex min-h-[38px] w-full items-center justify-center rounded-xl border border-border-strong text-[13px] font-semibold text-text-0 hover:bg-surface-sunken">
        {verifications.length === 0 ? 'Start verification' : 'Complete Verification'}
      </Link>
    </div>
  )
}

export function TopMatchesCard({ o }: { o: Overview }) {
  const { trust, health, verifications, verifiedCount, matchedTop } = o
  void trust; void health; void verifications; void verifiedCount; void matchedTop
  return (
    <div id="matches" className="scroll-mt-20 rounded-2xl border border-border bg-surface p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-heading text-sm font-extrabold text-text-0">Top Matches</h2>
        <Link to="/opportunities" className="flex items-center gap-0.5 text-xs font-semibold text-accent">View all <IconChevronRight size={12} /></Link>
      </div>
      {matchedTop.length === 0 ? (
        <p className="text-xs text-text-1">No open listing overlaps your recorded skills yet. Tag skills on your records to see matches.</p>
      ) : (
        <div className="space-y-1">
          {matchedTop.map(({ job, matchPct }) => (
            <Link key={job.id} to={`/job/${job.id}`} className="group flex items-start gap-3 rounded-xl p-3 no-underline transition-colors hover:bg-surface-sunken">
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-surface-secondary text-accent" aria-hidden><IconBriefcase size={17} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold leading-tight text-text-0">{job.title}</span>
                <span className="mt-0.5 block text-xs text-text-1">{orgDisplayName(job.orgEmail)}</span>
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-surface-secondary px-2 py-0.5 text-[10.5px] font-semibold text-accent"><IconTrendingUp size={9} /> {matchPct}% match</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export function WhoViewedCard({ o }: { o: Overview }) {
  const { trust, health, verifications, verifiedCount, matchedTop } = o
  void trust; void health; void verifications; void verifiedCount; void matchedTop
  return (
    <div id="viewers" className="scroll-mt-20 rounded-2xl p-5 text-white" style={{ background: 'linear-gradient(135deg, var(--profile-royal), var(--profile-bright-blue))' }}>
      <div className="mb-1 flex items-center gap-2 text-sm font-extrabold font-heading"><IconSearch size={16} /> Who viewed your profile</div>
      <p className="text-xs leading-relaxed text-white/75">Recruiters and institutions that opened your profile appear here. Never a vanity count.</p>
      <Link to="/notifications" className="mt-3 flex w-full items-center justify-center rounded-xl bg-[var(--profile-gold)] py-2 text-xs font-bold text-[#111111] hover:opacity-90">See who viewed</Link>
    </div>
  )
}

export function CopilotCard({ o }: { o: Overview }) {
  const { trust, health, verifications, verifiedCount, matchedTop } = o
  void trust; void health; void verifications; void verifiedCount; void matchedTop
  return (
    <Link id="copilot" to="/career/advisor" className="scroll-mt-20 block rounded-2xl border border-border bg-trust-soft p-5 no-underline">
      <div className="mb-1.5 font-mono text-[10px] font-semibold tracking-widest text-trust">COPILOT</div>
      <p className="mb-3 text-[12.5px] leading-relaxed text-text-0">Ask PROFILE Advisor where your recorded evidence stands against a role you are targeting, grounded in your real records.</p>
      <span className="inline-flex h-8 items-center rounded-lg bg-accent-solid px-3 text-xs font-semibold text-white">Ask Advisor</span>
    </Link>
  )
}
