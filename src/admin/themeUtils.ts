import { normalizeTeaType, type TeaType } from '../wisdom';

// Colour by canonical tea type. Record<TeaType, string> means a missing or
// extra type key is a compile error. Values are looked up through
// normalizeTeaType so a legacy stored spelling (e.g. "Black") still resolves.
const THEME_COLORS: Record<TeaType, string> = {
  Green: '#859F85',
  Yellow: '#D4C586',
  White: '#D6D3CD',
  Oolong: '#C4A484',
  Red: '#A67B70',
  Dark: '#8B8C89',
  Shou: '#5C544E',
  Sheng: '#98A67B',
  Herbal: '#BFA09E',
};

export const getThemeColor = (type: string) => {
  const normalized = normalizeTeaType(type);
  return normalized ? THEME_COLORS[normalized] : '#737373';
};

// Text-legible variant of the type colour. The dot palette above is tuned for a
// small filled swatch; the darkest types (Shou, Dark, default) are too dim to
// read as 13px text on the dark inventory surface, so lift those to a lighter
// tint that keeps the hue but clears the contrast floor.
const THEME_TEXT_OVERRIDES: Partial<Record<TeaType, string>> = {
  Shou: '#9B8F84',
  Dark: '#A7A8A4',
  Red: '#BE9189',
};

const getDarkThemeTextColor = (type: string) => {
  const normalized = normalizeTeaType(type);
  if (normalized && THEME_TEXT_OVERRIDES[normalized]) return THEME_TEXT_OVERRIDES[normalized]!;
  return getThemeColor(type);
};

// The type tints are tuned for espresso. Parchment needs dark ink, while
// the swatch and the always-dark stock strip keep the original hue.
export const getThemeTextColor = (type: string) =>
  normalizeTeaType(type) ? `var(--stock-kind-label, ${getDarkThemeTextColor(type)})` : 'var(--tea-text-sec)';

/** Stock strip surfaces and readable text have different colour needs. */
export const getStockTypeFinish = (type: string) => {
  const normalized = normalizeTeaType(type);
  if (normalized === 'Dark') return { tint: '#9D704E', text: '#C0A086', lightness: '.315' };
  if (normalized === 'Shou') return { tint: '#191A19', text: '#B0ACA6', lightness: '.275' };
  const colour = getDarkThemeTextColor(type);
  return { tint: colour, text: colour, lightness: '.32' };
};
