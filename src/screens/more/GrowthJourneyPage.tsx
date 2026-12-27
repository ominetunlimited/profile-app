import { Link } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { IconCheck } from '@/shared/ui/icons'
import { useAccount } from '@/app/AccountContext'
import { listActivities, ownerKey, useActivitiesCacheVersion } from '@/app/activityStore'
import { listVerificationRequests, useVerificationVersion } from '@/app/verificationRequestStore'
import { referencesAboutMe, useReferencesVersion } from '@/app/referenceStore'
import { listApplicationsFor, useApplicationsCacheVersion } from '@/app/applicationStore'
import { listItemsForOwner, useStoreItemsVersion } from '@/app/storeItemStore'
import { getJourneySetup } from '@/app/demoAccountStore'
import { useAccountsCacheVersion } from '@/app/demoAccountStore'
import { CAREER_STAGE_LABELS } from '@/screens/auth/accountCreationTypes'
import { buildTimeline, checklistFor, type JourneyData } from '@/app/growthJourney'

const KIND_LABEL: Record<string, string> = { work: 'Work', verification: 'Verification', reference: 'Reference', application: 'Opportunity', store: 'Store' }

/** §50.9.6 / §50.9.10a Professional Growth Journey: the checklist for where you are, and your record over time. */
export function GrowthJourneyPage() {
  const { account } = useAccount()
  useActivitiesCacheVersion(); useVerificationVersion(); useReferencesVersion(); useApplicationsCacheVersion(); useStoreItemsVersion(); useAccountsCacheVersion()

  if (!account || account.accountType !== 'individual') {
    return (
      <AppShell>
        <div className="mx-auto max-w-lg px-4 py-16 text-center text-sm text-text-1"><h1 className="font-sans font-normal">The Professional Growth Journey is available to individual accounts.</h1></div>
      </AppShell>
    )
  }
  const email = ownerKey(account)
  const data: JourneyData = {
    activities: listActivities(email),
    verifications: listVerificationRequests(email),
    references: referencesAboutMe(email),
    applications: listApplicationsFor(email),
    storeItems: listItemsForOwner(email),
  }
  const { journeyStage } = getJourneySetup(email)
  const checklist = journeyStage ? checklistFor(journeyStage, data) : null
  const timeline = buildTimeline(data)
  const done = checklist?.items.filter((i) => i.done).length ?? 0

  return (
    <AppShell>
      <div className="mx-auto max-w-[760px] px-4 py-6 sm:px-6 sm:py-8">
        <nav aria-label="Breadcrumb" className="mb-3 text-xs text-text-1">
          <Link to="/career-growth" className="font-semibold text-accent">Career Growth</Link> <span aria-hidden>/</span> Growth Journey
        </nav>
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-text-0">Professional Growth Journey</h1>
        <p className="mt-1 text-sm text-text-1">
          {account.careerStage ? <>You are on the path of a <span className="font-semibold text-text-0">{CAREER_STAGE_LABELS[account.careerStage].toLowerCase()}</span>. </> : null}
          What you record becomes evidence, evidence gets verified, and verified work opens opportunity.
        </p>

        {checklist ? (
          <section className="mt-6 rounded-2xl border border-border bg-surface p-4 sm:p-5" aria-labelledby="jc">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="jc" className="text-base font-bold text-text-0">{checklist.heading}</h2>
              <span className="text-xs font-semibold text-text-1">{done} of {checklist.items.length} done</span>
            </div>
            <p className="mb-3 text-[13px] text-text-1">{checklist.stage}. {checklist.prompt}</p>
            <ul className="flex flex-col gap-2">
              {checklist.items.map((i) => (
                <li key={i.id}>
                  <Link to={i.to} className="flex items-center gap-3 rounded-xl border border-border bg-surface-sunken px-3.5 py-3 hover:border-border-strong">
                    <span aria-hidden className={`flex h-6 w-6 flex-none items-center justify-center rounded-full ${i.done ? 'bg-success-soft text-success' : 'border border-border-strong text-transparent'}`}><IconCheck size={14} /></span>
                    <span className={`flex-1 text-sm ${i.done ? 'text-text-1 line-through' : 'font-semibold text-text-0'}`}>{i.label}</span>
                    <span className="sr-only">{i.done ? 'Done' : 'Not done yet'}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-text-2">Items tick themselves when your records show it. This is your own progress, not a comparison with anyone.</p>
          </section>
        ) : (
          <section className="mt-6 rounded-2xl border border-dashed border-border-strong bg-surface p-5 text-center">
            <h2 className="text-base font-bold text-text-0">Tell us where you are</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-text-1">Set your career stage and journey stage and we will show the next steps that fit you.</p>
            <Link to="/settings?tab=career-journey" className="mt-3 inline-flex h-10 items-center rounded-lg bg-accent-solid px-4 text-sm font-semibold text-white">Set my journey</Link>
          </section>
        )}

        <section className="mt-8" aria-labelledby="tl">
          <h2 id="tl" className="mb-3 text-base font-bold text-text-0">Your record over time</h2>
          {timeline.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-6 text-center text-sm text-text-1">
              Nothing recorded yet. Record your first piece of work and it starts your timeline.
              <div className="mt-3"><Link to="/home" className="font-semibold text-accent">Record work</Link></div>
            </div>
          ) : (
            <ol className="relative flex flex-col gap-3 border-s border-border ps-5">
              {timeline.slice(0, 40).map((e) => (
                <li key={e.id} className="relative rounded-xl border border-border bg-surface px-4 py-3">
                  <span aria-hidden className="absolute -start-[26px] top-4 h-2.5 w-2.5 rounded-full bg-accent-solid" />
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-text-0">{e.title}</span>
                    <span className="flex-none text-[11px] text-text-2">{new Date(e.at).toLocaleDateString()}</span>
                  </div>
                  <div className="text-xs text-text-1"><span className="font-semibold">{KIND_LABEL[e.kind]}</span> · {e.detail}</div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </AppShell>
  )
}
