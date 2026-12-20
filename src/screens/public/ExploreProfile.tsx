import { Link } from 'react-router-dom'
import { PublicHeader } from '@/shared/ui/PublicHeader'
import { PublicFooter } from '@/shared/ui/PublicFooter'

/**
 * §6.8 Explore PROFILE — the information ecosystem. Everything that is not the Hero's focal
 * points lives behind this one entry, so the Hero stays calm. Every card goes to a page that
 * exists; nothing here is a placeholder.
 */
const GROUPS: { heading: string; blurb: string; items: { title: string; body: string; to: string }[] }[] = [
  {
    heading: 'Understand PROFILE',
    blurb: 'What it is, why it exists and how the pieces fit.',
    items: [
      { title: 'About PROFILE', body: 'The idea behind a professional identity built on proof.', to: '/about' },
      { title: 'How it works', body: 'Ten steps from creating an account to earning through verified identity.', to: '/how-it-works' },
      { title: 'Blog and news', body: 'Product updates and thinking from the team.', to: '/blog' },
    ],
  },
  {
    heading: 'Trust and verification',
    blurb: 'How credibility is earned and how it is protected.',
    items: [
      { title: 'Trust Centre', body: 'Evidence, verification and the Trust Score, explained plainly.', to: '/trust' },
      { title: 'Security practices', body: 'How accounts, documents and the verification trail are protected.', to: '/security-practices' },
      { title: 'Identity and authenticity', body: 'What you agree to when you put your name to your record.', to: '/identity-agreement' },
      { title: 'Verification routing consent', body: 'Exactly who sees what when you request a verification.', to: '/verification-consent' },
    ],
  },
  {
    heading: 'Privacy and terms',
    blurb: 'The rules, in plain language first.',
    items: [
      { title: 'Privacy and data', body: 'What we collect, why, and the controls you hold.', to: '/privacy' },
      { title: 'Terms of Service', body: 'How PROFILE may be used.', to: '/terms' },
      { title: 'Professional conduct', body: 'The standards that keep the record trustworthy.', to: '/conduct' },
      { title: 'Data processing agreement', body: 'For institutions that process data through PROFILE.', to: '/dpa' },
    ],
  },
  {
    heading: 'For builders and institutions',
    blurb: 'PROFILE OS, the technology behind the platform.',
    items: [
      { title: 'Developer platform', body: 'Build on verified identity and credential checks.', to: '/developer-platform' },
      { title: 'API Centre', body: 'Keys, endpoints and usage.', to: '/api-centre' },
    ],
  },
  {
    heading: 'Help',
    blurb: 'Answers and a way to reach us.',
    items: [
      { title: 'Help Centre', body: 'Guides by topic, and what to do if something is wrong.', to: '/help' },
      { title: 'FAQ', body: 'The questions people ask first.', to: '/help/faq' },
      { title: 'What is new', body: 'Recent changes, newest first.', to: '/release-notes' },
    ],
  },
]

export function ExploreProfile() {
  return (
    <div className="min-h-screen bg-bg">
      <PublicHeader />
      <main id="main" className="mx-auto max-w-[1040px] px-4 py-12 sm:px-8 sm:py-16">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-text-1">
          <Link to="/" className="font-semibold text-accent">Home</Link> <span aria-hidden>/</span> Explore PROFILE
        </nav>
        <h1 className="font-heading text-[clamp(28px,4.5vw,42px)] font-extrabold tracking-tight text-text-0">Explore PROFILE</h1>
        <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-text-1">
          Identity, evidence, verification, trust and opportunity, in one place. Start wherever your question is.
        </p>
        <div className="mt-10 flex flex-col gap-10">
          {GROUPS.map((g) => (
            <section key={g.heading} aria-labelledby={`ex-${g.heading}`}>
              <h2 id={`ex-${g.heading}`} className="text-base font-bold text-text-0">{g.heading}</h2>
              <p className="mb-3 text-[13px] text-text-1">{g.blurb}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {g.items.map((it) => (
                  <Link key={it.to} to={it.to} className="block rounded-xl border border-border bg-surface p-4 transition hover:border-border-strong">
                    <div className="mb-1 text-sm font-semibold text-text-0">{it.title}</div>
                    <div className="text-xs leading-relaxed text-text-1">{it.body}</div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap gap-3">
          <Link to="/auth?mode=signup" className="inline-flex h-11 items-center rounded-[10px] bg-accent-solid px-5 text-sm font-semibold text-white">Open Your PROFILE</Link>
          <Link to="/" className="inline-flex h-11 items-center rounded-[10px] border border-border-strong bg-surface px-5 text-sm font-semibold text-text-0">Back to home</Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
