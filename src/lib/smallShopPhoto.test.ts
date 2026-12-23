import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { smallShopPhoto } from './smallShopPhoto';

const FOLDER = 'public/photos/shop-teas';

describe('the small copy of a shop photo', () => {
  it('is asked for only where one is made', () => {
    expect(smallShopPhoto('/photos/shop-teas/wild-bulang-1990-leaf.webp?v=2')).toBe('/photos/shop-teas/480/wild-bulang-1990-leaf.webp?v=2');
    expect(smallShopPhoto('/photos/shop-teas/480/wild-bulang-1990-leaf.webp')).toBe('/photos/shop-teas/480/wild-bulang-1990-leaf.webp');
    expect(smallShopPhoto('https://media.teajia.co/a/leaf.jpg?v=1')).toBe('https://media.teajia.co/a/leaf.jpg?v=1');
  });

  it('is there for every shop photo (run: python3 scripts/shop-photo-small.py)', () => {
    const photos = readdirSync(FOLDER).filter(name => name.endsWith('.webp'));
    const missing = photos.filter(name => !existsSync(`${FOLDER}/480/${name}`));
    expect(missing).toEqual([]);
    expect(photos.filter(name => statSync(`${FOLDER}/480/${name}`).size > statSync(`${FOLDER}/${name}`).size)).toEqual([]);
  });
});
