/** Wayfinding on every shell: Back, Home, Next and a "you are here" trail. */
import { useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { OminetIcon } from './ominet/OminetIcon.jsx'

// Highest history position reached, so Next is only live when there is somewhere to go.
let furthest = 0
const position = () => (typeof window === 'undefined' ? 0 : ((window.history.state?.idx as number | undefined) ?? 0))

const LINKABLE = new Set(['/home', '/communities', '/opportunities', '/messages', '/settings', '/learn', '/career-growth', '/admin', '/trust'])
const label = (part: string) =>
  part === 'auth' ? 'Sign In' : /\d/.test(part) || part.length > 28 ? 'Details' : part.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bCv\b/, 'CV')

const button = 'way-btn flex h-10 w-10 flex-none items-center justify-center rounded-full border border-border bg-surface text-text-0 disabled:opacity-35'
const icon = (name: string) => <OminetIcon name={name} size={20} className="oi-icon" title=" " aria-hidden />

export function WayBar({ home = '/home' }: { home?: string }) {
  const { pathname } = useLocation()
  const type = useNavigationType()
  const navigate = useNavigate()
  const bar = useRef<HTMLElement>(null)
  const at = position()
  furthest = type === 'PUSH' ? at : Math.max(furthest, at)

  useEffect(() => {
    if (type === 'PUSH') window.scrollTo(0, 0)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Animate what follows the bar, without remounting the page or losing form state.
    const page = bar.current?.nextElementSibling ?? document.getElementById('main')
    page?.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' })
  }, [pathname, type])

  const parts = pathname.split('/').filter(Boolean)
  const parent = parts.length > 1 ? `/${parts.slice(0, -1).join('/')}` : home

  return (
    <nav ref={bar} aria-label="Wayfinding" className="flex items-center gap-2 px-4 py-2 sm:px-6">
      <button type="button" className={button} aria-label="Back" title="Back" disabled={pathname === home}
        onClick={() => (at > 0 ? navigate(-1) : navigate(LINKABLE.has(parent) ? parent : home))}>{icon('chevronleft')}</button>
      <Link to={home} className={button} aria-label="Home" title="Home">{icon('home')}</Link>
      <button type="button" className={button} aria-label="Next" title="Next" disabled={at >= furthest} onClick={() => navigate(1)}>{icon('chevronright')}</button>
      <ol tabIndex={0} aria-label="Breadcrumb" className="ms-1 flex min-w-0 items-center gap-1.5 overflow-x-auto whitespace-nowrap text-[13px] text-text-2">
        {parts.filter((p) => `/${p}` !== home).map((part, i, list) => {
          const to = `/${parts.slice(0, parts.indexOf(part) + 1).join('/')}`
          const last = i === list.length - 1
          return (
            <li key={to} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden>/</span>}
              {!last && LINKABLE.has(to)
                ? <Link to={to} className="hover:text-text-0">{label(part)}</Link>
                : <span aria-current={last ? 'page' : undefined} className={last ? 'font-semibold text-text-0' : ''}>{label(part)}</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

const SECTIONS = [
  ['/home', 'Home'], ['/communities', 'Communities'], ['/opportunities', 'Opportunities'],
  ['/messages', 'Messages'], ['/learn', 'Learning'], ['/career-growth', 'Career Growth'],
] as const

/** Previous and next main section, at the foot of each section's front page. */
export function SectionPager() {
  const { pathname } = useLocation()
  const i = SECTIONS.findIndex(([to]) => to === pathname)
  if (i < 0 || pathname === '/messages') return null
  const card = 'way-btn flex flex-1 items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-text-0'
  const side = (s: (typeof SECTIONS)[number] | undefined, next: boolean) =>
    s ? (
      <Link to={s[0]} className={`${card} ${next ? 'flex-row-reverse text-end' : ''}`}>
        {icon(next ? 'chevronright' : 'chevronleft')}
        <span><span className="block text-[11px] text-text-2">{next ? 'Next' : 'Previous'}</span><span className="text-sm font-semibold">{s[1]}</span></span>
      </Link>
    ) : <span className="flex-1" />
  return <nav aria-label="Sections" className="mx-auto flex max-w-[900px] gap-3 px-4 py-8">{side(SECTIONS[i - 1], false)}{side(SECTIONS[i + 1], true)}</nav>
}
