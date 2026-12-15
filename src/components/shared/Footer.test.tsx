import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import Footer from './Footer';

describe('Footer operating-program entrances', () => {
  it('links public visitors to People, the Wisdom Base and Privacy, under the Teajia line', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );

    expect(html).toContain('href="/people"');
    expect(html).toContain('>People<');
    expect(html).toContain('href="/wisdom"');
    expect(html).toContain('>Wisdom<');
    expect(html).toContain('href="/privacy"');
    // A visitor has no room to manage, so no Manage door.
    expect(html).not.toContain('href="/admin"');
    expect(html).toContain('Every culture brings wisdom to the table.');
  });
});
