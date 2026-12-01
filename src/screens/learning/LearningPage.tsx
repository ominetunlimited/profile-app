import { useMemo, useState } from 'react'
import { AppShell } from '@/shared/ui/AppShell'
import { useAccount } from '@/app/AccountContext'
import { ownerKey } from '@/app/activityStore'
import { ACADEMY_TOPICS, completeCourse, listEnrollments, startCourse, useLearningVersion } from '@/app/learningStore'
import { cvDetailsReady, getCvDetails, saveCvDetails, useCvDetailsVersion } from '@/app/cvDetailsStore'
import { recommend } from '@/app/recommendationEngine'

/** Brand-gradient cover, picked deterministically from the topic name so a topic always looks the same. */
const COVERS = ['bg-gradient-to-br from-[#1565D8] to-[#0A2E8A]', 'bg-gradient-to-br from-[#0A2E8A] to-[#1565D8]', 'bg-gradient-to-br from-[#0E7490] to-[#0A2E8A]', 'bg-gradient-to-br from-[#1565D8] to-[#0E7490]']
function coverFor(topic: string): string {
  let h = 0
  for (const ch of topic) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COVERS[h % COVERS.length]
}

/** Learning: topics worth working on, what you've started, and what you've finished. */
export function LearningPage() {
  const { account } = useAccount()
  const owner = account ? ownerKey(account) : ''
  useLearningVersion()
  useCvDetailsVersion()
  const enrollments = listEnrollments(owner)
  const [error, setError] = useState<string | null>(null)

  async function handleStart(topic: string) {
    setError(null)
    try {
      await startCourse(owner, topic)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function handleComplete(topic: string) {
    setError(null)
    try {
      await completeCourse(owner, topic)
      // A finished topic becomes a CV certification entry, marked as self-reported.
      if (cvDetailsReady()) {
        const details = getCvDetails(owner)
        if (!details.certifications.some((c) => c.name === topic)) {
          await saveCvDetails(owner, {
            ...details,
            certifications: [...details.certifications, { id: `course-${Date.now()}`, name: topic, issuer: 'Self-reported', year: new Date().getFullYear().toString() }],
          })
        }
      }
    } catch (e) {
      setError((e as Error).message)
    }
  }

  // The engine's own reason for suggesting a topic, where it has one.
  const reasons = useMemo(() => {
    const m = new Map<string, string>()
    for (const r of recommend(account, 30)) if (r.kind === 'learning') m.set(r.title, r.reason)
    return m
  }, [account])

  const inProgress = enrollments.filter((e) => e.status === 'in_progress')
  const completed = enrollments.filter((e) => e.status === 'completed')
  const recommended = ACADEMY_TOPICS.filter((t) => !enrollments.some((e) => e.topic === t))

  const tiles = [
    { label: 'In progress', n: inProgress.length },
    { label: 'Completed', n: completed.length },
    { label: 'Topics to explore', n: recommended.length },
  ]

  return (
    <AppShell>
      <div className="mx-auto max-w-[1080px] px-4 pb-16 pt-6 sm:px-6 lg:pt-8">
        <header className="mb-6">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Career Growth</div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-0 sm:text-[28px]">Learning</h1>
          <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-text-1">Topics suggested from your career direction and recorded work. Finishing one adds it to your CV, so it doesn't just sit as a badge.</p>
          <p className="mt-1.5 max-w-[70ch] text-xs leading-relaxed text-text-2">Courses aren't hosted on PROFILE yet. Use this to track what you're learning. A finished topic appears on your CV as self-reported, not verified, and adds no Trust Score points.</p>
        </header>

        <div className="mb-8 grid grid-cols-3 gap-3">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-2xl border border-border bg-surface p-4">
              <div className="text-2xl font-extrabold text-text-0">{t.n}</div>
              <div className="text-xs font-medium text-text-1">{t.label}</div>
            </div>
          ))}
        </div>

        {error && <p role="alert" className="mb-4 text-xs text-danger">{error}</p>}

        {inProgress.length > 0 && (
          <section className="mb-8" aria-labelledby="in-progress">
            <h2 id="in-progress" className="mb-3 text-base font-bold text-text-0">In progress</h2>
            <div className="flex flex-col gap-3">
              {inProgress.map((e) => (
                <div key={e.topic} className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-surface p-4 shadow-sm">
                  <span className={`flex h-12 w-12 flex-none items-center justify-center rounded-xl text-lg font-extrabold text-white ${coverFor(e.topic)}`} aria-hidden="true">{e.topic.charAt(0)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-text-0">{e.topic}</span>
                    <span className="block text-xs text-text-1">PROFILE Academy · started {new Date(e.startedAt).toLocaleDateString()}</span>
                  </span>
                  <button type="button" onClick={() => void handleComplete(e.topic)} className="min-h-[38px] rounded-xl bg-accent-solid px-4 text-[13px] font-semibold text-white">Mark complete</button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mb-8" aria-labelledby="recommended">
          <h2 id="recommended" className="mb-3 text-base font-bold text-text-0">Recommended for you</h2>
          {recommended.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border-strong bg-surface p-8 text-center text-sm text-text-1">You've started every topic. Nice.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recommended.map((topic) => (
                <article key={topic} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg">
                  <div className={`flex h-24 items-end p-4 ${coverFor(topic)}`} aria-hidden="true">
                    <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/75">PROFILE Academy</span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="text-[15px] font-bold leading-snug text-text-0">{topic}</h3>
                    <p className="mt-1 flex-1 text-[13px] leading-relaxed text-text-1">{reasons.get(topic) ?? 'A topic from the PROFILE Academy list.'}</p>
                    <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                      <span className="text-[11px] text-text-2">Self-paced</span>
                      <button type="button" onClick={() => void handleStart(topic)} className="min-h-[36px] rounded-xl border border-border-strong px-3.5 text-xs font-semibold text-text-0 hover:border-accent hover:text-accent">Start learning</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="completed">
          <h2 id="completed" className="mb-3 text-base font-bold text-text-0">Completed · added to your CV</h2>
          {completed.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-border-strong bg-surface p-8 text-center text-sm text-text-1">No completed topics yet. Finished ones appear here and on your CV.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {completed.map((e) => (
                <div key={e.topic} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-4 py-3">
                  <span>
                    <span className="block text-sm font-semibold text-text-0">{e.topic}</span>
                    <span className="block text-xs text-text-1">Completed {e.completedAt ? new Date(e.completedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : ''} · PROFILE Academy</span>
                  </span>
                  <span className="rounded-full bg-success-soft px-3 py-1 text-[11px] font-bold text-success">✓ On your CV</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  )
}
