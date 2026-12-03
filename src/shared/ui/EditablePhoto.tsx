import { useRef, useState, type ReactNode } from 'react'
import { resizeImage, resizeImageCover, type MediaUploadError } from '@/app/mediaStore'
import { ProfileLogoAnimated } from './ProfileLogoAnimated'
import { IconPencil } from './icons'

const ERROR_MESSAGE: Record<MediaUploadError, string> = {
  not_an_image: "That file isn't an image.",
  too_large: 'That file is too large (max 15MB).',
  read_failed: "Couldn't read that file. Try a different one.",
}

/**
 * Wraps any picture (profile photo, organisation logo, community image, cover) with a small
 * pencil badge that opens the file picker. One pattern everywhere: a pencil on the picture
 * means "you can change this". `onFile` receives the processed data URL, or `onRawFile`
 * receives the original File for flows that upload it themselves (communities).
 */
export function PencilEditable({
  label,
  children,
  onPick,
  className = '',
  badgeClassName = 'bottom-2 right-2',
  size = 'md',
  busy = false,
}: {
  label: string
  children: ReactNode
  onPick: (file: File) => void
  className?: string
  badgeClassName?: string
  size?: 'sm' | 'md'
  busy?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const dim = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9'
  return (
    <div className={`relative ${className}`}>
      {children}
      {busy && (
        <div className="absolute inset-0 flex items-center justify-center rounded-[inherit] bg-black/30">
          <ProfileLogoAnimated state="loading" size={28} />
        </div>
      )}
      <button
        type="button"
        onClick={() => ref.current?.click()}
        aria-label={label}
        title={label}
        disabled={busy}
        className={`absolute ${badgeClassName} flex ${dim} items-center justify-center rounded-full border border-border-strong bg-surface text-text-0 shadow-md transition hover:bg-surface-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60`}
      >
        <IconPencil size={size === 'sm' ? 13 : 16} />
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onPick(f)
        }}
      />
    </div>
  )
}

/** Hook-free helper used by the profile editor: process a file, then hand the data URL on. */
export async function processImage(file: File, kind: 'avatar' | 'cover'): Promise<string> {
  return kind === 'cover' ? resizeImageCover(file) : resizeImage(file, 480)
}

export function uploadErrorMessage(e: unknown): string {
  return ERROR_MESSAGE[e as MediaUploadError] ?? (e instanceof Error ? e.message : 'Upload failed.')
}

/** Cover (4:1) with the profile photo overlapping its lower edge, both editable. */
export function ProfileMediaEditor({
  coverSrc,
  isDefaultCover,
  avatar,
  onCover,
  onAvatar,
  avatarLabel = 'Edit profile photo',
}: {
  coverSrc: string
  isDefaultCover: boolean
  avatar: ReactNode
  onCover: (dataUrl: string) => Promise<void>
  onAvatar: (dataUrl: string) => Promise<void>
  avatarLabel?: string
}) {
  const [busy, setBusy] = useState<'cover' | 'avatar' | null>(null)
  const [error, setError] = useState<string | null>(null)
  async function run(kind: 'cover' | 'avatar', file: File) {
    setBusy(kind)
    setError(null)
    try {
      const data = await processImage(file, kind)
      await (kind === 'cover' ? onCover(data) : onAvatar(data))
    } catch (e) {
      setError(uploadErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }
  return (
    <div>
      <div className="relative">
        <PencilEditable label="Edit cover photo" onPick={(f) => void run('cover', f)} busy={busy === 'cover'} className="overflow-hidden rounded-xl" badgeClassName="bottom-2 right-2">
          <img src={coverSrc} alt="" className="aspect-[4/1] min-h-[88px] w-full object-cover" />
        </PencilEditable>
        <div className="absolute -bottom-10 left-4 sm:left-6">
          <PencilEditable label={avatarLabel} onPick={(f) => void run('avatar', f)} busy={busy === 'avatar'} className="rounded-full border-4 border-surface bg-surface" badgeClassName="bottom-0 right-0" size="sm">
            {avatar}
          </PencilEditable>
        </div>
      </div>
      <div className="mt-12 text-xs text-text-2">
        {isDefaultCover ? 'This is a PROFILE cover. Tap the pencil to use your own.' : 'Covers are 1584 × 396. Wider or taller photos are centred and cropped to fit.'}
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  )
}
