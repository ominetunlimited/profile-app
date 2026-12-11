import type { ActivityRecord } from '@/app/activityStore'
import type { VerificationRequest } from '@/app/verificationRequestStore'
import type { ProfessionalReference } from '@/app/referenceStore'
import type { Application } from '@/app/applicationStore'
import type { StoreItem } from '@/app/storeItemStore'

/**
 * §50.9.11 Strategic Growth Journey and §50.9.6 Career Timeline.
 *
 * Two rules keep this honest:
 *  1. A checklist item is done only when a real record proves it. Nobody ticks their own box, so the
 *     list can never be a game of self-reporting (§48.0: an inference is never a verified fact).
 *  2. The timeline is built only from things that happened. Nothing is invented to fill a gap, and a
 *     quiet month is simply quiet. Nothing here ranks anyone or compares them to anyone (§17.1).
 */

export interface JourneyData {
  activities: ActivityRecord[]
  verifications: VerificationRequest[]
  references: ProfessionalReference[]
  applications: Application[]
  storeItems: StoreItem[]
}

export interface ChecklistItem { id: string; label: string; done: boolean; to: string }
export interface Checklist { stage: string; heading: string; prompt: string; items: ChecklistItem[] }

const RECORD = '/home'

// Case-insensitive: the composer stores display names ('Project'), but older records may not match exactly.
const has = (a: ActivityRecord[], types: string[]) => { const t = types.map((x) => x.toLowerCase()); return a.some((x) => t.includes((x.type ?? '').toLowerCase())) }
const withCollaborators = (a: ActivityRecord[]) => a.some((x) => x.collaborators.length > 0)
const withSkills = (a: ActivityRecord[]) => a.some((x) => x.skills.length > 0)
const withTools = (a: ActivityRecord[]) => a.some((x) => x.tools.length > 0)

/**
 * One list per journey stage. Each item is the stage's governing prompt (§50.9.5a) made concrete as a
 * checkable action. §50.9.5a is the source of truth: if the two ever disagree, change this to match it.
 */
export function checklistFor(journeyStage: string, d: JourneyData): Checklist | null {
  const a = d.activities
  const asked = d.verifications.length > 0
  const applied = d.applications.length > 0
  const published = d.storeItems.some((i) => i.status === 'published')
  const received = d.references.some((r) => r.status === 'completed')
  const item = (id: string, label: string, done: boolean, to: string): ChecklistItem => ({ id, label, done, to })

  switch (journeyStage) {
    case 'Foundation / Pre-university':
      return { stage: journeyStage, heading: 'Start your record', prompt: 'What are you curious about?', items: [
        item('first', 'Record one thing you made or learned', a.length >= 1, RECORD),
        item('skill', 'Name a skill you used', withSkills(a), RECORD),
      ] }
    case 'Year 1 (Bachelor’s / Poly / Diploma)':
      return { stage: journeyStage, heading: 'Your first year', prompt: 'What have you started?', items: [
        item('project', 'Record one class project or lab assignment worth keeping', has(a, ['Project', 'Skill Demonstration']), RECORD),
        item('society', 'Record joining a society, club or competition', has(a, ['Event Participation', 'Volunteer Work', 'Collaboration']), RECORD),
        item('collab', 'Tag a classmate as a collaborator on group work', withCollaborators(a), RECORD),
      ] }
    case 'Year 2':
    case 'Year 3':
      return { stage: journeyStage, heading: 'Building depth', prompt: 'What are you building on?', items: [
        item('three', 'Have three recorded pieces of work', a.length >= 3, RECORD),
        item('tools', 'Tag the tools you used on something', withTools(a), RECORD),
        item('skills', 'Tag skills across your work', withSkills(a), RECORD),
        item('intern', 'Apply for an internship or placement', applied, '/opportunities'),
      ] }
    case 'Final Year':
      return { stage: journeyStage, heading: 'Getting ready to be verified', prompt: 'What is ready to be verified?', items: [
        item('capstone', 'Record your capstone or thesis project', has(a, ['Project', 'Publication']), RECORD),
        item('intern', 'Record an internship or industrial attachment', has(a, ['Work Experience', 'Volunteer Work']), RECORD),
        item('verify', 'Request verification for your strongest piece of work', asked, '/trust-passport'),
        item('apply', 'Apply for a first role', applied, '/opportunities'),
      ] }
    case 'Master’s — Year 1':
      return { stage: journeyStage, heading: 'Finding your question', prompt: 'What question are you pursuing?', items: [
        item('direction', 'Record your research direction or a first piece of coursework', a.length >= 1, RECORD),
        item('advisor', 'Tag your advisor or a lab partner', withCollaborators(a), RECORD),
      ] }
    case 'Master’s — Final Year':
    case 'Postgraduate Diploma':
      return { stage: journeyStage, heading: 'Finishing well', prompt: 'What is ready to defend?', items: [
        item('thesis', 'Record your thesis or applied project', has(a, ['Project', 'Publication']), RECORD),
        item('verify', 'Request institutional verification', asked, '/trust-passport'),
        item('ref', 'Ask your supervisor for a reference', received || d.references.length > 0, '/references'),
      ] }
    case 'PhD — Early Stage':
      return { stage: journeyStage, heading: 'Laying the groundwork', prompt: 'What is your contribution going to be?', items: [
        item('proposal', 'Record your research proposal or literature review', a.length >= 1, RECORD),
        item('super', 'Tag your supervisor and research partners', withCollaborators(a), RECORD),
      ] }
    case 'PhD — Final Stage':
      return { stage: journeyStage, heading: 'Proving it', prompt: 'What have you proven?', items: [
        item('pubs', 'Record each publication, presentation or patent as it happens', has(a, ['Publication', 'Achievement']), RECORD),
        item('verify', 'Request institutional verification of your thesis defence', asked, '/trust-passport'),
        item('ref', 'Collect a reference from your supervisor', received, '/references'),
      ] }
    case 'Just starting out':
      return { stage: journeyStage, heading: 'Your first pieces', prompt: 'What did you make?', items: [
        item('first', 'Record your first piece of work', a.length >= 1, RECORD),
        item('tools', 'Note the tools and materials you used', withTools(a), RECORD),
      ] }
    case 'Building a body of work':
      return { stage: journeyStage, heading: 'Your body of work', prompt: 'What is your strongest piece?', items: [
        item('three', 'Have three recorded pieces of work', a.length >= 3, RECORD),
        item('collab', 'Credit anyone you worked with', withCollaborators(a), RECORD),
        item('cv', 'Review your portfolio', a.length >= 1, '/career/portfolio/designer'),
      ] }
    case 'Already taking on clients or selling':
      return { stage: journeyStage, heading: 'Earning a reputation', prompt: 'Who can vouch for you?', items: [
        item('ref', 'Ask a client for a reference tied to real work', d.references.length > 0, '/references'),
        item('listing', 'Publish a listing in your Store', published, '/store'),
        item('record', 'Record a client project', has(a, ['Project', 'Trade Job', 'Work Experience']), RECORD),
      ] }
    default:
      return null
  }
}

export interface TimelineEntry { id: string; at: string; kind: 'work' | 'verification' | 'reference' | 'application' | 'store'; title: string; detail: string }

/** §50.9.6, newest first, only from records that exist. */
export function buildTimeline(d: JourneyData): TimelineEntry[] {
  const out: TimelineEntry[] = []
  for (const a of d.activities) out.push({ id: `a-${a.id}`, at: a.createdAt, kind: 'work', title: a.title, detail: `${a.type} recorded` })
  for (const v of d.verifications) {
    out.push({ id: `vs-${v.id}`, at: v.submittedAt, kind: 'verification', title: `${v.moduleName} requested`, detail: `Sent to ${v.issuerName}` })
    if (v.status === 'verified' && v.decidedAt) out.push({ id: `vd-${v.id}`, at: v.decidedAt, kind: 'verification', title: `${v.moduleName} confirmed`, detail: `Confirmed by ${v.issuerName}` })
  }
  for (const r of d.references) if (r.status === 'completed') out.push({ id: `r-${r.id}`, at: r.issuedAt, kind: 'reference', title: `Reference from ${r.refereeName}`, detail: `About: ${r.evidenceTitle}` })
  for (const p of d.applications) out.push({ id: `p-${p.id}`, at: p.submittedAt, kind: 'application', title: 'Applied for a role', detail: 'Applied with your verified PROFILE' })
  for (const s of d.storeItems) if (s.status === 'published') out.push({ id: `s-${s.id}`, at: s.createdAt, kind: 'store', title: `Published: ${s.title}`, detail: 'Listed in your Store' })
  return out.filter((e) => e.at).sort((a, b) => b.at.localeCompare(a.at))
}

/** The next thing worth doing on the journey, or null when the list is complete or there is none. */
export function nextJourneyAction(journeyStage: string, d: JourneyData): { stage: string; label: string; to: string; prompt: string } | null {
  const c = checklistFor(journeyStage, d)
  const next = c?.items.find((i) => !i.done)
  return c && next ? { stage: c.stage, label: next.label, to: next.to, prompt: c.prompt } : null
}
