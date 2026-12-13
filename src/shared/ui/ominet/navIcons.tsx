/** Navigation and information icons named as the implementation guide sets them. */
import { OminetIcon } from './OminetIcon.jsx'

type P = { size?: number; className?: string; filled?: boolean }
const make = (name: string, solid = false) =>
  function NavIcon({ size = 20, className, filled }: P) {
    return <OminetIcon name={name} size={size} className={`oi-icon ${className ?? ''}`} variant={solid ? 'solid' : filled ? 'branded' : 'outline'} title=" " aria-hidden />
  }

export const NavHome = make('home')
export const NavConnect = make('connect')
export const NavRecord = make('record')
export const NavOpportunity = make('opportunity')
export const NavCv = make('cv')
export const NavInbox = make('inbox')
export const NavTrust = make('trustcentre')
export const InfoViews = make('search', true)
export const InfoVerified = make('verified', true)
export const InfoOpportunity = make('opportunity', true)
export const InfoScore = make('achievement', true)
