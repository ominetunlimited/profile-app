import { Link } from 'react-router-dom'
import { IconBadgeCheck } from '@/shared/ui/icons'
import { publicReferencesOf, referencesAboutMe, useReferencesVersion } from '@/app/referenceStore'
import { CATEGORY_LABEL } from '@/app/referenceTemplates'

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })

/**
 * Professional references on a profile (spec 40.5). Visitors only ever see references the profile owner switched on,
 * as narrative plus the verified-referee badge. Private ratings are never read here. Renders nothing when there is
 * nothing to show, so an empty profile has no placeholder section.
 */
export function PublicReferences({ email, isSelf }: { email: string; isSelf: boolean }) {
  useReferencesVersion()
  const shown = publicReferencesOf(email)
  const hiddenCount = isSelf ? referencesAboutMe(email).filter((r) => r.visibility === 'private').length : 0
  if (shown.length === 0 && hiddenCount === 0) return null
  return (
    <section aria-label="References">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="font-semibold text-text-0">References</h2>
        {isSelf && <Link to="/references" className="text-xs font-semibold text-accent no-underline">Manage</Link>}
      </div>
      {shown.length > 0 && (
        <ul className="flex flex-col gap-3">
          {shown.slice(0, 3).map((r) => (
            <li key={r.id} className="rounded-2xl border border-border bg-surface p-4">
              <p className="line-clamp-5 text-sm text-text-1">“{r.narrative}”</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-text-2">
                  <strong className="text-text-0">{r.refereeName}</strong> · {r.relationship} · {CATEGORY_LABEL[r.category]} · {fmt(r.issuedAt)}
                </span>
                {r.refereeIdentityVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 font-semibold text-success"><IconBadgeCheck size={12} /> Verified referee</span>
                )}
              </div>
              {r.evidenceTitle && <div className="mt-1 text-[11px] text-text-2">About: {r.evidenceTitle}</div>}
            </li>
          ))}
        </ul>
      )}
      {isSelf && hiddenCount > 0 && (
        <p className="mt-2 rounded-xl bg-surface-sunken px-3 py-2 text-xs text-text-1">
          {hiddenCount} reference{hiddenCount === 1 ? '' : 's'} received but not shown on your profile. Only you can see {hiddenCount === 1 ? 'it' : 'them'}. Turn one on in References.
        </p>
      )}
    </section>
  )
}
