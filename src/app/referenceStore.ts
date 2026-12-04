import { supabase } from './supabaseClient'
import { createServerTable, persist } from './serverTable'
import { emitEvent } from './eventBus'
import type { RatingLevel, ReferenceCategory } from './referenceTemplates'

/**
 * Professional References (Master Prompt v9 §40.5), stored on the server (migration 0028).
 * Rules enforced by the database, not just this file: a request must link to the requester's own activity; the referee
 * must have a verified identity before accepting or writing; ratings sit in a table only the two people involved can read.
 */
export type ReferenceRequestStatus = 'requested' | 'accepted' | 'declined' | 'completed' | 'withdrawn' | 'expired'

export interface ReferenceRequest {
  id: string
  subjectEmail: string
  refereeEmail: string
  relationship: string
  category: ReferenceCategory
  purpose: string | null
  evidenceActivityId: string
  evidenceTitle: string
  message: string
  status: ReferenceRequestStatus
  requestedAt: string
  respondedAt: string | null
}

export interface ProfessionalReference {
  id: string
  requestId: string
  subjectEmail: string
  refereeEmail: string
  refereeName: string
  relationship: string
  category: ReferenceCategory
  template: string
  evidenceActivityId: string
  evidenceTitle: string
  narrative: string
  overall: RatingLevel | null
  wouldRecommend: boolean | null
  refereeIdentityVerified: boolean
  visibility: 'private' | 'public'
  status: 'completed' | 'withdrawn'
  issuedAt: string
}

interface ReqRow {
  id: string
  subject_email: string
  referee_email: string
  relationship: string
  category: ReferenceCategory
  purpose: string | null
  evidence_activity_id: string
  evidence_title: string
  message: string
  status: ReferenceRequestStatus
  requested_at: string
  responded_at: string | null
}
interface RefRow {
  id: string
  request_id: string
  subject_email: string
  referee_email: string
  referee_name: string
  relationship: string
  category: ReferenceCategory
  template: string
  evidence_activity_id: string
  evidence_title: string
  narrative: string
  overall: RatingLevel | null
  would_recommend: boolean | null
  referee_identity_verified: boolean
  visibility: 'private' | 'public'
  status: 'completed' | 'withdrawn'
  issued_at: string
}
interface EvalRow {
  reference_id: string
  ratings: Partial<Record<string, RatingLevel>>
}

const requests = createServerTable<ReqRow>('reference_requests')
const references = createServerTable<RefRow>('professional_references')
const evaluations = createServerTable<EvalRow>('reference_evaluations')

export function useReferencesVersion(): number {
  return requests.useVersion() + references.useVersion() + evaluations.useVersion()
}
/** False until the first successful read; stays false if the reference tables are not available. */
export const referencesReady = () => requests.ready() && references.ready()

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const toRequest = (r: ReqRow): ReferenceRequest => ({
  id: r.id, subjectEmail: r.subject_email, refereeEmail: r.referee_email, relationship: r.relationship, category: r.category,
  purpose: r.purpose, evidenceActivityId: r.evidence_activity_id, evidenceTitle: r.evidence_title, message: r.message,
  status: r.status, requestedAt: r.requested_at, respondedAt: r.responded_at,
})
const toReference = (r: RefRow): ProfessionalReference => ({
  id: r.id, requestId: r.request_id, subjectEmail: r.subject_email, refereeEmail: r.referee_email, refereeName: r.referee_name,
  relationship: r.relationship, category: r.category, template: r.template, evidenceActivityId: r.evidence_activity_id,
  evidenceTitle: r.evidence_title, narrative: r.narrative, overall: r.overall, wouldRecommend: r.would_recommend,
  refereeIdentityVerified: r.referee_identity_verified, visibility: r.visibility, status: r.status, issuedAt: r.issued_at,
})
const byNewest = <T extends { requestedAt?: string; issuedAt?: string }>(a: T, b: T) => (b.requestedAt ?? b.issuedAt ?? '').localeCompare(a.requestedAt ?? a.issuedAt ?? '')

export const requestsILeftOpen = (email: string) => requests.rows().filter((r) => same(r.subject_email, email)).map(toRequest).sort(byNewest)
export const requestsForMeToWrite = (email: string) => requests.rows().filter((r) => same(r.referee_email, email)).map(toRequest).sort(byNewest)
export const referencesAboutMe = (email: string) => references.rows().filter((r) => same(r.subject_email, email) && r.status === 'completed').map(toReference).sort(byNewest)
export const referencesIWrote = (email: string) => references.rows().filter((r) => same(r.referee_email, email)).map(toReference).sort(byNewest)
/** What anyone may see on a profile: completed, public, narrative and badge only. Ratings are never included. */
export const publicReferencesOf = (email: string) => references.rows().filter((r) => same(r.subject_email, email) && r.status === 'completed' && r.visibility === 'public').map(toReference).sort(byNewest)
export const ratingsFor = (referenceId: string) => evaluations.rows().find((e) => e.reference_id === referenceId)?.ratings ?? {}

export function sendReferenceRequest(input: {
  subjectEmail: string
  refereeEmail: string
  relationship: string
  category: ReferenceCategory
  purpose: string | null
  evidenceActivityId: string
  evidenceTitle: string
  message: string
  subjectName: string
}): Promise<void> {
  const row: ReqRow = {
    id: crypto.randomUUID(), subject_email: input.subjectEmail.toLowerCase(), referee_email: input.refereeEmail.trim().toLowerCase(),
    relationship: input.relationship, category: input.category, purpose: input.purpose, evidence_activity_id: input.evidenceActivityId,
    evidence_title: input.evidenceTitle.slice(0, 200), message: input.message.slice(0, 1000), status: 'requested',
    requested_at: new Date().toISOString(), responded_at: null,
  }
  requests.set([row, ...requests.rows()])
  const { id, requested_at, responded_at, status, ...insertable } = row
  void requested_at; void responded_at; void status
  return persist(requests, () => supabase.from('reference_requests').insert({ id, ...insertable })).then(() =>
    emitEvent('reference_requested', row.referee_email, { deepLink: '/references', vars: { title: row.evidence_title } }),
  )
}

export function respondToReferenceRequest(id: string, status: 'accepted' | 'declined'): Promise<void> {
  const target = requests.rows().find((r) => r.id === id)
  requests.set(requests.rows().map((r) => (r.id === id ? { ...r, status, responded_at: new Date().toISOString() } : r)))
  return persist(requests, () => supabase.rpc('respond_reference_request', { p_id: id, p_status: status })).then(() => {
    if (target) void emitEvent('reference_response', target.subject_email, { deepLink: '/references', vars: { detail: status } })
  })
}

export function withdrawReferenceRequest(id: string): Promise<void> {
  requests.set(requests.rows().map((r) => (r.id === id ? { ...r, status: 'withdrawn' as const } : r)))
  return persist(requests, () => supabase.rpc('withdraw_reference_request', { p_id: id }))
}

export async function submitReference(input: {
  requestId: string
  template: string
  ratings: Partial<Record<string, RatingLevel>>
  narrative: string
  overall: RatingLevel | null
  wouldRecommend: boolean | null
  refereeName: string
}): Promise<void> {
  const target = requests.rows().find((r) => r.id === input.requestId)
  const { error } = await supabase.rpc('submit_reference', {
    p_request_id: input.requestId, p_template: input.template, p_ratings: input.ratings, p_narrative: input.narrative,
    p_overall: input.overall, p_would_recommend: input.wouldRecommend, p_referee_name: input.refereeName,
  })
  if (error) throw new Error(error.message)
  await Promise.all([requests.reload(), references.reload(), evaluations.reload()])
  if (target) void emitEvent('reference_received', target.subject_email, { deepLink: '/references', vars: { title: target.evidence_title } })
}

export function setReferenceVisibility(id: string, visibility: 'private' | 'public'): Promise<void> {
  references.set(references.rows().map((r) => (r.id === id ? { ...r, visibility } : r)))
  return persist(references, () => supabase.rpc('set_reference_visibility', { p_id: id, p_visibility: visibility }))
}

export function withdrawReference(id: string): Promise<void> {
  references.set(references.rows().map((r) => (r.id === id ? { ...r, status: 'withdrawn' as const, visibility: 'private' as const } : r)))
  return persist(references, () => supabase.rpc('withdraw_reference', { p_id: id }))
}
