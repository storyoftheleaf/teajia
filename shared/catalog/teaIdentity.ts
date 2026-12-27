/** Compare display text only. A comma before a grade is punctuation, but
 * commas inside numbers, accents, grades and years can distinguish two lots. */
const labelWords = (name: string) =>
  name.replace(/[,，](?!\d)/g, ' ').trim().replace(/\s+/g, ' ').toLowerCase();

export const sameTeaName = (a: string, b: string): boolean => labelWords(a) === labelWords(b);

/** True when the name Adrian gave a tea is a real name apart from its product name (not empty, "unknown" or the same). */
export const hasOwnGivenName = (givenName: string, productName: string): boolean =>
  Boolean(givenName.trim()) && !/^unknown$/i.test(givenName.trim()) && givenName.trim() !== productName.trim();
