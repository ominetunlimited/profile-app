import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAccount } from '@/app/AccountContext'
import { ownerKey, useActivitiesCacheVersion } from '@/app/activityStore'
import { buildPortfolioData } from '@/app/portfolioData'
import { getOrgPortfolioConfig, saveOrgPortfolioConfig, ORG_PORTFOLIO_SECTIONS, type OrgPortfolioSection, useOrgPortfolioVersion } from '@/app/organisationPortfolioStore'
import { ScaledPreview } from '../studio/ScaledPreview'
import { StudioShell, TemplateRail } from '../studio/StudioShell'
import { PORTFOLIO_TEMPLATES } from './portfolioTemplates'
import { PortfolioGallery } from './PortfolioGallery'

/** §47.6 Portfolio: the complete archive (Gallery) plus the showcase layouts. §15.4: always visible, no visibility toggle. */
export function PortfolioTemplatesPage() {
  const { template } = useParams<{ template: string }>()
  const navigate = useNavigate()
  const { account } = useAccount()
  useActivitiesCacheVersion()
  const pf = buildPortfolioData(account)
  const isOrg = account?.accountType === 'organisation'
  const owner = account ? ownerKey(account) : ''
  useOrgPortfolioVersion()
  const orgConfig = owner ? getOrgPortfolioConfig(owner) : null
  const [view, setView] = useState<'gallery' | 'layouts'>('gallery')

  const available = isOrg ? PORTFOLIO_TEMPLATES.filter((t) => t.id === 'organisation-company-showcase') : PORTFOLIO_TEMPLATES.filter((t) => t.id !== 'organisation-company-showcase')
  const found = available.findIndex((t) => t.id === template)
  const [index, setIndex] = useState(found === -1 ? 0 : found)
  const active = available[index] ?? available[0]

  function toggleSection(section: OrgPortfolioSection) {
    if (!owner || !orgConfig) return
    saveOrgPortfolioConfig(owner, { enabledSections: { ...orgConfig.enabledSections, [section]: !orgConfig.enabledSections[section] } })
  }

  return (
    <StudioShell
      active="portfolio"
      title={isOrg ? 'Your showcase' : 'Your portfolio'}
      subtitle="Every piece of recorded work, with its evidence. Always visible to anyone who can view your profile. Control what appears by choosing what you record."
      actions={
        <Link to="/profile/me?tab=cv-portfolio" className="inline-flex min-h-[40px] items-center rounded-lg border border-border bg-surface px-3.5 text-[13px] font-semibold text-text-0 no-underline hover:bg-surface-sunken">
          View on profile
        </Link>
      }
    >
      <div role="tablist" aria-label="Portfolio view" className="mb-6 flex gap-6 border-b border-border">
        {([['gallery', 'Gallery'], ['layouts', 'Showcase layout']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`-mb-px border-b-2 pb-2.5 text-sm font-semibold transition-colors ${view === k ? 'border-accent text-accent' : 'border-transparent text-text-1 hover:text-text-0'}`}>
            {label}
          </button>
        ))}
      </div>

      {view === 'gallery' && <PortfolioGallery items={pf.items} />}

      {view === 'layouts' && (
        <>
          {isOrg && orgConfig && (
            <div className="mb-6 rounded-2xl border border-border bg-surface p-5">
              <div className="mb-1 text-sm font-bold text-text-0">Sections shown</div>
              <p className="mb-3 text-xs text-text-1">Choose which sections appear on your Showcase. Header and Footer are structural and can't be hidden.</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ORG_PORTFOLIO_SECTIONS.filter((s) => !s.structural).map((s) => (
                  <label key={s.value} className="flex items-center gap-2 text-xs text-text-0">
                    <input type="checkbox" checked={orgConfig.enabledSections[s.value]} onChange={() => toggleSection(s.value)} />
                    {s.label}
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className={`grid grid-cols-1 gap-6 ${available.length > 1 ? 'lg:grid-cols-[210px_minmax(0,1fr)]' : ''}`}>
            {available.length > 1 && (
              <TemplateRail
                items={available}
                activeId={active.id}
                onPick={(t, i) => {
                  setIndex(i)
                  navigate(`/career/portfolio/${t.id}`, { replace: true })
                }}
                renderThumb={(t) => (
                  <ScaledPreview maxHeight={150} naturalWidth={900}>
                    <t.Component pf={pf} config={orgConfig ?? undefined} />
                  </ScaledPreview>
                )}
              />
            )}
            <section className="min-w-0" aria-label="Preview">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-text-0">{active.label}</h2>
                <span className="text-xs text-text-1">{active.description}</span>
              </div>
              <div className="rounded-3xl bg-surface-sunken p-3 sm:p-6">
                <div className="mx-auto overflow-hidden rounded-lg bg-white shadow-xl ring-1 ring-black/5">
                  <ScaledPreview naturalWidth={900}>
                    <active.Component pf={pf} config={orgConfig ?? undefined} />
                  </ScaledPreview>
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </StudioShell>
  )
}
