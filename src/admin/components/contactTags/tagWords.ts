import type { Customer, CustomerTag } from '../../types';

/** The word that makes someone a supplier. It is read by the shop, so it is not renamed or cleared as a tag. */
export const SUPPLIER_WORD = 'vendor' as const;

/** The words the contact form offers. They lead the row, in this order. */
export const FORM_TAGS: CustomerTag[] = ['wholesale', 'retail', 'friend', SUPPLIER_WORD, 'vip', 'inactive'];
const FIRST: string[] = FORM_TAGS;

export interface TagWord { tag: string; count: number }

type Tagged = Pick<Customer, 'tags' | 'contact_tags'>;

/**
 * Every tag one person carries, each word once. Tags are kept in two places
 * (the contact form's own list, and the words added on a person's page); to
 * the reader they are one kind of thing.
 */
export function tagsOf(person: Tagged): string[] {
  return [...new Set([...(person.tags ?? []), ...(person.contact_tags ?? [])].map(tag => String(tag).trim().toLowerCase()).filter(Boolean))];
}

/** Every tag in use with how many people carry it: the form's words first, then the most used. */
export function tagWords(people: readonly Tagged[]): TagWord[] {
  const counts = new Map<string, number>();
  for (const person of people) for (const tag of tagsOf(person)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return formTagsFirst([...counts].map(([tag, count]) => ({ tag, count })));
}

/** The form's words in their own order, then the most used. */
export function formTagsFirst(words: TagWord[]): TagWord[] {
  const place = (tag: string) => { const i = FIRST.indexOf(tag); return i < 0 ? FIRST.length : i; };
  return [...words].sort((a, b) => place(a.tag) - place(b.tag) || b.count - a.count || a.tag.localeCompare(b.tag));
}
