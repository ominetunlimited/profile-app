/**
 * §37.2: refuse passwords that appear in known breaches, using the Have I Been Pwned range service.
 * Only the first five characters of the password's SHA-1 hash leave the device, never the password.
 * If the service cannot be reached the password is allowed, so an outage never blocks sign-up.
 */
export const BREACHED_PASSWORD_MESSAGE =
  'That password has appeared in known data breaches. Please choose a different one that you have not used elsewhere.'

export class BreachedPasswordError extends Error {
  constructor() {
    super(BREACHED_PASSWORD_MESSAGE)
  }
}

export async function isBreachedPassword(password: string): Promise<boolean> {
  try {
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password))
    const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' }, // hides how many matches the prefix has
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return false
    const suffix = hash.slice(5)
    return (await res.text()).split('\n').some((line) => {
      const [candidate, count] = line.trim().split(':')
      return candidate === suffix && Number(count) > 0 // padding rows have a count of 0
    })
  } catch {
    return false
  }
}

export async function assertPasswordNotBreached(password: string): Promise<void> {
  if (await isBreachedPassword(password)) throw new BreachedPasswordError()
}
