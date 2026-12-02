import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { useAccount } from '@/app/AccountContext'
import { useActivitiesCacheVersion } from '@/app/activityStore'
import { useVerificationVersion } from '@/app/verificationRequestStore'
import { useJobsCacheVersion } from '@/app/jobStore'
import { CopilotCard, StatTiles, TopMatchesCard, TrustProfileCard, useOverview, VerificationCard, WhoViewedCard } from './OverviewWidgets'

/**
 * Your overview: Trust Profile, Verification Status, Top Matches, Who viewed
 * your profile and Copilot. These used to sit under the Home feed, which is
 * endless, so on a phone they were effectively unreachable. They now live here,
 * one tap from the avatar menu, and each has an anchor (#trust, #verification,
 * #matches, #viewers, #copilot) the menu links straight to.
 */
export function MePage() {
  const { account } = useAccount()
  useActivitiesCacheVersion()
  useVerificationVersion()
  useJobsCacheVersion()
  const overview = useOverview(account)
  const { hash } = useLocation()
  const isIndividual = account?.accountType === 'individual'

  useEffect(() => {
    if (!hash) return
    const el = document.getElementById(hash.slice(1))
    if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }, [hash])

  return (
    <AppShell>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6 pb-24 lg:pb-8">
        <header>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Your account</div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight text-text-0">Your overview</h1>
          <p className="mt-1 max-w-[60ch] text-sm text-text-1">Where your evidence, verification and matches stand. Built from your real records, never from attention.</p>
        </header>
        {isIndividual && <StatTiles o={overview} />}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-4">
            <TrustProfileCard o={overview} />
            <VerificationCard o={overview} />
          </div>
          {isIndividual && (
            <div className="space-y-4">
              <TopMatchesCard o={overview} />
              <WhoViewedCard o={overview} />
              <CopilotCard o={overview} />
            </div>
          )}
        </div>
      </div>
    </AppShell>
  )
}
