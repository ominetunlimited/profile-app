import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { UserAvatar } from '@/shared/ui/UserAvatar'
import { useAccount } from '@/app/AccountContext'
import { ownerKey } from '@/app/activityStore'
import { listApplicationsFor, onApplicationsChange, withdrawApplication, type Application, type ApplicationStatus } from '@/app/applicationStore'
import { getJobById, orgDisplayName, useJobsCacheVersion } from '@/app/jobStore'

/** Figma ApplicationTracking stages. Our finer statuses fold into them: received/under review sit in "Applied". */
const STEPS = ['Applied', 'Shortlisted', 'Interview', 'Offer'] as const
const STEP_OF: Record<ApplicationStatus, number> = { submitted: 0, received: 0, under_review: 0, shortlisted: 1, interview: 2, offer: 3, rejected: -1, withdrawn: -1 }
const STATUS_LABEL: Record<ApplicationStatus, string> = { submitted: 'Submitted', received: 'Received', under_review: 'Under review', shortlisted: 'Shortlisted', interview: 'Interview', offer: 'Offer received', rejected: 'Not selected', withdrawn: 'Withdrawn' }
const STATUS_PILL: Record<ApplicationStatus, string> = {
  submitted: 'bg-surface-sunken text-text-1', received: 'bg-surface-sunken text-text-1', under_review: 'bg-warning-soft text-warning',
  shortlisted: 'bg-accent-soft text-accent', interview: 'bg-accent-soft text-accent', offer: 'bg-success-soft text-success',
  rejected: 'bg-danger-soft text-danger', withdrawn: 'bg-surface-sunken text-text-2',
}

/** §6.4 Application tracking: the place an applicant returns to instead of remembering where they applied. */
export function ApplicationsPage() {
  const { account } = useAccount()
  const owner = ownerKey(account)
  useJobsCacheVersion()
  const [applications, setApplications] = useState(() => listApplicationsFor(owner))
  const [view, setView] = useState<'active' | 'closed'>('active')
  // The applications cache loads async and receives Realtime status changes from the org.
  useEffect(() => onApplicationsChange(() => setApplications(listApplicationsFor(owner))), [owner])

  const closed = (a: Application) => a.status === 'rejected' || a.status === 'withdrawn'
  const active = applications.filter((a) => !closed(a))
  const shown = view === 'active' ? active : applications.filter(closed)
  const count = (st: ApplicationStatus[]) => applications.filter((a) => st.includes(a.status)).length
  const tiles = [
    { label: 'Active', n: active.length },
    { label: 'Shortlisted', n: count(['shortlisted']) },
    { label: 'Interviews', n: count(['interview']) },
    { label: 'Offers', n: count(['offer']) },
  ]

  return (
    <AppShell>
      <div className="mx-auto max-w-[1000px] px-4 pb-16 pt-6 sm:px-6 lg:pt-8">
        <header className="mb-6">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Opportunity</div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-0 sm:text-[28px]">Applications</h1>
          <p className="mt-1 text-sm text-text-1">Every job you applied to with PROFILE, with its real status.</p>
        </header>

        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-2xl border border-border bg-surface p-4">
              <div className="text-2xl font-extrabold text-text-0">{t.n}</div>
              <div className="text-xs font-medium text-text-1">{t.label}</div>
            </div>
          ))}
        </div>

        <div role="tablist" aria-label="Applications" className="mb-4 inline-flex rounded-xl border border-border bg-surface p-1">
          {(['active', 'closed'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`rounded-lg px-4 py-1.5 text-[13px] font-semibold capitalize ${view === k ? 'bg-accent-solid text-white' : 'text-text-1'}`}>{k}</button>
          ))}
        </div>

        {shown.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border-strong bg-surface p-12 text-center">
            <p className="text-sm font-bold text-text-0">{applications.length === 0 ? 'No applications yet' : `No ${view} applications`}</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-text-1">{applications.length === 0 ? 'Apply with your verified PROFILE and it shows up here, with every status change.' : 'Nothing to show here right now.'}</p>
            {applications.length === 0 && <Link to="/opportunities" className="mt-4 inline-flex min-h-[40px] items-center rounded-xl bg-accent-solid px-4 text-[13px] font-semibold text-white no-underline">Browse opportunities</Link>}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {shown.map((a) => {
              const job = getJobById(a.jobId)
              const org = job ? orgDisplayName(job.orgEmail) : ''
              const step = STEP_OF[a.status]
              return (
                <article key={a.id} className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
                  <div className="flex items-start gap-3.5">
                    <UserAvatar ownerEmail={job?.orgEmail ?? a.orgEmail} name={org || 'Organisation'} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <Link to={`/job/${a.jobId}`} className="text-[15.5px] font-bold text-text-0 no-underline hover:text-accent">{job?.title ?? 'Listing removed'}</Link>
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_PILL[a.status]}`}>{STATUS_LABEL[a.status]}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-text-2">{org}{org && ' · '}Applied {new Date(a.submittedAt).toLocaleDateString()}</p>
                    </div>
                  </div>

                  {step >= 0 && (
                    <ol className="mt-4 grid grid-cols-4 gap-1.5" aria-label="Application progress">
                      {STEPS.map((label, i) => (
                        <li key={label} className="min-w-0">
                          <div className={`h-1.5 rounded-full ${i <= step ? 'bg-accent-solid' : 'bg-surface-sunken'}`} />
                          <div className={`mt-1.5 truncate text-[11px] ${i === step ? 'font-bold text-text-0' : i < step ? 'text-text-1' : 'text-text-2'}`}>{label}</div>
                        </li>
                      ))}
                    </ol>
                  )}

                  {a.interviewSlot && <div className="mt-3 inline-flex rounded-lg bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent">Interview: {a.interviewSlot}</div>}

                  {!closed(a) && a.status !== 'offer' && (
                    <div className="mt-3 flex justify-end border-t border-border pt-3">
                      <button onClick={async () => { if (window.confirm('Withdraw this application?')) { await withdrawApplication(a.id, owner); setApplications(listApplicationsFor(owner)) } }} className="text-xs font-semibold text-danger">Withdraw application</button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>
    </AppShell>
  )
}
