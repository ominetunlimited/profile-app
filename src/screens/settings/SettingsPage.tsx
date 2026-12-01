import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { useAccount } from '@/app/AccountContext'
import {
  AccessibilityTab,
  AiAssistantTab,
  CareerJourneyTab,
  CommerceTab,
  CvExportTab,
  DataRightsTab,
  LanguageTab,
  MentorshipTab,
  NotificationsTab,
  OrganisationTab,
  PremiumPlansTab,
  PrivacyTab,
  ProfileTab,
  SecurityTab,
} from './settingsTabs'

const SHARED_TABS = [
  ['profile', 'Profile', ProfileTab],
  ['privacy', 'Privacy & Visibility', PrivacyTab],
  ['notifications', 'Notifications', NotificationsTab],
  ['commerce', 'Commerce & Selling', CommerceTab],
  ['ai-assistant', 'AI Assistant', AiAssistantTab],
  ['security', 'Security', SecurityTab],
  ['language', 'Language & Region', LanguageTab],
  ['accessibility', 'Accessibility', AccessibilityTab],
  ['data-rights', 'Data Rights', DataRightsTab],
  ['premium', 'Premium Plans', PremiumPlansTab],
] as const

// §25's own tabs — CV/Portfolio, career stage, and mentorship are individual
// concepts with no organisation equivalent (an org has no CV, no personal
// career stage, no mentor capacity). §25.2 explicitly calls the organisation
// side "parallel structure", not this set plus one bolted-on extra tab —
// previously an org account saw all three of these anyway.
const INDIVIDUAL_ONLY_TABS = [
  ['cv-export', 'CV & Export', CvExportTab],
  ['career-journey', 'Career Journey', CareerJourneyTab],
  ['mentorship', 'Mentorship', MentorshipTab],
] as const

/** Left-nav grouping only; every tab key still resolves exactly as before. */
const GROUPS = [
  { label: 'Account', keys: ['profile', 'organisation', 'privacy', 'notifications', 'security'] },
  { label: 'Career', keys: ['cv-export', 'career-journey', 'mentorship', 'ai-assistant'] },
  { label: 'Money', keys: ['commerce', 'premium'] },
  { label: 'General', keys: ['language', 'accessibility', 'data-rights'] },
]

const ORG_EXTRA_TABS = [['organisation', 'Organisation', OrganisationTab]] as const

/** §25 Settings — the full SETTINGS_TABS structure, plus §25.2 for organisations. */
export function SettingsPage() {
  const { account } = useAccount()
  const [params, setParams] = useSearchParams()
  const tabs = account?.accountType === 'organisation' ? [...ORG_EXTRA_TABS, ...SHARED_TABS] : [...SHARED_TABS, ...INDIVIDUAL_ONLY_TABS]
  const [active, setActive] = useState(params.get('tab') ?? tabs[0][0])

  const ActiveComponent = tabs.find((t) => t[0] === active)?.[2] ?? tabs[0][2]

  const choose = (key: string) => {
    setActive(key)
    setParams({ tab: key })
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-[1080px] px-4 pb-16 pt-6 sm:px-8">
        <header className="mb-6">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Account</div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-0 sm:text-[28px]">Settings &amp; Privacy</h1>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-text-1">You decide what is public, who can reach you and how your data is used.</p>
        </header>

        <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:hidden" role="tablist" aria-label="Settings sections">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={active === key}
              onClick={() => choose(key)}
              className={`shrink-0 whitespace-nowrap rounded-full border-[1.5px] px-4 py-2 text-[12.5px] font-semibold ${
                active === key ? 'border-accent bg-accent-soft text-accent' : 'border-border text-text-1'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-6 sm:grid-cols-[240px_minmax(0,1fr)] sm:items-start">
          <nav aria-label="Settings sections" className="hidden flex-col gap-3 rounded-2xl border border-border bg-surface p-3 shadow-sm sm:sticky sm:top-20 sm:flex">
            {GROUPS.map((g) => {
              const items = tabs.filter(([k]) => g.keys.includes(k))
              if (items.length === 0) return null
              return (
                <div key={g.label}>
                  <div className="mb-1 px-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-text-2">{g.label}</div>
                  {items.map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => choose(key)}
                      aria-current={active === key ? 'page' : undefined}
                      className={`relative flex min-h-[40px] w-full items-center rounded-xl px-3 py-2 text-left text-[13.5px] transition-colors ${
                        active === key ? 'bg-accent-solid font-semibold text-white shadow-sm' : 'text-text-1 hover:bg-surface-sunken hover:text-text-0'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )
            })}
          </nav>
          <div className="flex min-w-0 flex-col gap-4">
            <ActiveComponent />
          </div>
        </div>
      </div>
    </AppShell>
  )
}
