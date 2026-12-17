import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { doorPhoto } from './HomeTeaSpaces';

const DIR = join(__dirname, '../../../public/photos/tea-spaces');

describe('home tea space doors', () => {
  it('every space photo kept in the site has its small square copy', () => {
    const files = new Set(readdirSync(DIR));
    const missing = [...files].filter(f => f.endsWith('.webp') && !f.endsWith('-sm.webp') && !files.has(f.replace(/\.webp$/, '-sm.webp')));
    expect(missing).toEqual([]);
  });
  it('uses the small copy for site photos and leaves uploads whole', () => {
    expect(doorPhoto('/photos/tea-spaces/tatami-circle-cover.webp')).toBe('/photos/tea-spaces/tatami-circle-cover-sm.webp');
    expect(doorPhoto('https://media.teajia.co/a/b.jpg')).toContain('/api/media/a/b.jpg');
  });
});
