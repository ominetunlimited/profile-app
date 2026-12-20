import { Link } from 'react-router-dom'
import { PublicHeader } from '@/shared/ui/PublicHeader'
import { PublicFooter } from '@/shared/ui/PublicFooter'

const STEPS: { title: string; body: string }[] = [
  { title: 'Create Account', body: 'A name, an email and a password. Nothing like a certificate or ID is asked for at sign-up.' },
  { title: 'Build CV / Portfolio', body: 'Record real work as you do it. Your CV and Portfolio assemble from that record, and you can edit every part.' },
  { title: 'Connect Institutions', body: 'Name the university, employer or professional body that can confirm what you did.' },
  { title: 'Upload Credentials to Trust Center', body: 'Documents belong in the Trust Center, where you control who can see them.' },
  { title: 'Request Verification', body: 'The request goes to the institution you named. It decides, not PROFILE, and you see where the request stands.' },
  { title: 'Receive Verified Badges', body: 'Every confirmation shows who confirmed it and when. Nothing is marked verified until they say so.' },
  { title: 'Increase Trust Score', body: 'Your score grows only from verified signals, and each point is traceable to its source. Followers, likes and views never count.' },
  { title: 'Become Discoverable', body: 'Search ranks people by verified evidence, never by popularity.' },
  { title: 'Access Opportunities', body: 'Apply with your verified PROFILE instead of uploading a CV.' },
  { title: 'Earn Through Your Verified Identity', body: 'Work and services found through your verified identity feed back into your record, and the loop continues.' },
]

/** §31.1 How PROFILE Works. */
export function HowItWorks() {
  return (
    <div className="min-h-screen bg-bg">
      <PublicHeader />
      <main id="main" className="mx-auto max-w-[720px] px-4 py-14 sm:px-8">
        <h1 className="mb-3 text-3xl font-bold tracking-tight text-text-0">How PROFILE works</h1>
        <p className="mb-10 text-text-1">Ten steps from creating an account to earning through a verified identity.</p>
        <ol className="flex flex-col gap-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex items-start gap-4 rounded-xl border border-border bg-surface p-4">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-surface-sunken font-mono text-sm font-semibold text-accent">
                {i + 1}
              </span>
              <span>
                <span className="block font-semibold text-text-0">{step.title}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-text-1">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link to="/auth?mode=signup" className="inline-flex h-11 items-center rounded-[10px] bg-accent-solid px-5 text-sm font-semibold text-white">Open Your PROFILE</Link>
          <Link to="/trust" className="inline-flex h-11 items-center rounded-[10px] border border-border-strong bg-surface px-5 text-sm font-semibold text-text-0">How trust is earned</Link>
          <Link to="/explore" className="inline-flex h-11 items-center rounded-[10px] border border-border-strong bg-surface px-5 text-sm font-semibold text-text-0">Explore PROFILE</Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
