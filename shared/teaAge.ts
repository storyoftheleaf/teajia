/**
 * A tea's age, worked out from its year each time it is shown, so the words are
 * right every January with nothing to edit (Adrian's tea pages, 2026-12-25).
 *
 * An entry in data/tea-reference/entries/ marks this lot's age as
 * `{age 1990} years`, or `{Age 1990} years` where it opens a sentence, and the
 * page prints "thirty-six years". A decade (`about {age 1990s} years`) reads to
 * the nearest ten from the decade's middle. Everything that shows an entry's
 * words goes through `withAges`.
 */
const MARK = /\{([Aa])ge (\d{4})(s?)\}( years)?/g;

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 36 reads "thirty-six"; 106 reads "one hundred and six". */
export function numberInWords(value: number): string {
  if (value < 20) return ONES[value];
  if (value < 100) return `${TENS[Math.floor(value / 10)]}${value % 10 ? `-${ONES[value % 10]}` : ''}`;
  const rest = value % 100;
  return `${ONES[Math.floor(value / 100)]} hundred${rest ? ` and ${numberInWords(rest)}` : ''}`;
}

/** The text with every age mark written out as it stands in `year`. */
export function withAges(text: string, year: number = new Date().getUTCFullYear()): string {
  return text.replace(MARK, (_mark, letter: string, made: string, decade: string, years = '') => {
    const since = year - Number(made);
    const age = Math.max(0, decade ? Math.round((since - 5) / 10) * 10 : since);
    const words = numberInWords(age);
    return `${letter === 'A' ? words.charAt(0).toUpperCase() + words.slice(1) : words}${years && age === 1 ? ' year' : years}`;
  });
}

const NUMBER = `(?:one hundred(?: and [a-z-]+)?|(?:${TENS.slice(2).join('|')})(?:-(?:${ONES.slice(1, 10).join('|')}))?|${ONES.slice(1).join('|')})`;
/** The ways an entry says how old this lot is, with the number written in by hand. */
const HAND_WRITTEN = new RegExp([
  `(?<!\\balready )\\b${NUMBER} years? (?:have passed|old|since|ago|on\\b|to rest|to change|in storage|behind it|past its making)`,
  `\\b(?:has|have) (?:now |since )?(?:had|kept) (?:about |some )?${NUMBER} (?:real )?years?`,
  `\\bgives (?:it|them) ${NUMBER} years?`,
  `\\b(?:been )?kept (?:as loose leaf )?for ${NUMBER} years?`,
  // "At nine years" opens a clause; "put it at ten years" is the trade's own mark.
  `(?<=^|[.!?] |\\band |\\bso )at (?:about )?${NUMBER}(?: years?\\b| it\\b)`,
].join('|'), 'gi');

/**
 * What is wrong with how an entry's text says its age: an age written in by hand,
 * which goes stale on 1 January, or a mark from before the tea was made. Never
 * looks at today's date, so a check built on it cannot fail because of one.
 */
export function ageProblems(text: string, recordYear: string | number | null | undefined): string[] {
  const made = /^(\d{4})s?$/.exec(String(recordYear ?? '').trim());
  if (!made) return [...text.matchAll(MARK)].map(mark => `"${mark[0]}" on a tea with no year`);
  const marks = [...text.matchAll(MARK)]
    // A later year is a point the tea passed ("sixteen years past the longest of them").
    .filter(mark => Number(mark[2]) < Number(made[1]))
    .map(mark => `"${mark[0]}" is before this tea was made, ${recordYear}`);
  const written = [...text.matchAll(HAND_WRITTEN)].map(match => `"${match[0]}" is an age written in by hand; write {age ${recordYear}} for the number`);
  return [...marks, ...written];
}
