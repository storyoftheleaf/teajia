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

describe('the stage of a sent order', () => {
  it('reads on one line with its move beside it, and keeps its sentence when there is no move', async () => {
    const { OrderJourneyStatus } = await import('../components/shared/OrderJourneyStatus');
    const journey = { stage: 'sent', label: 'Sent', detail: 'Your tea is on its way.', at: '2026-12-15T06:00:00.000Z' } as never;
    const withMove = renderToStaticMarkup(<OrderJourneyStatus journey={journey} aside={<button>It arrived</button>} />);
    expect(withMove).toContain('It arrived');
    expect(withMove).toContain('Sent');
    expect(withMove).not.toContain('on its way');
    expect(renderToStaticMarkup(<OrderJourneyStatus journey={journey} />)).toContain('on its way');
  });
});
