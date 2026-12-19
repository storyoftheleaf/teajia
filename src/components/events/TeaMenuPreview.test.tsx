import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import TeaMenuPreview from './TeaMenuPreview';

const base = { eventId: 'e', brewOrder: 0 };

describe('the guest pass tea rows', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <TeaMenuPreview
        eventDate="2020-01-01T10:00:00Z"
        teaMenu={[
          { ...base, id: 'a', productName: 'Old tree white', shopPath: '/shop/product/old-tree-white?store=teajia' },
          { ...base, id: 'b', brewOrder: 1, customName: 'Roasted oolong' },
        ]}
      />
    </MemoryRouter>,
  );
  it('opens a shop tea on the shop page', () => {
    expect(html).toContain('href="/shop/product/old-tree-white?store=teajia"');
  });
  it('leaves a tea the host only named as text', () => {
    expect(html).toContain('Roasted oolong');
    expect(html.match(/<a /g)?.length).toBe(1);
  });
});

describe('before the day of the table', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <TeaMenuPreview
        eventDate="2999-01-01T10:00:00Z"
        teaMenu={[
          { ...base, id: 'a', customName: 'Old tree white' },
          { ...base, id: 'b', brewOrder: 1, customName: 'Held back', revealDate: '2998-12-31T10:00:00Z' },
        ]}
      />
    </MemoryRouter>,
  );
  it('names a tea the invitation already names', () => {
    expect(html).toContain('Old tree white');
  });
  it('still holds back a tea the host gave a later reveal date', () => {
    expect(html).not.toContain('Held back');
    expect(html).toContain('A special tea awaits');
  });
});
