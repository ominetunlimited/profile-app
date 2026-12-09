/**
 * Turns a thrown error into something a person can act on, and keeps the original in the console.
 * Raw messages (database policy violations, storage internals, "Failed to fetch") are never shown as-is.
 * Messages that were already written for people can opt in by being passed through `keep`.
 */
export function friendlyActionError(err: unknown, fallback: string, keep: string[] = []): string {
  const raw = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : String(err ?? '')
  // eslint-disable-next-line no-console
  console.error('[action]', err)
  const m = raw.toLowerCase()
  if (keep.some((k) => m.includes(k.toLowerCase()))) return raw
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed')) return 'We could not reach PROFILE. Check your connection and try again.'
  if (m.includes('rate limit') || m.includes('too many') || m.includes('429')) return 'Too many attempts just now. Please wait a minute and try again.'
  if (m.includes('row-level security') || m.includes('permission denied') || m.includes('jwt') || m.includes('not authenticated')) return 'Your session may have expired. Please sign in again and retry.'
  if (m.includes('payload too large') || m.includes('file size') || m.includes('exceeded') || m.includes('413')) return 'That file is too large. Try a smaller one.'
  return fallback
}
