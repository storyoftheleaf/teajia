/** True when the name Adrian gave a tea is a real name apart from its product name (not empty, "unknown" or the same). */
export const hasOwnGivenName = (givenName: string, productName: string): boolean =>
  Boolean(givenName.trim()) && !/^unknown$/i.test(givenName.trim()) && givenName.trim() !== productName.trim();
