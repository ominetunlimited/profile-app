/**
 * One switch between the app's icon wrappers and the Ominet Digital Universal
 * Icon System: outline when inactive, branded when active (implementation guide §2).
 * TEMPORARY (§7): glyphs absent from the library (chevrons, close, copy, delete,
 * microphone and similar) still draw from Hugeicons until icon requests are filled.
 */
import { HugeiconsIcon as Fallback } from '@hugeicons/react'
import * as H from '@hugeicons/core-free-icons'
import type { ComponentProps } from 'react'
import { OminetIcon } from './OminetIcon.jsx'

const NAMES = new Map<unknown, string>([
  [H.Alert02Icon, 'warning'],
  [H.BellIcon, 'notification'],
  [H.BookmarkIcon, 'bookmark'],
  [H.BriefcaseIcon, 'opportunity'],
  [H.Building02Icon, 'organisation'],
  [H.Building03Icon, 'organisation'],
  [H.FileTextIcon, 'document'],
  [H.GraduationCapIcon, 'learning'],
  [H.HammerIcon, 'tools'],
  [H.HandshakeIcon, 'connect'],
  [H.HomeIcon, 'home'],
  [H.LightbulbIcon, 'insightful'],
  [H.Medal01Icon, 'achievement'],
  [H.Megaphone01Icon, 'ads'],
  [H.Menu01Icon, 'menu'],
  [H.MessageSquareIcon, 'comment'],
  [H.Plant01Icon, 'careergrowth'],
  [H.RepeatIcon, 'repost'],
  [H.Search01Icon, 'search'],
  [H.Settings01Icon, 'settings'],
  [H.Share08Icon, 'share'],
  [H.StarIcon, 'favourite'],
  [H.Tag01Icon, 'tag'],
  [H.ThumbsUpIcon, 'like'],
  [H.Wrench01Icon, 'tools'],
  [H.CheckmarkBadge01Icon, 'verified'],
  [H.ShieldCheckIcon, 'trustcentre'],
  [H.TrendingUpIcon, 'growth'],
  [H.Activity01Icon, 'timeline'],
  [H.AlertCircleIcon, 'error'],
  [H.Analytics01Icon, 'analytics'],
  [H.ChartUpIcon, 'analytics'],
  [H.Archive01Icon, 'archive'],
  [H.Archive02Icon, 'archive'],
  [H.AtIcon, 'mention'],
  [H.Attachment01Icon, 'attachment'],
  [H.FileAttachmentIcon, 'attachment'],
  [H.Award01Icon, 'certificate'],
  [H.Camera01Icon, 'camera'],
  [H.FileValidationIcon, 'evidence'],
  [H.Folder01Icon, 'folder'],
  [H.IdCardIcon, 'idcard'],
  [H.LockIcon, 'privacy'],
  [H.UserGroupIcon, 'group'],
  [H.Stamp01Icon, 'approval'],
  [H.FlowConnectionIcon, 'workflow'],
  [H.Route01Icon, 'timeline'],
  [H.UserCheck01Icon, 'follow'],
  [H.UserStarIcon, 'recommend'],
  [H.Book02Icon, 'book'],
  [H.Download01Icon, 'download'],
  [H.Image02Icon, 'image'],
  [H.Notification03Icon, 'notification'],
  [H.ArrowTurnBackwardIcon, 'reply'],
  [H.FileUserIcon, 'cv'],
]) 

export function HugeiconsIcon(props: ComponentProps<typeof Fallback>) {
  const name = NAMES.get(props.icon)
  if (!name) return <Fallback {...props} />
  const { size = 20, className, fill } = props
  const label = props['aria-label']
  return (
    <OminetIcon name={name} size={Number(size)} className={`oi-icon ${className ?? ''}`} title={label ?? ' '}
      variant={fill === 'currentColor' ? 'branded' : 'outline'} aria-hidden={label ? undefined : true} />
  )
}
