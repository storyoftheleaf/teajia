import { describe, expect, it } from 'vitest';
import { tagsOf, tagWords } from './tagWords';

describe('the tag words over the customer list', () => {
  it('reads both places a tag is kept as one word', () => {
    expect(tagsOf({ tags: ['friend', 'VIP'] as never, contact_tags: ['friend', 'loves puer'] })).toEqual(['friend', 'vip', 'loves puer']);
  });

  it('counts people, not mentions, with the form\'s words first and then the most used', () => {
    expect(tagWords([
      { tags: ['friend'], contact_tags: ['friend', 'bali', 'loves puer'] },
      { tags: ['retail'], contact_tags: ['loves puer'] },
      { tags: [], contact_tags: ['aged white'] },
    ])).toEqual([
      { tag: 'retail', count: 1 }, { tag: 'friend', count: 1 },
      { tag: 'loves puer', count: 2 }, { tag: 'aged white', count: 1 }, { tag: 'bali', count: 1 },
    ]);
  });
});
