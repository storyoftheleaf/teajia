import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/api', () => ({ api: {}, ApiError: class extends Error {}, hasToken: () => true }));
vi.mock('../admin/hooks/useRates', () => ({ useRates: () => ({ data: [] }) }));
vi.mock('../admin/hooks/useAdminData', () => ({ useRates: () => ({ data: [] }) }));

import { AskAboutTea } from './OrderDetailPage';
import { resolveContactChannels } from '../lib/contact';

const ask = (whatsappNumber: string | null, email: string | null) =>
  renderToStaticMarkup(<AskAboutTea ask={resolveContactChannels({ whatsappNumber, email, message: 'Hello' })} />);

describe('a sold-out tea on an order', () => {
  it('asks the seller on WhatsApp when the shop has a number', () => {
    const html = ask('+62 812 3456 7890', 'shop@example.com');
    expect(html).toContain('Ask about this tea');
    expect(html).toContain('https://wa.me/6281234567890');
  });
  it('falls back to email, then to saying it has gone', () => {
    expect(ask(null, 'shop@example.com')).toContain('mailto:shop@example.com');
    expect(ask(null, null)).toContain('Sold out');
    expect(ask(null, null)).not.toContain('Ask about this tea');
  });
});
