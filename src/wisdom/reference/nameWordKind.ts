/**
 * The small word printed over a name word's page (/wisdom/grade/:id). Those pages
 * share one stored kind, `leaf_grade`, but few of them are grades: jasmine tea is a
 * kind of tea, and organic or a scent is neither. A page says "Leaf grade" or "Kind
 * of tea" only when it is listed here; any other is a "Mark", the word its section
 * already uses. "Kind of tea" stands until Adrian chooses his own word.
 */
const LEAF_GRADES: ReadonlySet<string> = new Set(['gong-ting', 'gongjian', 'jia-ji', 'tian-jian', 'yi-ji']);

const KINDS_OF_TEA: ReadonlySet<string> = new Set([
  // Scented, or made inside a fruit
  'jasmine-tea', 'osmanthus-scented', 'suan-gan-cha', 'xiao-qing-gan',
  // Pressed or packed in one known way. A word for a shape alone (tuo cha, iron cake,
  // seven-son cake) does not say what the tea is, so it is a mark.
  'bamboo-tube', 'basket-tea', 'fu-brick', 'hua-juan', 'kang-brick',
  // Named for its years
  'aged-liu-bao', 'aged-tea', 'aged-white-tea',
  // Named for who makes it, or how it is taken
  'butter-tea', 'farmhouse-liu-bao', 'magnolia-scented', 'tangerine-peel', 'zhulan-scented', 'insect-tea', 'oil-tea',
  // Named for the part of the plant it is made of
  'huang-pian', 'old-tea-stems', 'ya-bao',
]);

export function nameWordKind(pageId: string): 'Leaf grade' | 'Kind of tea' | 'Mark' {
  if (LEAF_GRADES.has(pageId)) return 'Leaf grade';
  return KINDS_OF_TEA.has(pageId) ? 'Kind of tea' : 'Mark';
}

/** Every page id listed above, for the test that keeps the lists true. */
export const LISTED_NAME_WORDS: readonly string[] = [...LEAF_GRADES, ...KINDS_OF_TEA];
