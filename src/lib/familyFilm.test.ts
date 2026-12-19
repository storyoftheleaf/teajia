import { describe, expect, it } from 'vitest';
import { readFamilyFilm, youtubeFilmId } from './familyContract';

describe('a film on a family photograph', () => {
  it('reads the YouTube id from every kind of link, and nothing from others', () => {
    for (const link of ['https://youtu.be/HR_BSDiCcqU', 'https://www.youtube.com/watch?v=HR_BSDiCcqU&t=3', 'https://m.youtube.com/shorts/HR_BSDiCcqU',
      'https://www.youtube-nocookie.com/embed/HR_BSDiCcqU']) {
      expect(youtubeFilmId(link)).toBe('HR_BSDiCcqU');
    }
    expect(youtubeFilmId('https://example.com/watch?v=HR_BSDiCcqU')).toBeNull();
    expect(youtubeFilmId('https://youtu.be/short')).toBeNull();
    expect(youtubeFilmId('not a link')).toBeNull();
    expect(readFamilyFilm({ kind: 'youtube', id: 'bad' })).toBeNull();
  });
});
