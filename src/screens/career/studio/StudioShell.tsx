import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '@/shared/ui/AppShell'
import { useAccount } from '@/app/AccountContext'
import { isCvEligible, isPortfolioEligible } from '@/app/accountTypes'

/** Shared frame for CV and Portfolio: one place, one switch, one visual language. */
export function StudioShell({ active, title, subtitle, actions, children }: { active: 'cv' | 'portfolio'; title: string; subtitle: string; actions?: ReactNode; children: ReactNode }) {
  const { account } = useAccount()
  const tabs = [
    account && isCvEligible(account) && { key: 'cv', label: 'CV', to: '/career/cv/executive' },
    account && isPortfolioEligible(account) && { key: 'portfolio', label: 'Portfolio', to: account.accountType === 'organisation' ? '/career/portfolio/organisation-company-showcase' : '/career/portfolio/consultant' },
  ].filter(Boolean) as { key: string; label: string; to: string }[]

  return (
    <AppShell>
      <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Career Studio</div>
            <h1 className="text-2xl font-extrabold tracking-tight text-text-0 sm:text-[28px]">{title}</h1>
            <p className="mt-1 max-w-xl text-sm text-text-1">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tabs.length > 1 && (
              <div role="tablist" aria-label="Document type" className="inline-flex rounded-xl border border-border bg-surface p-1">
                {tabs.map((t) => (
                  <Link key={t.key} to={t.to} role="tab" aria-selected={t.key === active} className={`rounded-lg px-4 py-1.5 text-[13px] font-semibold no-underline transition-colors ${t.key === active ? 'bg-accent-solid text-white shadow-sm' : 'text-text-1 hover:text-text-0'}`}>
                    {t.label}
                  </Link>
                ))}
              </div>
            )}
            {actions}
          </div>
        </div>
        {children}
      </div>
    </AppShell>
  )
}

/** Template rail: live, data-bound thumbnails. Vertical on desktop, a scroll strip on mobile. */
export function TemplateRail<T extends { id: string; label: string }>({ items, activeId, onPick, renderThumb }: { items: T[]; activeId: string; onPick: (item: T, index: number) => void; renderThumb: (item: T) => ReactNode }) {
  return (
    <nav aria-label="Templates" className="flex gap-3 overflow-x-auto pb-2 lg:max-h-[calc(100dvh-14rem)] lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:pb-0 lg:pe-1">
      {items.map((t, i) => {
        const on = t.id === activeId
        return (
          <button key={t.id} onClick={() => onPick(t, i)} aria-current={on ? 'true' : undefined} className={`group w-[150px] flex-none rounded-2xl border-2 bg-surface p-2 text-left transition-all lg:w-full ${on ? 'border-accent shadow-md' : 'border-border hover:border-border-strong'}`}>
            <div className="pointer-events-none overflow-hidden rounded-lg bg-white ring-1 ring-black/5" aria-hidden="true">{renderThumb(t)}</div>
            <div className="mt-2 flex items-center justify-between gap-2 px-0.5">
              <span className={`truncate text-xs font-semibold ${on ? 'text-accent' : 'text-text-0'}`}>{t.label}</span>
              <span className="flex-none font-mono text-[10px] text-text-2">{String(i + 1).padStart(2, '0')}</span>
            </div>
          </button>
        )
      })}
    </nav>
  )
}
