/**
 * The kinds of teaware, one list for the public shop and Stock, in the order
 * the shop shows them. A piece's `teaware_category` holds the id; Curate and
 * imports may write it with a capital, or a kind of their own ("Gaiwan").
 */
export const TEAWARE_KINDS = [
  { id: 'pot', label: 'Pots & Kettles', short: 'Pots', one: 'Pot' },
  { id: 'cup', label: 'Cups & Bowls', short: 'Cups', one: 'Cup' },
  { id: 'tray', label: 'Trays & Mats', short: 'Trays', one: 'Tray' },
  { id: 'accessory', label: 'Accessories', short: 'Accessories', one: 'Accessory' },
  { id: 'decorative', label: 'Decorative', short: 'Decor', one: 'Decorative' },
  { id: 'storage', label: 'Storage', short: 'Storage', one: 'Storage' },
] as const;

const known = (category: string | null | undefined) => TEAWARE_KINDS.find(kind => kind.id === category?.trim().toLowerCase());
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** The id a written kind stands for ('Pot' is 'pot'), else the word as written. */
export function teawareKindId(category: string | null | undefined): string {
  return known(category)?.id ?? category?.trim() ?? '';
}

/** What a group of these pieces is called ("Pots & Kettles"); '' when no kind is written. */
export function teawareGroupLabel(category: string | null | undefined): string {
  return known(category)?.label ?? capital(category?.trim() ?? '');
}

/** What one piece is ("Pot"); '' when no kind is written. */
export function teawareKindLabel(category: string | null | undefined): string {
  return known(category)?.one ?? capital(category?.trim() ?? '');
}
