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
  'Designing a tea space',
  'Tea for a business',
  'A ceremony or gathering',
  'A journey to the source',
  'Hosting a table',
  'A tea or an order',
  'Writing or photographs',
  'Something else',
] as const;

/**
 * The line under each topic: why someone would choose it, drawn from what
 * Teajia actually offers (/advise, /for-your-space, the spaces and journeys
 * in adviseProjects), never the topic again (Adrian, 2026-12-15: a tea space
 * "could be a whole design job").
 */
export const NOTE_TOPIC_LINES: Record<typeof NOTE_TOPICS[number], string> = {
  'Designing a tea space': 'From home tea room to resort: look, antiques, teas, team.',
  'Tea for a business': 'Tea menu, stock and trained staff for a hotel, café or shop.',
  'A ceremony or gathering': 'Tea poured for a retreat, a dinner or a celebration.',
  'A journey to the source': 'The tea mountains of Taiwan, Yunnan or Fujian.',
  'Hosting a table': 'Pour for friends or guests, with the teas and tools.',
  'A tea or an order': 'How a tea tastes, one you had at a table, or an order.',
  'Writing or photographs': 'A story, an interview or pictures for the magazine.',
  'Something else': 'A question, an idea, or simply hello.',
};

export type InquiryOption = typeof INQUIRY_OPTIONS[number];
