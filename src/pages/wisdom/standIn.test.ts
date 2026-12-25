import { describe, expect, it } from 'vitest';
import { buildWeb } from '../../wisdom/web';
import { pictureOf } from './WisdomPlate';
import { withPagePhoto } from './wisdomPhotos';

// Tie Guan Yin has no picture of its own: it stands on the rolled oolong leaf, never the dark strip, and only until a tea made from it has a photo.
const tea = (image?: string) => [{ id: 'x', name: 'X', href: '/x', type: 'Oolong', notes: [], plants: ['tie-guan-yin'], image }];

describe('a placeholder leaf', () => {
  it('stands in while there is no photo, and gives way to the first real one', () => {
    const before = buildWeb(tea());
    expect(pictureOf(before, 'tie-guan-yin')).toBeUndefined();
    expect(before.N.get('tie-guan-yin')?.leaf).toBe('/photos/pour-leaves/oolong-rolled.jpg');
    expect(pictureOf(buildWeb(tea('/real.jpg')), 'tie-guan-yin')).toBe('/real.jpg');
  });

  it('gives way to the photo Adrian puts on the page, which leads over a tea photo', () => {
    expect(pictureOf(buildWeb(tea('/real.jpg'), { 'tie-guan-yin': '/mine.jpg' }), 'tie-guan-yin')).toBe('/mine.jpg');
  });

  it('keeps every other page when one photo is added or taken off', () => {
    const one = withPagePhoto({}, 'anxi', { url: 'a.jpg' });
    const two = withPagePhoto(one, 'luxi', { url: 'l.jpg' });
    expect(Object.keys(two.photos!)).toEqual(['anxi', 'luxi']);
    expect(Object.keys(withPagePhoto(two, 'anxi', null).photos!)).toEqual(['luxi']);
  });
});
