import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { smallShopPhoto, spacePhotoSet, tinyPhoto } from './smallShopPhoto';

const PHOTOS = 'public/photos';

describe('the small copies of the site photos', () => {
  it('are asked for only where one is made', () => {
    expect(smallShopPhoto('/photos/shop-teas/wild-bulang-1990-leaf.webp?v=2')).toBe('/photos/shop-teas/640/wild-bulang-1990-leaf.webp?v=2');
    expect(smallShopPhoto('/photos/shop-teas/640/wild-bulang-1990-leaf.webp')).toBe('/photos/shop-teas/640/wild-bulang-1990-leaf.webp');
    expect(smallShopPhoto('https://media.teajia.co/a/leaf.jpg?v=1')).toBe('https://media.teajia.co/a/leaf.jpg?v=1');
    expect(tinyPhoto('/photos/shop-teas/wild-bulang-1990-leaf.webp?v=2')).toBe('/photos/shop-teas/240/wild-bulang-1990-leaf.webp?v=2');
    expect(tinyPhoto('/photos/shop-teas/640/wild-bulang-1990-leaf.webp')).toBe('/photos/shop-teas/240/wild-bulang-1990-leaf.webp');
    expect(tinyPhoto('/photos/pour-leaves/red.jpg')).toBe('/photos/pour-leaves/240/red.jpg');
    expect(tinyPhoto('https://media.teajia.co/a/leaf.jpg?v=1')).toBe('https://media.teajia.co/a/leaf.jpg?v=1');
    expect(spacePhotoSet('/photos/tea-spaces/cabinet.webp')).toBe('/photos/tea-spaces/640/cabinet.webp 640w, /photos/tea-spaces/1000/cabinet.webp 1000w, /photos/tea-spaces/cabinet.webp 1600w');
    expect(spacePhotoSet('/photos/tea-spaces/cabinet-sm.webp')).toBeUndefined();
    expect(spacePhotoSet('https://media.teajia.co/a/room.jpg')).toBeUndefined();
  });

  it.each([['shop-teas', 640], ['shop-teas', 240], ['pour-leaves', 240], ['tea-spaces', 1000], ['tea-spaces', 640]])(
    'are there for every photo in %s at %i (run: python3 scripts/shop-photo-small.py)', (folder, size) => {
      const photos = readdirSync(`${PHOTOS}/${folder}`).filter(name => /\.(webp|jpg)$/.test(name) && !name.endsWith('-sm.webp'));
      expect(photos.length).toBeGreaterThan(0);
      expect(photos.filter(name => !existsSync(`${PHOTOS}/${folder}/${size}/${name}`))).toEqual([]);
      expect(photos.filter(name => statSync(`${PHOTOS}/${folder}/${size}/${name}`).size > statSync(`${PHOTOS}/${folder}/${name}`).size)).toEqual([]);
    });
});
