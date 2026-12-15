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

/** The line under each topic: why someone would choose it, not the topic again (Adrian, 2026-12-15). */
export const NOTE_TOPIC_LINES: Record<typeof NOTE_TOPICS[number], string> = {
  'A tea or an order': 'Ask how a tea tastes, find one you had at a table, or sort out an order.',
  'A tea space': 'You want a room or a corner for tea, and help with its look, teas and teaware.',
  'Hosting a table': 'You would like to pour for friends or guests, with the teas and tools to run it.',
  'Tea for a business': 'A café, hotel or studio that wants a tea menu, sourcing, or staff who brew it well.',
  'Writing or photographs': 'A tea story, an interview or pictures you would like to see in the magazine.',
  'Something else': 'A question, an idea, or simply to say hello.',
};

export type InquiryOption = typeof INQUIRY_OPTIONS[number];
