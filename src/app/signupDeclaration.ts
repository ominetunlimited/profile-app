/** What a person declares when they create an account. The database records it (migration 0033). */
export const MINIMUM_ACCOUNT_AGE = 16 // §8.5

/** Bump a version whenever the wording people agree to changes materially (§27.4). */
export const CONSENT_VERSIONS = { identity_and_conduct: '2026-12-29', privacy_and_data: '2026-12-29' } as const

export interface SignupDeclaration {
  /** ISO date. Individuals only. */
  dateOfBirth?: string
}

export function signupMetadata({ dateOfBirth }: SignupDeclaration) {
  return { consents: CONSENT_VERSIONS, ...(dateOfBirth ? { date_of_birth: dateOfBirth } : {}) }
}
