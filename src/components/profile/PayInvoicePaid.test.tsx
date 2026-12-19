import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/api', () => ({ api: { people: { reportPaidFromLink: vi.fn() } } }));

import { PayInvoicePaid } from './PayInvoicePaid';

const render = (pending: boolean) => renderToStaticMarkup(
  <PayInvoicePaid slug="kenji" token="t" seller="Kenji" amountLabel="$27.48" pending={pending} />,
);

describe('saying you have paid, on the pay link', () => {
  it('offers it once', () => {
    const html = render(false);
    expect(html).toContain('I&#x27;ve paid $27.48');
    expect(html).not.toContain('Waiting for');
  });

  it('waits for the seller after it has been said, and does not ask again', () => {
    const html = render(true);
    expect(html).toContain('Waiting for Kenji to confirm.');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('paid $27.48');
  });
});
