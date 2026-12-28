/**
 * Keeps onboarding answers on this device so closing the tab loses nothing.
 * Photos are not stored (too large); they are uploaded when the record is saved.
 */
const PREFIX = 'profile:onboarding-draft:'

export interface OnboardingDraft {
  step: number
  name: string
  role: string
  place: string
  work: string
  detail: string
  skillsInput: string
  idMethod: number | null
  recordPosted: boolean
}

export function loadOnboardingDraft(owner: string): Partial<OnboardingDraft> {
  if (!owner) return {}
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PREFIX + owner) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Partial<OnboardingDraft>) : {}
  } catch {
    return {}
  }
}

export function saveOnboardingDraft(owner: string, draft: OnboardingDraft): void {
  if (!owner) return
  try {
    localStorage.setItem(PREFIX + owner, JSON.stringify(draft))
  } catch {
    /* storage blocked or full: the flow still works, it just cannot resume */
  }
}

export function clearOnboardingDraft(owner: string): void {
  try {
    localStorage.removeItem(PREFIX + owner)
  } catch {
    /* ignore */
  }
}
