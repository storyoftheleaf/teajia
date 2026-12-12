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
