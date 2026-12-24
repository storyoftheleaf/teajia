import { describe, expect, it } from 'vitest';
import { buildWeb } from '../../wisdom/web';
import { pictureOf } from './WisdomPlate';

// Tie Guan Yin has no picture of its own: it stands on the oolong leaf only until a tea made from it has a photo.
const tea = (image?: string) => [{ id: 'x', name: 'X', href: '/x', type: 'Oolong', notes: [], plants: ['tie-guan-yin'], image }];

describe('a placeholder leaf', () => {
  it('stands in while there is no photo, and gives way to the first real one', () => {
    const before = buildWeb(tea());
    expect(pictureOf(before, 'tie-guan-yin')).toBeUndefined();
    expect(before.N.get('tie-guan-yin')?.leaf).toBe('/photos/pour-leaves/oolong.jpg');
    expect(pictureOf(buildWeb(tea('/real.jpg')), 'tie-guan-yin')).toBe('/real.jpg');
  });
});
