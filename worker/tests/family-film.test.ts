import { describe, expect, it } from 'vitest';
import { FAMILY_FILM_KEY, filmOfRow } from '../src/familyMedia';

describe('a film on a family photograph', () => {
  it('turns a row into the film a reader is sent', () => {
    expect(filmOfRow({ film_youtube_id: 'HR_BSDiCcqU', film_key: null })).toEqual({ kind: 'youtube', id: 'HR_BSDiCcqU' });
    expect(filmOfRow({ film_key: 'family-photos/a/t/x-film.mp4' })).toEqual({ kind: 'file', url: 'https://media.teajia.co/family-photos/a/t/x-film.mp4' });
    expect(filmOfRow({})).toBeNull();
  });

  it('knows a family film key, so the media door answers it a part at a time', () => {
    expect(FAMILY_FILM_KEY.test('family-photos/acc/tea-1/0b9c-12ab-film.mp4')).toBe(true);
    expect(FAMILY_FILM_KEY.test('family-photos/acc/tea-1/0b9c-full.jpg')).toBe(false);
  });
});
