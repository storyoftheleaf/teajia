import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AlcoveGallery } from './AlcoveGallery';

const page = (images: string[]) => renderToStaticMarkup(
  <AlcoveGallery allImages={images} layout="page" squarePage onExpandImage={() => undefined} itemName="Gong Ting" />,
);

describe('a tea page shows its first photo larger, the rest beside it (look 2)', () => {
  it('puts the first photo in the large place and every photo, in order, in the row beside it', () => {
    const html = page(['/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg', '/e.jpg']);
    expect(html).toContain('alcove-page-lead--with-side');
    expect(html.indexOf('/a.jpg')).toBeLessThan(html.indexOf('alcove-page-lead__side'));
    const row = html.split('alcove-page-lead__side')[1];
    const order = ['/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg', '/e.jpg'].map(url => row.indexOf(url));
    expect(order.every(i => i >= 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect((html.match(/in the large place/g) ?? []).length).toBe(5);
    expect((html.match(/aria-pressed="true"/g) ?? []).length).toBe(1);
  });

  it('shows one photo alone, with nothing beside it', () => {
    const html = page(['/a.jpg']);
    expect(html).not.toContain('alcove-page-lead--with-side');
    expect(html).toContain('View Gong Ting larger');
  });
});
