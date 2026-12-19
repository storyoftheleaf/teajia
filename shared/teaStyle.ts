// The style a tea's own name places it in: Rougui and Da Hong Pao are Wuyi rock
// tea, Mi Lan Xiang is Dancong, Liu Bao is Liu Bao. Read from the Wisdom Base's
// style pages (shared/teaStyles.json, written by `npm run tea-reference:pages`),
// never from where the tea grew. The shop list's square shows it when a tea has
// no year (Adrian, 2026-12-19: "If there is no date on the tea, maybe there can be
// the type of tea... oolong is actually yancha").
import styles from './teaStyles.json';

interface TeaStyle { id: string; parent: string; word: string; names: string[]; nativeName?: string }

const FAMILY: Record<string, string> = {
  oolong: 'oolong', dark: 'dark', red: 'red', black: 'red', white: 'white', green: 'green', yellow: 'yellow',
  sheng: 'puer', shou: 'puer', puer: 'puer',
};

function words(value: string): string {
  return ` ${value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

const INDEX = (styles as TeaStyle[]).map(style => ({
  ...style,
  phrases: style.names.map(words).filter(phrase => phrase.trim()),
}));

/**
 * The style word for a tea, or null. The tea's type must be the style's family (a
 * Rougui on the Oolong shelf), and a style its type already says (Shou on the Shou
 * shelf) is left out. The longest name the tea carries wins.
 */
export function teaStyleWord(tea: { name?: string | null; chineseName?: string | null; type?: string | null }): string | null {
  const typeWords = words(tea.type ?? '').trim().split(' ');
  const family = typeWords.map(word => FAMILY[word]).find(Boolean);
  if (!family) return null;
  const name = words(tea.name ?? '');
  let best: { word: string; length: number } | null = null;
  for (const style of INDEX) {
    if (style.parent !== family || typeWords.includes(style.id)) continue;
    const native = style.nativeName && tea.chineseName?.includes(style.nativeName) ? style.nativeName.length : 0;
    const length = Math.max(native, ...style.phrases.map(phrase => (name.includes(phrase) ? phrase.length : 0)));
    if (length && (!best || length > best.length)) best = { word: style.word, length };
  }
  return best?.word ?? null;
}
