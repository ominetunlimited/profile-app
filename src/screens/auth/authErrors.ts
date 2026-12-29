/**
 * Plain-language messages for sign-up failures. People should never see a developer message
 * ("check Supabase Auth settings") or a raw database error ("row violates row-level security").
 * The original error is still logged to the console so it can be diagnosed.
 */
export function friendlySignUpError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : String(err ?? '')
  // eslint-disable-next-line no-console
  console.error('[sign-up]', err)
  const m = raw.toLowerCase()
  // Already written for people: keep it.
  if (m.includes('known data breaches')) return raw
  if (m.includes('account already exists') || m.includes('already registered')) return 'An account already exists with this email. Try signing in instead.'
  if (m.includes('rate limit') || m.includes('too many') || m.includes('429')) return 'Too many attempts just now. Please wait a minute and try again.'
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed')) return 'We could not reach PROFILE. Check your connection and try again.'
  if (m.includes('password') && (m.includes('weak') || m.includes('should be') || m.includes('at least'))) return 'That password is not strong enough. Use at least 8 characters with upper and lower case, a number and a symbol.'
  if (m.includes('invalid') && m.includes('email')) return 'That email address does not look right. Please check it and try again.'
  // Anything else (missing session, database policy, unknown): generic and calm.
  return fallback
}
