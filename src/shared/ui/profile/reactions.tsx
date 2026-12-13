/** PROFILE reactions, drawn from the Ominet Digital icon system. */
import type { ReactionType } from '@/app/reactionStore'
import type { ComponentType } from 'react'
import { OminetIcon } from '@/shared/ui/ominet/OminetIcon.jsx'

export interface ReactionIconProps {
  size?: number
  className?: string
  filled?: boolean
  /** Override colour (sets CSS color, which currentColor uses). */
  color?: string
}

const reaction = (name: string) =>
  function Reaction({ size = 20, className, filled, color }: ReactionIconProps) {
    return <OminetIcon name={name} size={size} className={`oi-icon ${className ?? ''}`} variant={filled ? 'branded' : 'outline'} title=" " aria-hidden style={color ? { color } : undefined} />
  }

export const REACTION_GLYPH: Record<ReactionType, ComponentType<ReactionIconProps>> = {
  appreciate: reaction('love'),
  respect: reaction('respect'),
  insightful: reaction('insightful'),
  support: reaction('support'),
  skilled: reaction('skilled'),
  well_explained: reaction('explained'),
}
