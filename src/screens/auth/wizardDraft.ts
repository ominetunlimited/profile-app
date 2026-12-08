import { initialWizardState, type WizardState } from './accountCreationTypes'

/**
 * §6.6 state persistence for the sign-up wizard. A refresh, a dropped connection or an interrupted
 * phone browser should not make someone retype their whole identity.
 *
 * What is never stored: passwords, the one-time code, and photos (large, and not needed to resume).
 * Storage is per-tab session storage, so the draft disappears when the tab closes. Because the
 * password is not kept, a restored draft resumes at the step that asks for it, with everything else
 * prefilled, rather than at a later step that would fail without it.
 */
const KEY = 'profile:signup-draft'
const NEVER_STORE: (keyof WizardState)[] = ['password', 'confirmPassword', 'orgPassword', 'orgConfirmPassword', 'otp', 'profilePhoto', 'coverPhoto']

export function saveWizardDraft(s: WizardState): void {
  try {
    if (s.step === 'done' || s.step === 'org-done' || s.step === 'account-type' && !s.accountKind) {
      sessionStorage.removeItem(KEY)
      return
    }
    const copy: Record<string, unknown> = { ...s }
    for (const k of NEVER_STORE) delete copy[k]
    sessionStorage.setItem(KEY, JSON.stringify(copy))
  } catch {
    /* storage unavailable (private mode): the wizard still works, it just cannot resume */
  }
}

export function clearWizardDraft(): void {
  try { sessionStorage.removeItem(KEY) } catch { /* ignore */ }
}

/** Returns a resumable state, or null when there is no draft worth resuming. */
export function loadWizardDraft(): WizardState | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as Partial<WizardState>
    if (!draft || typeof draft !== 'object' || !draft.accountKind) return null
    const merged: WizardState = { ...initialWizardState, ...draft }
    // Resume where the password is asked for; everything entered stays prefilled.
    merged.step = draft.accountKind === 'organisation' ? 'org-info' : 'individual-info'
    return merged
  } catch {
    return null
  }
}
