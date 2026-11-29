import { Link } from 'react-router-dom'
import type { Account } from '@/app/accountTypes'
import { orgDisplayName, type JobListing } from '@/app/jobStore'
import type { JobMatch } from '@/app/opportunityMatch'
import { ActionBar } from './ActionBar'
import { UserAvatar } from './UserAvatar'

/** Match tone by band: evidence-based, so colour only reinforces the number, never replaces it. */
export function matchTone(pct: number): string {
  if (pct >= 80) return 'bg-success-soft text-success'
  if (pct >= 50) return 'bg-accent-soft text-accent'
  return 'bg-surface-sunken text-text-1'
}

/** One job card for every surface (Opportunity Hub, reposts, Saved). The
 * title area links to the detail page; the social actions sit below it, not
 * inside the link (no nested interactive elements). `match` (optional) marks
 * which required skills the viewer already has recorded evidence for. */
export function JobCard({ job, viewerAccount, viewerEmail, matchPct, match }: { job: JobListing; viewerAccount: Account | null; viewerEmail: string; matchPct?: number | null; match?: JobMatch | null }) {
  const pct = typeof matchPct === 'number' ? matchPct : match?.pct
  const have = new Set((match?.matched ?? []).map((s) => s.toLowerCase()))
  const org = orgDisplayName(job.orgEmail)
  return (
    <article className="ds-card-hover rounded-2xl border border-border bg-surface p-4 shadow-sm hover:border-accent sm:p-5">
      <Link to={`/job/${job.id}`} className="block no-underline">
        <div className="flex items-start gap-3.5">
          <UserAvatar ownerEmail={job.orgEmail} name={org} size={44} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
              <h3 className="flex flex-wrap items-center gap-2 text-[15.5px] font-bold leading-snug text-text-0">
                {job.title}
                {job.status === 'closed' && <span className="rounded-full border border-warning px-2 py-0.5 text-[10.5px] font-semibold text-warning">Closed</span>}
              </h3>
              {typeof pct === 'number' && <span className={`flex-none rounded-full px-2.5 py-1 font-mono text-xs font-bold ${matchTone(pct)}`}>{pct}% match</span>}
            </div>
            <p className="mt-0.5 text-[13px] text-text-1">{org}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-2">
              <span>{job.location}</span>
              <span className="rounded-md bg-surface-sunken px-2 py-0.5 font-medium capitalize text-text-1">{job.workType.replace('_', ' ')}</span>
              {job.salaryRange && <span className="font-semibold text-text-1">{job.salaryRange}</span>}
              {job.closingDate && <span>Closes {new Date(job.closingDate).toLocaleDateString()}</span>}
            </div>
          </div>
        </div>
        <p className="mb-3 mt-3 line-clamp-2 text-[13.5px] leading-relaxed text-text-1">{job.description}</p>
        {job.requiredSkills.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {job.requiredSkills.slice(0, 6).map((s) => {
              const has = have.has(s.toLowerCase())
              return (
                <span key={s} className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${has ? 'bg-success-soft text-success' : 'bg-surface-sunken text-text-1'}`}>
                  {has && <span aria-label="You have this skill">✓ </span>}{s}
                </span>
              )
            })}
          </div>
        )}
      </Link>
      <div>
        <ActionBar target={{ type: 'job', id: job.id }} viewerEmail={viewerEmail} viewerAccount={viewerAccount} authorEmail={job.orgEmail} />
      </div>
    </article>
  )
}
