import { describe, expect, it } from 'vitest';
import { linkTeaPhotos } from '../src/publicLinkTea';

describe('the photos a tea shows on an invoice, collection or bought-tea page', () => {
  it('keeps photos stored with the site as well as uploaded ones, in shop order', () => {
    expect(linkTeaPhotos('/photos/shop-teas/y562-leaf.webp', JSON.stringify(['https://media.teajia.co/a.jpg', '/photos/shop-teas/y562-leaf.webp', '/photos/shop-teas/y562-bowl.webp'])))
      .toEqual(['/photos/shop-teas/y562-leaf.webp', 'https://media.teajia.co/a.jpg', '/photos/shop-teas/y562-bowl.webp']);
  });

  it('drops anything that is not a photo address', () => {
    expect(linkTeaPhotos('javascript:alert(1)', JSON.stringify(['//elsewhere.test/a.jpg', '/api/private.jpg', '', null]))).toEqual([]);
  });
});
