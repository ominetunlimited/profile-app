import { useEffect, useRef, type ComponentType } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useAccount } from '@/app/AccountContext'
import { ownerKey } from '@/app/activityStore'
import { UserAvatar } from '@/shared/ui/UserAvatar'
import { profileDrawerItems } from '@/app/navConfig'
import { useOverview } from '@/screens/home/OverviewWidgets'
import { IconBadgeCheck, IconBriefcase, IconChevronRight, IconClose, IconDocument, IconGear, IconMedal, IconPerson, IconSearch, IconZap, type IconProps } from './icons'

const ROW_ICON: Record<string, ComponentType<IconProps>> = {
  'my-profile': IconPerson,
  'edit-profile': IconGear,
  'my-cv': IconDocument,
  'my-portfolio': IconDocument,
}

/**
 * Avatar menu. One component, two presentations:
 *  - phones: a bottom sheet (thumb reach, no hunting for a tiny dropdown)
 *  - sm and up: a dropdown anchored under the avatar
 * Order follows common practice: who you are first, your own pages next, the
 * insight shortcuts that used to be buried under the endless feed after that,
 * and the destructive action (Sign out) alone at the very bottom, away from
 * the frequent taps, so it is never hit by accident.
 * Rendered through a portal because the sticky header uses backdrop-filter,
 * which would otherwise trap a fixed-position sheet inside the header.
 */
export function AccountMenu({ onClose, onSignOut, displayName }: { onClose: () => void; onSignOut: () => void; displayName: string }) {
  const { account, staffRole } = useAccount()
  const overview = useOverview(account)
  const owner = account ? ownerKey(account) : ''
  const panelRef = useRef<HTMLDivElement>(null)
  const isIndividual = account?.accountType === 'individual'
  const headline = account && 'headline' in account ? account.headline : undefined
  const items = profileDrawerItems({ account, staffRole })
  const { trust, verifications, verifiedCount, matchedOpportunities } = overview

  useEffect(() => {
    panelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    if (window.matchMedia('(max-width: 639px)').matches) document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  const trustItem = { key: 'trust', label: 'Trust profile', meta: trust.total > 0 ? `${trust.total} · ${trust.tier.label}` : 'Not started', to: '/me#trust', Icon: IconMedal }
  const verifyItem = { key: 'verification', label: 'Verification status', meta: verifications.length > 0 ? `${verifiedCount} of ${verifications.length}` : 'None yet', to: '/me#verification', Icon: IconBadgeCheck }
  // Top matches, profile viewers and Copilot are built on an individual's recorded skills, so organisations get the two that apply to them.
  const insights: { key: string; label: string; meta: string; to: string; Icon: ComponentType<IconProps> }[] = isIndividual
    ? [
        trustItem,
        verifyItem,
        { key: 'matches', label: 'Top matches', meta: matchedOpportunities.length > 0 ? String(matchedOpportunities.length) : 'None yet', to: '/me#matches', Icon: IconBriefcase },
        { key: 'viewers', label: 'Who viewed your profile', meta: '', to: '/me#viewers', Icon: IconSearch },
        { key: 'copilot', label: 'Copilot', meta: 'PROFILE Advisor', to: '/career/advisor', Icon: IconZap },
      ]
    : account?.accountType === 'organisation'
      ? [trustItem, verifyItem]
      : []

  const row = 'flex min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-sm text-text-0 no-underline hover:bg-surface-sunken focus-visible:bg-surface-sunken'

  return createPortal(
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div className="absolute inset-0 bg-black/45 sm:bg-transparent" aria-hidden />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Account menu"
        onClick={(e) => e.stopPropagation()}
        className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl outline-none sm:inset-x-auto sm:bottom-auto sm:end-6 sm:top-14 sm:max-h-[calc(100dvh-4.5rem)] sm:w-[320px] sm:rounded-2xl"
      >
        <div className="mx-auto mt-2 h-1 w-10 flex-none rounded-full bg-border-strong sm:hidden" aria-hidden />
        <div className="flex flex-none items-center gap-3 px-4 pb-3 pt-3">
          <UserAvatar ownerEmail={owner} name={displayName} size={48} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-heading text-[15px] font-extrabold text-text-0">{displayName}</div>
            {headline && <div className="truncate text-xs text-text-1">{headline}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close menu" className="flex h-9 w-9 flex-none items-center justify-center rounded-lg text-text-1 hover:text-text-0 sm:hidden">
            <IconClose size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
          <nav aria-label="Your pages">
            {items.map((item) => {
              const Icon = ROW_ICON[item.key] ?? IconPerson
              return (
                <Link key={item.key} to={item.to} onClick={onClose} className={row}>
                  <Icon size={18} />
                  <span className="flex-1">{item.label}</span>
                </Link>
              )
            })}
          </nav>

          {insights.length > 0 && (
            <nav aria-label="Your overview" className="mt-1 border-t border-border pt-2">
              <div className="px-3 pb-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-text-2">Your overview</div>
              {insights.map(({ key, label, meta, to, Icon }) => (
                <Link key={key} to={to} onClick={onClose} className={row}>
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-surface-secondary text-accent" aria-hidden>
                    <Icon size={16} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {meta && <span className="flex-none text-xs text-text-2">{meta}</span>}
                  <IconChevronRight size={14} />
                </Link>
              ))}
            </nav>
          )}
        </div>

        <div className="flex-none border-t border-border p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={onSignOut} className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-danger hover:bg-surface-sunken">
            Sign out
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
