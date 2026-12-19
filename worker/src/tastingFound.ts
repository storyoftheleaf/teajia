/**
 * "People found": the taste words that tasters of one tea keep choosing
 * (Adrian, 2026-12-15). A guest's journal is private, so a word joins the tea's
 * page only when at least two different people chose it; one person's notes
 * never show on their own. The words come back most found first, with no
 * counts: nothing on the page says how many people tasted.
 */
export const PEOPLE_FOUND_AT_LEAST = 2;

/** The wheel's parts that describe the cup, in the order the page shows them. */
export const CUP_PARTS = ['flavor', 'aroma', 'body', 'finish', 'feeling'] as const;
export type CupPart = typeof CUP_PARTS[number];

export interface FoundTerm { part: CupPart; term: string }

export interface JournalRow { user_id: string; note?: string | null; tasting?: string | null }

function parse(text: string | null | undefined): Record<string, unknown> {
  if (!text) return {};
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' ? value as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

/** The entry's current tasting: `note.tasting` in the new shape, else the old `tasting` column. */
function tastingOf(row: JournalRow): Record<string, unknown> {
  const note = parse(row.note);
  const current = note.tasting;
  return current && typeof current === 'object' ? current as Record<string, unknown> : parse(row.tasting);
}

export function peopleFound(rows: JournalRow[]): FoundTerm[] {
  const people = new Map<string, { part: CupPart; term: string; who: Set<string>; first: number }>();
  let order = 0;
  for (const row of rows) {
    const tasting = tastingOf(row);
    for (const part of CUP_PARTS) {
      const terms = tasting[part];
      if (!Array.isArray(terms)) continue;
      for (const raw of terms) {
        if (typeof raw !== 'string' || !raw.trim()) continue;
        const term = raw.trim();
        const key = `${part}:${term}`;
        const seen = people.get(key) ?? { part, term, who: new Set<string>(), first: order++ };
        seen.who.add(row.user_id);
        people.set(key, seen);
      }
    }
  }
  return [...people.values()]
    .filter(found => found.who.size >= PEOPLE_FOUND_AT_LEAST)
    .sort((a, b) => b.who.size - a.who.size || a.first - b.first)
    .map(({ part, term }) => ({ part, term }));
}
