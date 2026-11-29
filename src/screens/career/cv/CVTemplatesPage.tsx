import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '@/shared/ui/Button'
import { useAccount } from '@/app/AccountContext'
import { ownerKey, useActivitiesCacheVersion } from '@/app/activityStore'
import { buildCvData } from '@/app/careerData'
import { cvDetailsReady, useCvDetailsVersion } from '@/app/cvDetailsStore'
import { ScaledPreview } from '../studio/ScaledPreview'
import { StudioShell, TemplateRail } from '../studio/StudioShell'
import { CV_TEMPLATES } from './cvTemplates'
import { CvDetailsEditor } from './CvDetailsEditor'

/** Single-column layouts that parse cleanly through applicant tracking systems. */
const ATS_SAFE = new Set(['executive', 'minimalist', 'creative', 'international-europass'])

/** §47.5 CV Template Library: real data-bound previews, never an illustrative persona. */
export function CVTemplatesPage() {
  const { template } = useParams<{ template: string }>()
  const navigate = useNavigate()
  const { account } = useAccount()
  useCvDetailsVersion()
  useActivitiesCacheVersion()
  const cv = buildCvData(account)
  const [editorOpen, setEditorOpen] = useState(false)

  const found = CV_TEMPLATES.findIndex((t) => t.id === template)
  const [index, setIndex] = useState(found === -1 ? 0 : found)
  const active = CV_TEMPLATES[index]

  return (
    <StudioShell
      active="cv"
      title="Your CV"
      subtitle="Built from your recorded activity and verified records. Pick a layout and your content flows into it. Nothing is invented."
      actions={
        <>
          <Button variant="secondary" onClick={() => setEditorOpen((v) => !v)} aria-expanded={editorOpen}>
            {editorOpen ? 'Close editor' : 'Edit CV details'}
          </Button>
          <Link to="/profile/me?tab=cv-portfolio" className="inline-flex min-h-[40px] items-center rounded-lg border border-border bg-surface px-3.5 text-[13px] font-semibold text-text-0 no-underline hover:bg-surface-sunken">
            View on profile
          </Link>
        </>
      }
    >
      {editorOpen && (
        <div className="mb-6 rounded-2xl border border-border bg-surface p-5 shadow-sm">
          {cvDetailsReady() ? <CvDetailsEditor ownerEmail={ownerKey(account)} onSaved={() => setEditorOpen(false)} /> : <p className="text-sm text-text-1">Loading your saved CV details…</p>}
        </div>
      )}

      {!cv.hasContent && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border-strong bg-surface p-4">
          <p className="max-w-2xl text-sm text-text-1">
            <span className="font-semibold text-text-0">Your CV is waiting for evidence.</span> It fills itself from recorded activity. Record your first piece of work, or add education, certifications and languages in the editor.
          </p>
          <Link to="/home" className="inline-flex min-h-[40px] items-center rounded-lg bg-accent-solid px-4 text-[13px] font-semibold text-white no-underline">Record an activity</Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[210px_minmax(0,1fr)]">
        <TemplateRail
          items={CV_TEMPLATES}
          activeId={active.id}
          onPick={(t, i) => {
            setIndex(i)
            navigate(`/career/cv/${t.id}`, { replace: true })
          }}
          renderThumb={(t) => (
            <ScaledPreview maxHeight={150}>
              <t.Component cv={cv} />
            </ScaledPreview>
          )}
        />

        <section aria-label="Preview" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-text-0">{active.label}</h2>
            {ATS_SAFE.has(active.id) && <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-bold text-success">ATS-friendly</span>}
            <span className="text-xs text-text-1">{active.description}</span>
          </div>
          <div className="rounded-3xl bg-surface-sunken p-3 sm:p-6">
            <div className="mx-auto max-w-[794px] overflow-hidden rounded-lg bg-white shadow-xl ring-1 ring-black/5">
              <ScaledPreview minRatio={1123 / 794}>
                <active.Component cv={cv} />
              </ScaledPreview>
            </div>
          </div>
        </section>
      </div>
    </StudioShell>
  )
}
