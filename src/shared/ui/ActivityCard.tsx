import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Account } from '@/app/accountTypes'
import type { ActivityRecord } from '@/app/activityStore'
import { findAccountByEmail } from '@/app/demoAccountStore'
import { computeTrustScore } from '@/app/trustScore'
import { myRequestFor, requestSelfTag, useSelfTagsVersion } from '@/app/selfTagStore'
import { getSignedMediaUrl, listMediaFor, useMediaAssetsCacheVersion, type FileCategory, type MediaAsset } from '@/app/mediaAssetStore'
import { resolveTool } from '@/app/toolCatalogue'
import { TrustScoreRing } from './TrustScoreRing'
import { UserAvatar } from './UserAvatar'
import { AttributionSection } from './AttributionSection'
import { ActionBar } from './ActionBar'
import { IconBadgeCheck, IconCheck, IconTool } from './icons'

/**
 * §11.1 ActivityCard, unified — previously HomePage.tsx had its own
 * ActivityCard (own-feed only, no clickable author, all 6 reactions always
 * expanded, no comments) and ProfilePage.tsx had a second, differently-
 * shaped ActivityRow (self-tag only, no reactions/comments at all). Per
 * §26's "no duplicate data models" rule, this is the one real card every
 * surface (Home feed, Profile's activity list, Activity Detail) renders
 * from — same reactions, same comments, same author resolution, same
 * self-tag affordance, everywhere an ActivityRecord appears.
 */
function timeAgo(iso: string): string {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (sec < 60) return 'just now'
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`
  if (sec < 604800) return `${Math.floor(sec / 86400)}d ago`
  return new Date(iso).toLocaleDateString()
}

export function ActivityCard({ activity, viewerAccount, viewerEmail }: { activity: ActivityRecord; viewerAccount: Account | null; viewerEmail: string }) {
  const author = findAccountByEmail(activity.ownerEmail)
  const authorName = author?.legalName ?? activity.organisation ?? 'Unknown'
  const authorUsername = author && 'username' in author ? author.username : undefined
  const authorTrust = computeTrustScore(author ?? null)
  const isSelf = activity.ownerEmail.toLowerCase() === viewerEmail.toLowerCase()

  const [tagRole, setTagRole] = useState('')
  const [showTagInput, setShowTagInput] = useState(false)
  useSelfTagsVersion()
  const tagRequest = (viewerEmail && !isSelf ? myRequestFor(viewerEmail, activity.id) : undefined)

  const AuthorLink = ({ children, className }: { children: ReactNode; className?: string }) =>
    authorUsername ? (
      <Link to={`/profile/${authorUsername}`} className={className}>
        {children}
      </Link>
    ) : (
      <span className={className}>{children}</span>
    )

  return (
    <article className="ds-card-hover rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex items-start gap-3">
        <AuthorLink className="flex-none">
          <UserAvatar ownerEmail={activity.ownerEmail} name={authorName} size={44} />
        </AuthorLink>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <AuthorLink className="truncate text-[15px] font-bold text-text-0 no-underline hover:text-accent">{authorName}</AuthorLink>
            {authorTrust.total > 0 && <IconBadgeCheck size={15} className="flex-none text-trust" />}
          </div>
          <div className="mt-0.5 truncate text-xs text-text-1">
            {author && 'headline' in author && author.headline ? author.headline : authorUsername ? `@${authorUsername}` : ''}
          </div>
          <div className="mt-0.5 text-[11px] text-text-2">{timeAgo(activity.createdAt)}</div>
        </div>
        <div className="flex flex-none items-center gap-2">
          <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[10.5px] font-bold capitalize text-accent">{activity.type.replace(/_/g, ' ')}</span>
          {authorTrust.total > 0 && <TrustScoreRing trust={authorTrust} size={32} />}
        </div>
      </div>

      <Link to={`/activity/${activity.id}`} className="mb-1 block text-[16px] font-bold leading-snug text-text-0 no-underline hover:text-accent">
        {activity.title}
      </Link>
      {activity.description && <p className="mb-2 text-sm leading-relaxed text-text-1">{activity.description}</p>}
      {activity.role && <p className="mb-2.5 text-xs text-text-2">Role: {activity.role}{activity.location ? ` · ${activity.location}` : ''}</p>}
      <MediaGallery activityId={activity.id} />
      {activity.skills.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {activity.skills.map((s) => (
            <span key={s} className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent">
              {s}
            </span>
          ))}
        </div>
      )}
      {activity.tools.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {activity.tools.map((t) => {
            const resolved = resolveTool(t)
            return resolved ? (
              <Link
                key={t}
                to={`/tool/${resolved.id}`}
                title={resolved.provider ? `Used — made by ${resolved.provider.name}` : 'Used'}
                className="rounded-full bg-surface-sunken px-2.5 py-1 text-[11px] font-medium text-text-1 no-underline hover:text-accent"
              >
                <IconTool size={12} className="inline-block align-[-1.5px]" /> {resolved.canonicalName}
                {resolved.provider ? ` · ${resolved.provider.name}` : ''}
              </Link>
            ) : (
              <span key={t} className="rounded-full bg-surface-sunken px-2.5 py-1 text-[11px] text-text-2">
                <IconTool size={12} className="inline-block align-[-1.5px]" /> {t}
              </span>
            )
          })}
        </div>
      )}
      {activity.collaborators.length > 0 && <p className="mb-2 text-xs text-text-2">With {activity.collaborators.join(', ')} (self-reported)</p>}

      <AttributionSection activityId={activity.id} activityOwnerEmail={activity.ownerEmail} isSelf={isSelf} viewerEmail={viewerEmail} />

      {!isSelf && viewerAccount && (
        <div className="mb-2">
          {tagRequest ? (
            <span className="text-xs text-text-2">
              {tagRequest.status === 'requested' && 'Tag request sent — waiting for approval.'}
              {tagRequest.status === 'approved' && (
                <span className="inline-flex items-center gap-1">
                  <IconCheck size={12} /> Tag approved
                </span>
              )}
              {tagRequest.status === 'rejected' && 'Tag request declined'}
            </span>
          ) : showTagInput ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                value={tagRole}
                onChange={(e) => setTagRole(e.target.value)}
                placeholder="Your role in this"
                className="min-h-[30px] rounded-md border border-border-strong bg-surface px-2 text-xs"
              />
              <button
                onClick={() => {
                  requestSelfTag({
                    requesterEmail: viewerEmail,
                    requesterName: viewerAccount.legalName,
                    activityId: activity.id,
                    activityOwnerEmail: activity.ownerEmail,
                    activityTitle: activity.title,
                    role: tagRole || 'Collaborator',
                  })
                }}
                className="text-xs font-semibold text-accent"
              >
                Send
              </button>
            </div>
          ) : (
            <button onClick={() => setShowTagInput(true)} className="text-xs font-semibold text-accent">
              + Tag Me
            </button>
          )}
        </div>
      )}

      <ActionBar target={{ type: 'activity', id: activity.id }} viewerEmail={viewerEmail} viewerAccount={viewerAccount} authorEmail={activity.ownerEmail} />
    </article>
  )
}

const FILE_CATEGORY_LABEL: Record<FileCategory, string> = {
  image: 'Image',
  video: 'Video',
  audio: 'Audio',
  pdf: 'PDF',
  docx: 'Word',
  pptx: 'PowerPoint',
  xlsx: 'Excel',
  epub: 'EPUB',
  other: 'File',
}

/** Real attachments from the Composer's "Add files" (mediaAssetStore.ts) —
 * inline for image/video/audio, a signed-URL view/download link for
 * documents. Reacts to the live media cache so an upload that's still in
 * flight when this card first renders appears without a reload. */
function MediaGallery({ activityId }: { activityId: string }) {
  useMediaAssetsCacheVersion()
  const assets = listMediaFor('activity', activityId)
  if (assets.length === 0) return null
  const visual = assets.filter((x) => x.fileCategory === 'image' || x.fileCategory === 'video')
  const rest = assets.filter((x) => x.fileCategory !== 'image' && x.fileCategory !== 'video')
  // Media takes the width of the card: one item fills it, two sit side by side,
  // three or more lead with a wide item. Never a small thumbnail in a corner.
  const cols = visual.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
  return (
    <div className="mb-3 flex flex-col gap-2">
      {visual.length > 0 && (
        <div className={`grid gap-1.5 overflow-hidden rounded-xl ${cols}`}>
          {visual.map((asset, i) => (
            <MediaThumb key={asset.id} asset={asset} hero={visual.length === 1 || (visual.length >= 3 && i === 0)} wide={visual.length >= 3 && i === 0} />
          ))}
        </div>
      )}
      {rest.map((asset) => (
        <MediaThumb key={asset.id} asset={asset} />
      ))}
    </div>
  )
}

function MediaThumb({ asset, hero, wide }: { asset: MediaAsset; hero?: boolean; wide?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    // Feed tiles use the small variant; a full-width item loads the larger preview.
    getSignedMediaUrl(asset, 3600, asset.fileCategory === 'image' ? (hero ? 'preview' : 'thumb') : 'original').then((signed) => {
      if (!cancelled) setUrl(signed)
    })
    return () => {
      cancelled = true
    }
  }, [asset.id, hero])

  const span = wide ? 'col-span-2' : ''
  const box = hero ? 'aspect-[16/10] max-h-[560px]' : 'aspect-[4/3]'
  const loadingBox = <div className={`${box} ${span} w-full animate-pulse bg-surface-sunken`} title={asset.fileName} />

  if (asset.fileCategory === 'image') {
    return url ? (
      <>
        <button
          type="button"
          onClick={async () => setViewing(await getSignedMediaUrl(asset, 3600, 'preview'))}
          aria-label={`View ${asset.fileName}`}
          className={`${span} block w-full overflow-hidden bg-surface-sunken`}
        >
          <img src={url} alt={asset.fileName} loading="lazy" decoding="async" className={`${box} w-full object-cover`} />
        </button>
        {viewing && (
          <div role="dialog" aria-modal="true" aria-label={asset.fileName} onClick={() => setViewing(null)} className="fixed inset-0 z-[300] flex items-center justify-center bg-black/90 p-4">
            <img src={viewing} alt={asset.fileName} className="max-h-full max-w-full object-contain" />
          </div>
        )}
      </>
    ) : (
      loadingBox
    )
  }
  if (asset.fileCategory === 'video') {
    return url ? (
      <video src={url} controls preload="metadata" className={`${box} ${span} w-full bg-black object-contain`} />
    ) : (
      loadingBox
    )
  }
  if (asset.fileCategory === 'audio') {
    return (
      <div className="rounded-xl border border-border bg-surface-sunken p-3">
        <div className="mb-1.5 truncate text-xs font-medium text-text-1">{asset.fileName}</div>
        <audio src={url ?? undefined} controls className="w-full" />
      </div>
    )
  }
  return (
    <a
      href={url ?? '#'}
      target="_blank"
      rel="noreferrer"
      title={asset.copyrightId}
      className="flex items-center gap-3 rounded-xl border border-border bg-surface-sunken px-4 py-3 hover:border-accent"
    >
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-surface text-[10px] font-bold uppercase tracking-wide text-text-1">{FILE_CATEGORY_LABEL[asset.fileCategory]}</span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-text-0">{asset.fileName}</span>
      <span className="flex-none text-xs font-semibold text-accent">Open</span>
    </a>
  )
}
