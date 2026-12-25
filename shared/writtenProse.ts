/** Imported records carry an HTML comment ("No lore yet") where nobody has written anything. It is a gap, never words to show. */
export function writtenProse(value?: string | null): string {
  const text = value ?? '';
  return /^\s*<!--(?:(?!-->)[\s\S])*-->\s*$/.test(text) ? '' : text;
}
