import type { InventoryItem } from '../../types';
import type { ComposedEntry } from '../../wisdom/reference/composedEntry';

/** Longer than this and a paragraph is two thoughts: the shop's own entries run to about sixty words. */
const LONG = 380;
// A picture-sign, its skin tone, and what joins several into one.
const SIGNS = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{1F1E6}-\u{1F1FF}\u200D\uFE0F]+/gu;

/** One block of a shop's words as paragraphs of a few sentences each, every sentence kept and in order. */
function paragraphsOf(block: string): string[] {
  const parts: string[] = [];
  for (const sentence of block.match(/[^.!?]+(?:[.!?]+["\u201d')]*\s*|$)/g) ?? []) {
    const last = parts.length - 1;
    if (last >= 0 && parts[last].length + sentence.length <= LONG) parts[last] += sentence;
    else parts.push(sentence);
  }
  // A last line of a word or two stands with what it follows.
  if (parts.length > 1 && parts[parts.length - 1].trim().length < 60) parts.splice(-2, 2, parts.slice(-2).join(''));
  return parts.map(part => part.trim()).filter(Boolean);
}

/**
 * A tea from a seller's own shop on the shop's own tea page (Adrian,
 * 2027-01-01: "even the layout for the descriptions"). Its words stand where a
 * written entry stands and read the same way, and what Tea Wisdom knows of its
 * kind is closed under them, as on every tea. Undefined with nothing to say.
 */
export function entryFromWords(item: Pick<InventoryItem, 'id' | 'seller' | 'description'>, opens: readonly string[]): ComposedEntry | undefined {
  if (!item.seller) return undefined;
  const texts = (item.description ?? '').replace(SIGNS, '').split(/\n{2,}/)
    .flatMap(block => /\n- |^- /.test(block) ? [block.trim()] : paragraphsOf(block.replace(/[ \t]{2,}/g, ' ').trim())).filter(Boolean);
  if (!texts.length) return undefined;
  return {
    productId: item.id,
    paragraphs: texts.map((text, at) => ({ layer: 'lot' as const, text, ...(at === 0 && { label: 'The tea' }), ...(at === texts.length - 1 && { opens }) })),
    missing: [],
  };
}
