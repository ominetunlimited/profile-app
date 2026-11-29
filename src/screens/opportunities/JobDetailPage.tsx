import { Link, useParams } from 'react-router-dom'
import { UserAvatar } from '@/shared/ui/UserAvatar'
import { AppShell } from '@/shared/ui/AppShell'
import { useAccount } from '@/app/AccountContext'
import { ownerKey } from '@/app/activityStore'
import { getJobById, orgDisplayName, useJobsCacheVersion } from '@/app/jobStore'
import { myApplicationFor, useApplicationsCacheVersion } from '@/app/applicationStore'
import { findAccountByEmail } from '@/app/demoAccountStore'
import { computeTrustScore } from '@/app/trustScore'
import { TrustScoreRing } from '@/shared/ui/TrustScoreRing'
import { ActionBar } from '@/shared/ui/ActionBar'
import { matchTone } from '@/shared/ui/JobCard'
import { matchJob, recordedSkills } from '@/app/opportunityMatch'
import { useActivitiesCacheVersion } from '@/app/activityStore'

/**
 * §6 Job Adverts and Apply With PROFILE — a real detail page, not just the
 * advertiser's profile (§6's explicit "do not merely open the advertiser's
 * profile" rule).
 */
export function JobDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { account } = useAccount()
  useJobsCacheVersion()
  useApplicationsCacheVersion()
  useActivitiesCacheVersion()
  const job = id ? getJobById(id) : undefined

  if (!job) {
    return (
      <AppShell>
        <div className="mx-auto flex min-h-[40vh] max-w-lg flex-col items-center justify-center gap-2 px-4 text-center">
          <h1 className="text-lg font-semibold text-text-0">Job not found</h1>
          <p className="text-sm text-text-1">This listing doesn't exist on this browser, or has closed.</p>
          <Link to="/opportunities" className="mt-2 text-sm font-semibold text-accent">
            Back to Opportunity Hub
          </Link>
        </div>
      </AppShell>
    )
  }

  const org = findAccountByEmail(job.orgEmail)
  const orgUsername = org && 'username' in org ? org.username : undefined
  const orgTrust = computeTrustScore(org ?? null)
  const isIndividualViewer = account?.accountType === 'individual'
  const match = isIndividualViewer && job.requiredSkills.length > 0 ? matchJob(recordedSkills(ownerKey(account)), job) : null
  const existingApplication = isIndividualViewer ? myApplicationFor(job.id, ownerKey(account)) : undefined

  const have = new Set((match?.matched ?? []).map((x) => x.toLowerCase()))
  const applyPanel = isIndividualViewer ? (
    existingApplication ? (
      <div className="rounded-xl border border-success bg-success-soft p-4 text-sm text-text-0">
        <span className="font-bold text-success">✓ Applied</span> on {new Date(existingApplication.submittedAt).toLocaleDateString()}. Status: <span className="font-semibold capitalize">{existingApplication.status.replace(/_/g, ' ')}</span>
        <Link to="/applications" className="mt-2 block font-semibold text-accent">Track your applications →</Link>
      </div>
    ) : (
      <Link to={`/apply/${job.id}`} className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-accent-solid px-5 text-sm font-bold text-white no-underline">Apply with PROFILE</Link>
    )
  ) : (
    <p className="text-sm text-text-1">Sign in with an individual account to apply.</p>
  )

  return (
    <AppShell>
      <div className="mx-auto max-w-[1080px] px-4 py-6 sm:px-6 lg:py-8">
        <Link to="/opportunities" className="mb-4 inline-flex items-center gap-1 text-[13px] font-semibold text-text-1 no-underline hover:text-accent">← Back to opportunities</Link>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="min-w-0 space-y-5">
            <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex items-center gap-3">
                <UserAvatar ownerEmail={job.orgEmail} name={orgDisplayName(job.orgEmail)} size={48} />
                <div className="min-w-0 flex-1">
                  {orgUsername ? (
                    <Link to={`/profile/${orgUsername}`} className="block truncate text-sm font-bold text-text-0 no-underline hover:text-accent">{orgDisplayName(job.orgEmail)}</Link>
                  ) : (
                    <span className="block truncate text-sm font-bold text-text-0">{orgDisplayName(job.orgEmail)}</span>
                  )}
                  <div className="text-xs text-text-2">{job.location}</div>
                </div>
                <TrustScoreRing trust={orgTrust} size={44} />
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="text-[22px] font-extrabold leading-tight tracking-tight text-text-0 sm:text-[26px]">{job.title}</h1>
                {match && match.pct !== null && <span className={`flex-none rounded-full px-3 py-1 font-mono text-sm font-bold ${matchTone(match.pct)}`}>{match.pct}% match</span>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-lg bg-surface-sunken px-2.5 py-1 font-medium capitalize text-text-1">{job.workType.replace('_', ' ')}</span>
                {job.salaryRange && <span className="rounded-lg bg-surface-sunken px-2.5 py-1 font-semibold text-text-0">{job.salaryRange}</span>}
                {job.closingDate && <span className="rounded-lg bg-surface-sunken px-2.5 py-1 text-text-1">Closes {new Date(job.closingDate).toLocaleDateString()}</span>}
              </div>
              <div className="mt-3 border-t border-border">
                <ActionBar target={{ type: 'job', id: job.id }} viewerEmail={ownerKey(account)} viewerAccount={account} authorEmail={job.orgEmail} />
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
              <h2 className="mb-2 text-base font-bold text-text-0">About the role</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-text-1">{job.description}</p>
              {job.requiredSkills.length > 0 && (
                <>
                  <h3 className="mb-2 mt-5 text-[13px] font-bold text-text-0">Skills required</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {job.requiredSkills.map((sk) => (
                      <span key={sk} className={`rounded-full px-3 py-1 text-xs font-semibold ${have.has(sk.toLowerCase()) ? 'bg-success-soft text-success' : 'bg-surface-sunken text-text-1'}`}>{have.has(sk.toLowerCase()) ? '✓ ' : ''}{sk}</span>
                    ))}
                  </div>
                </>
              )}
            </section>

            {match && (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
                  <h2 className="mb-2 text-sm font-bold text-text-0">Why this matches</h2>
                  {match.matched.length === 0 ? (
                    <p className="text-[13px] text-text-1">None of your recorded skills are listed for this role yet.</p>
                  ) : (
                    match.matched.map((sk) => (
                      <div key={sk} className="flex gap-2 py-1.5 text-[13px] leading-normal text-text-0"><span className="font-bold text-success">✓</span><span>You have recorded work demonstrating {sk}.</span></div>
                    ))
                  )}
                </section>
                {match.missing.length > 0 && (
                  <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
                    <h2 className="mb-2 text-sm font-bold text-text-0">What's missing</h2>
                    {match.missing.map((sk) => (
                      <div key={sk} className="flex gap-2 py-1.5 text-[13px] leading-normal text-text-1"><span className="font-bold text-text-2">–</span><span>No recorded work yet shows {sk}.</span></div>
                    ))}
                  </section>
                )}
              </div>
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-20">
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
              <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-text-2">Apply</div>
              {applyPanel}
              <p className="mt-3 text-xs leading-relaxed text-text-1">Your verified PROFILE is submitted. No CV upload needed.</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5 text-xs leading-relaxed text-text-1 shadow-sm">
              Match is computed from the skills on your recorded work against this listing's required skills, never from followers or profile views.
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  )
}
