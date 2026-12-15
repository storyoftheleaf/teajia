export type AdviseView = 'main' | 'projects' | 'project-detail';

export type AdviseProjectType = 'space' | 'event' | 'journey';

export interface AdviseProject {
  id: string;
  name: string;
  type: AdviseProjectType;
  location: string;
  description: string;
  work: string;
  result: string;
  featured: boolean;
  /** Hero image URL. Falls back to a coloured wash if absent. */
  heroImage?: string;
  /** Gallery image URLs. The gallery section only renders when this has items. */
  gallery?: string[];
}

export interface InquiryFormData {
  name: string;
  email: string;
  location: string;
  whatsapp: string;
  interests: string[];
  vision: string;
  referral: string;
  timestamp?: string;
}

export const INQUIRY_OPTIONS = [
  'A session or practice guidance',
  'Space design or tea integration',
  'An event or group experience',
  'Tea sourcing',
  'A sourcing journey',
  'Something else',
] as const;

/** What a note from the contact page can be about. The chosen words travel in `interests`. */
export const NOTE_TOPICS = [
  'A tea or an order',
  'A tea space',
  'Hosting a table',
  'Tea for a business',
  'Writing or photographs',
  'Something else',
] as const;

/** The line under each topic, so a person knows what it covers (Adrian, 2026-12-15). */
export const NOTE_TOPIC_LINES: Record<typeof NOTE_TOPICS[number], string> = {
  'A tea or an order': 'A tea you saw, a sample, or an order.',
  'A tea space': 'Opening one, or bringing tea to the one you have.',
  'Hosting a table': 'Pouring for others, with Teajia behind you.',
  'Tea for a business': 'Tea for a café, hotel, studio or shop.',
  'Writing or photographs': 'A story or pictures to share here.',
  'Something else': 'Anything at all.',
};

export type InquiryOption = typeof INQUIRY_OPTIONS[number];
