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
  'Designing a tea space': 'A whole space made for tea, from a home tea room to a resort tea house: its purpose, its look, antique teaware found across Asia, the teas, and a team that can serve them.',
  'Tea for a business': 'A hotel, retreat, café or studio that wants a tea menu sourced for its guests, kept in stock, and staff trained to brew, serve and teach it. Or a tea shop of your own.',
  'A ceremony or gathering': 'Tea poured for a retreat, a private dinner or a celebration, for a few guests or forty.',
  'A journey to the source': 'Travel to the tea mountains of Taiwan, Yunnan or Fujian: the farms, the makers, and teas that never reach export.',
  'Hosting a table': 'You would like to pour for friends or guests, with the teas and tools to run it.',
  'A tea or an order': 'Ask how a tea tastes, find one you had at a table, or sort out an order.',
  'Writing or photographs': 'A tea story, an interview or pictures you would like to see in the magazine.',
  'Something else': 'A question, an idea, or simply to say hello.',
};

export type InquiryOption = typeof INQUIRY_OPTIONS[number];
