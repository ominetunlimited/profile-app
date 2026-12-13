import { supabase } from './supabaseClient'

/**
 * Direct Connect (Master Prompt v9 §39.13), server side in migration 0030.
 * A verified professional pitches a verified organisation that has opted in to being found. The rules (opt-in,
 * verified sender, rate limit, cooldown, server-computed evidence) are enforced by the database functions called
 * here, not by this file. No email address is ever returned by the directory.
 */
export interface DirectOrg {
  username: string
  legalName: string
  orgType: string | null
  country: string
  city: string | null
  categories: string[]
  responseNote: string | null
}
export type PitchStatus = 'sent' | 'viewed' | 'responded' | 'declined'
export interface PitchEvidence { identity_verified?: boolean; recorded_work?: number; confirmed_records?: number; references?: number }
export interface MyPitch { id: string; orgName: string; orgUsername: string; message: string; evidence: PitchEvidence; status: PitchStatus; createdAt: string; respondedAt: string | null }
export interface ReceivedPitch {
  id: string; senderEmail: string; senderName: string; senderUsername: string | null; senderHeadline: string | null; senderCountry: string | null
  message: string; evidence: PitchEvidence; status: PitchStatus; createdAt: string
}

/** The pitch allowance, mirrored from the database so the screen can say how many are left. The server is the authority. */
export const PITCHES_PER_30_DAYS = 5
export const MIN_PITCH_LENGTH = 40
export const MAX_PITCH_LENGTH = 1500

/** Messages the database writes for people. These are shown as they are; anything else becomes a generic message. */
const HUMAN_SERVER_MESSAGES = [
  'verify your identity', 'couple of sentences', 'under 1,500', 'not open to pitches', '5 pitches', 'already pitched',
  'only individual accounts', 'already been answered',
]
function toMessage(error: { message: string }, fallback: string): string {
  const m = error.message.toLowerCase()
  if (HUMAN_SERVER_MESSAGES.some((k) => m.includes(k))) return error.message
  // eslint-disable-next-line no-console
  console.error('[direct-connect]', error)
  if (m.includes('function') && m.includes('does not exist')) return 'Direct Connect is not available yet.'
  return fallback
}

export async function searchDirectOrgs(query: string, category: string): Promise<DirectOrg[]> {
  const { data, error } = await supabase.rpc('list_direct_connect_orgs', { p_query: query, p_category: category })
  if (error) throw new Error(toMessage(error, 'We could not load organisations just now. Please try again.'))
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    username: String(r.username), legalName: String(r.legal_name), orgType: (r.org_type as string | null) ?? null,
    country: String(r.country ?? ''), city: (r.city as string | null) ?? null,
    categories: (r.categories as string[] | null) ?? [], responseNote: (r.response_note as string | null) ?? null,
  }))
}

export async function sendDirectPitch(orgUsername: string, message: string): Promise<void> {
  const { error } = await supabase.rpc('send_direct_pitch', { p_org_username: orgUsername, p_message: message })
  if (error) throw new Error(toMessage(error, 'We could not send your pitch just now. Your message is still here, so please try again.'))
}

export async function listMyPitches(): Promise<MyPitch[]> {
  const { data, error } = await supabase.rpc('list_my_direct_pitches')
  if (error) throw new Error(toMessage(error, 'We could not load your pitches just now.'))
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id), orgName: String(r.org_name), orgUsername: String(r.org_username ?? ''), message: String(r.message),
    evidence: (r.evidence as PitchEvidence) ?? {}, status: r.status as PitchStatus, createdAt: String(r.created_at), respondedAt: (r.responded_at as string | null) ?? null,
  }))
}

export async function listReceivedPitches(): Promise<ReceivedPitch[]> {
  const { data, error } = await supabase.rpc('list_direct_pitches_received')
  if (error) throw new Error(toMessage(error, 'We could not load pitches just now.'))
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id), senderEmail: String(r.sender_email), senderName: String(r.sender_name), senderUsername: (r.sender_username as string | null) ?? null,
    senderHeadline: (r.sender_headline as string | null) ?? null, senderCountry: (r.sender_country as string | null) ?? null,
    message: String(r.message), evidence: (r.evidence as PitchEvidence) ?? {}, status: r.status as PitchStatus, createdAt: String(r.created_at),
  }))
}

export async function respondToPitch(id: string, status: 'viewed' | 'responded' | 'declined'): Promise<void> {
  const { error } = await supabase.rpc('respond_direct_pitch', { p_id: id, p_status: status })
  if (error) throw new Error(toMessage(error, 'We could not update this pitch just now. Please try again.'))
}

/** How many of the 30-day allowance are left, from the person's own pitch list. The server enforces the real limit. */
export function pitchesLeft(mine: MyPitch[], now: Date = new Date()): number {
  const since = now.getTime() - 30 * 86_400_000
  return Math.max(0, PITCHES_PER_30_DAYS - mine.filter((p) => new Date(p.createdAt).getTime() > since).length)
}
