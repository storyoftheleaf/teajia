// The style a tea's own name places it in: Rougui and Da Hong Pao are Wuyi rock
// tea, Mi Lan Xiang is Dancong, Liu Bao is Liu Bao. Read from the Wisdom Base's
// style pages (shared/teaStyles.json, written by `npm run tea-reference:pages`),
// never from where the tea grew. The shop list's square shows it when a tea has
// no year (Adrian, 2026-12-19: "If there is no date on the tea, maybe there can be
// the type of tea... oolong is actually yancha").
import styles from './teaStyles.json';
import { FAMILY, shopTagOfType, words } from './shopTagPath';

interface TeaStyle { id: string; parent: string; word: string; names: string[]; nativeName?: string }

const INDEX = (styles as TeaStyle[]).map(style => ({
  ...style,
  phrases: style.names.map(words).filter(phrase => phrase.trim()),
}));

/** A tea whose name does not say its style, placed in one by Adrian's own word. */
const STYLE_OF_LOT: Record<string, string> = {
  // Bamboo Leaf Old Tea: "This tea is a Liu Bao" (Adrian, 2026-11-30; src/wisdom/reference/lotNames.ts).
  '7400ece7-a8ed-4328-b462-ac18178b9dfa': 'liu-bao',
};
export const styleOfLot = (productId: string | null | undefined): string | null => (productId && STYLE_OF_LOT[productId]) || null;

interface StyledTea { id?: string | null; name?: string | null; chineseName?: string | null; type?: string | null }

/**
 * The style a tea sits in, or null. The tea's type must be the style's family (a
 * Rougui on the Oolong shelf), and a style its type already says (Shou on the Shou
 * shelf) is left out. The longest name the tea carries wins.
 */
function teaStyle(tea: StyledTea): TeaStyle | null {
  const typeWords = words(tea.type ?? '').trim().split(' ');
  const family = typeWords.map(word => FAMILY[word]).find(Boolean);
  if (!family) return null;
  const lot = styleOfLot(tea.id);
  if (lot) return INDEX.find(style => style.id === lot) ?? null;
  const name = words(tea.name ?? '');
  let best: { style: TeaStyle; length: number } | null = null;
  for (const style of INDEX) {
    if (style.parent !== family || typeWords.includes(style.id)) continue;
    const native = style.nativeName && tea.chineseName?.includes(style.nativeName) ? style.nativeName.length : 0;
    const length = Math.max(native, ...style.phrases.map(phrase => (name.includes(phrase) ? phrase.length : 0)));
    if (length && (!best || length > best.length)) best = { style, length };
  }
  return best?.style ?? null;
}

/** That style's word: "Yancha" for a Rougui. */
export const teaStyleWord = (tea: StyledTea): string | null => teaStyle(tea)?.word ?? null;

const FAMILY_NAMES: Record<string, string> = {
  green: 'Green tea', white: 'White tea', yellow: 'Yellow tea', oolong: 'Oolong', red: 'Red tea', dark: 'Dark tea', puer: 'Pu’er',
  sheng: 'Sheng pu’er', shou: 'Shou pu’er',
};

/** What a tag is called at the head of its shelf. */
export const shopTagName = (tag: string): string => FAMILY_NAMES[tag] ?? INDEX.find(style => style.id === tag)?.word ?? tag;

/** Every tag a tea carries, widest first: its family, its type, its style. A tea's own name and the name it is given both count. */
export function teaTags({ variant, ...tea }: StyledTea & { variant?: string | null }): string[] {
  const type = shopTagOfType(tea.type ?? '');
  if (!type) return [];
  const style = teaStyle({ ...tea, name: [tea.name, variant].filter(Boolean).join(' · ') });
  return [...new Set([type === 'sheng' || type === 'shou' ? 'puer' : type, type, ...(style ? [style.id] : [])])];
}

