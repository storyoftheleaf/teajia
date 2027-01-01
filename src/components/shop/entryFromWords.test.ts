import { describe, expect, it } from 'vitest';
import { entryFromWords } from './entryFromWords';

const seller = { slug: 'leafroom', name: 'Leafroom', personSlug: null, shipsTo: ['US'], shipsFrom: 'US' };
const textsOf = (description: string) => entryFromWords({ id: 'a', seller, description }, ['shou:what'])?.paragraphs.map(part => part.text);

describe('a seller\u2019s words as the tea\u2019s entry', () => {
  it('keeps every sentence in order, in paragraphs short enough to read', () => {
    const sentence = 'The leaf opens slowly and the cup turns dark and sweet by the third steep.';
    const words = Array.from({ length: 14 }, (_, n) => `${n}. ${sentence}`.replace('. T', ' t')).join(' ');
    const texts = textsOf(words)!;
    expect(texts.length).toBeGreaterThan(2);
    expect(texts.every(text => text.length <= 460)).toBe(true);
    expect(texts.join(' ')).toBe(words);
  });

  it('labels the first and closes what Tea Wisdom knows under the last', () => {
    const entry = entryFromWords({ id: 'a', seller, description: 'One thought.\n\nAnother thought.' }, ['shou:what'])!;
    expect(entry.paragraphs).toEqual([{ layer: 'lot', text: 'One thought.', label: 'The tea' }, { layer: 'lot', text: 'Another thought.', opens: ['shou:what'] }]);
  });

  it('leaves out picture-signs and keeps lists, numbers and other scripts whole', () => {
    expect(textsOf('Deep and calm. \u{1F422}\u2764\uFE0F Brew it thick, 7g to 100ml. \u9648\u5E74')).toEqual(['Deep and calm. Brew it thick, 7g to 100ml. \u9648\u5E74']);
    expect(textsOf('- One\n- Two')).toEqual(['- One\n- Two']);
  });

  it('is nothing for the shop\u2019s own tea, or for a tea with no words', () => {
    expect(entryFromWords({ id: 'a', description: 'Words.' }, [])).toBeUndefined();
    expect(textsOf(' \u{1F422} ')).toBeUndefined();
  });
});
