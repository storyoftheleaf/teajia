// A space Teajia set up, told as a letter (Adrian, 2026-12-25, picked "The
// letter" from three looks): what they had, what they asked for, the
// challenge and what came of it, in words and photographs in the order they
// are read. Adrian, 2026-12-24: "I should probably talk about the unique
// challenges and what they were asking for to integrate into this."
//
// It lives beside the space's other words (tea_space_pages.letter, migration
// 0209), so another project is written through set_my_tea_space_page with no
// change to the site. Only the site's own people write one (teaSpacePages.ts).

export const LETTER_PARTS_MAX = 24;
export const LETTER_PHOTO_SHAPES = ['cover', 'band', 'beside', 'wide'] as const;
type PhotoShape = (typeof LETTER_PHOTO_SHAPES)[number];

export type LetterPart =
  | { kind: 'words'; kicker: string | null; lead: string | null; text: string | null }
  | { kind: 'photo'; shape: PhotoShape; photo: string; heading: string | null; line: string | null };

type Read = { letter: LetterPart[] } | { error: string };

/** Read a letter as given, or say in one line why it can't be kept. */
export function readLetter(value: unknown, photoAllowed: (url: string) => boolean): Read {
  if (value === null) return { letter: [] };
  if (!Array.isArray(value)) return { error: 'Give the letter as a list of its parts.' };
  if (value.length > LETTER_PARTS_MAX) return { error: `Up to ${LETTER_PARTS_MAX} parts in a letter.` };
  const letter: LetterPart[] = [];
  for (const [index, part] of value.entries()) {
    const given = (part && typeof part === 'object' ? part : {}) as Record<string, unknown>;
    const said: Record<string, string | null> = {};
    for (const [field, max] of [['kicker', 60], ['lead', 400], ['text', 900], ['heading', 60], ['line', 240]] as const) {
      const text = given[field] ?? '';
      if (typeof text !== 'string') return { error: 'Write the words of the letter as text.' };
      if (text.trim().length > max) return { error: `Keep each ${field} under ${max} characters.` };
      if (/https?:\/\//i.test(text)) return { error: 'Leave links out of the letter.' };
      said[field] = text.trim().replace(/\s+/g, ' ') || null;
    }
    if (given.kind === 'words') {
      if (!said.lead && !said.text) return { error: 'Each words part has a lead or a text.' };
      letter.push({ kind: 'words', kicker: said.kicker, lead: said.lead, text: said.text });
    } else if (given.kind === 'photo') {
      const shape = LETTER_PHOTO_SHAPES.find(known => known === given.shape);
      if (!shape) return { error: `Each photo part has a shape: ${LETTER_PHOTO_SHAPES.join(', ')}.` };
      if (shape === 'cover' && index > 0) return { error: 'The cover comes first.' };
      if (typeof given.photo !== 'string' || !photoAllowed(given.photo)) return { error: 'One of those photographs is not this space’s own.' };
      letter.push({ kind: 'photo', shape, photo: given.photo, heading: said.heading, line: said.line });
    } else {
      return { error: 'Each part of the letter is words or a photo.' };
    }
  }
  return { letter };
}

/** The letter as kept, or none. */
export function storedLetter(value: string | null | undefined): LetterPart[] {
  if (!value) return [];
  try {
    const parts = JSON.parse(value);
    return Array.isArray(parts) ? parts : [];
  } catch {
    return [];
  }
}
