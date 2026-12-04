/** Master Prompt v9 §40.5.5: twenty content variations on the one reference schema, not twenty schemas. */
export type ReferenceCategory = 'employment' | 'academic' | 'professional' | 'character' | 'skills' | 'government'

export interface ReferenceTemplate {
  key: string
  label: string
  category: ReferenceCategory
  prompt: string
}

export const REFERENCE_TEMPLATES: ReferenceTemplate[] = [
  { key: 'employment', label: 'Employment Recommendation', category: 'employment', prompt: 'Describe the role they held, what they delivered and how they worked with others.' },
  { key: 'academic', label: 'Academic Recommendation', category: 'academic', prompt: 'Describe their coursework, intellectual curiosity and the quality of their work.' },
  { key: 'internship', label: 'Internship Evaluation', category: 'employment', prompt: 'Describe what they were given to do, how they learned and what they contributed.' },
  { key: 'research', label: 'Research Recommendation', category: 'academic', prompt: 'Describe the research, their method, rigour and independence.' },
  { key: 'graduate-school', label: 'Graduate School Recommendation', category: 'academic', prompt: 'Describe their readiness for advanced study and the evidence behind it.' },
  { key: 'scholarship', label: 'Scholarship Recommendation', category: 'academic', prompt: 'Describe their achievement, character and the difference the award would make.' },
  { key: 'volunteer', label: 'Volunteer Recommendation', category: 'character', prompt: 'Describe the service they gave, how reliably, and the effect it had.' },
  { key: 'membership', label: 'Professional Membership Recommendation', category: 'professional', prompt: 'Describe their standing in the profession and why they merit membership.' },
  { key: 'promotion', label: 'Promotion Recommendation', category: 'employment', prompt: 'Describe the responsibilities they already carry and why the next level fits.' },
  { key: 'immigration', label: 'Immigration Recommendation', category: 'professional', prompt: 'State plainly how you know them, for how long, and what you have seen of their work.' },
  { key: 'government', label: 'Government Recommendation', category: 'government', prompt: 'State your official capacity, how you know them and what you can confirm.' },
  { key: 'confirmation', label: 'Reference Confirmation', category: 'employment', prompt: 'Confirm only what you can personally confirm: role, period and conduct.' },
  { key: 'character', label: 'Character Reference', category: 'character', prompt: 'Describe how you know them and the integrity and reliability you have observed.' },
  { key: 'project', label: 'Project Completion Letter', category: 'skills', prompt: 'Describe the project, their part in it, and how it was delivered.' },
  { key: 'consultancy', label: 'Consultancy Reference', category: 'skills', prompt: 'Describe the engagement, what they advised on and the outcome.' },
  { key: 'freelancer', label: 'Freelancer Recommendation', category: 'skills', prompt: 'Describe the work you commissioned, the quality and how they handled the brief.' },
  { key: 'trade', label: 'Trade Skill Recommendation', category: 'skills', prompt: 'Describe the work they did with their hands, its standard and how they conduct themselves on site.' },
  { key: 'apprenticeship', label: 'Apprenticeship Recommendation', category: 'skills', prompt: 'Describe what they learned, how quickly, and the standard they reached.' },
  { key: 'mentorship', label: 'Mentorship Evaluation', category: 'professional', prompt: 'Describe the mentoring relationship, their growth and how they use guidance.' },
  { key: 'executive', label: 'Executive Recommendation', category: 'employment', prompt: 'Describe their leadership, judgement and the results they were accountable for.' },
]

export const RELATIONSHIPS: Record<ReferenceCategory, string[]> = {
  employment: ['Former employer', 'Current employer', 'Supervisor', 'Manager', 'HR department', 'Project manager', 'Team lead', 'Client'],
  academic: ['Professor', 'Lecturer', 'Head of department', 'Academic supervisor', 'Research advisor', 'Project coordinator'],
  professional: ['Mentor', 'Coach', 'Trainer', 'Industry expert', 'Consultant', 'Professional association'],
  character: ['Community leader', 'Volunteer coordinator', 'NGO lead', 'Verified referee'],
  skills: ['Project collaborator', 'Freelance client', 'Technical lead', 'Creative director', 'Research partner', 'Site supervisor'],
  government: ['Public agency', 'Civil service', 'Licensing authority', 'Professional council'],
}

export const CATEGORY_LABEL: Record<ReferenceCategory, string> = {
  employment: 'Employment',
  academic: 'Academic',
  professional: 'Professional',
  character: 'Character',
  skills: 'Skills',
  government: 'Government',
}

export type RatingLevel = 'excellent' | 'very_good' | 'good' | 'satisfactory' | 'developing'
export const RATING_LABEL: Record<RatingLevel, string> = {
  excellent: 'Excellent',
  very_good: 'Very good',
  good: 'Good',
  satisfactory: 'Satisfactory',
  developing: 'Developing',
}
export const RATING_DIMENSIONS = [
  ['leadership', 'Leadership'],
  ['communication', 'Communication'],
  ['technicalAbility', 'Technical ability'],
  ['professionalEthics', 'Professional ethics'],
  ['reliability', 'Reliability'],
  ['teamwork', 'Teamwork'],
  ['problemSolving', 'Problem solving'],
  ['integrity', 'Integrity'],
] as const
