import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LedgerBlock } from './ledgerParts';
import { ledgerLead } from './LedgerView';
import type { MySeat } from '../../../lib/mySeatsTypes';

const seat = (status: MySeat['status'], daysAhead: number): MySeat => ({
  id: 's', status, attended: false, title: 'Sunday tea', slug: 'sunday', timezone: null, area: null, photo: null, host: null,
  event_date: new Date(Date.now() + daysAhead * 86_400_000).toISOString(),
});

describe('the line under the name', () => {
  it('says nothing when nothing waits', () => {
    expect(ledgerLead({ siteProblems: 0, waiting: null, asking: 0, nextSeat: null })).toBeNull();
  });

  it('puts the site first, then the shop, then seats asked for, then money owed, then the next seat', () => {
    const waiting = [{ kind: 'request', id: 'r', waiting_since: new Date().toISOString() }] as never;
    expect(ledgerLead({ siteProblems: 2, waiting, asking: 1, toPay: 1, nextSeat: seat('confirmed', 3) })).toBe('two site problems to fix.');
    expect(ledgerLead({ siteProblems: 0, waiting, asking: 1, toPay: 1, nextSeat: null })).toBe('one waiting, in the last hour.');
    expect(ledgerLead({ siteProblems: 0, waiting: [], asking: 2, toPay: 1, nextSeat: null })).toBe('two people asking for a seat.');
    expect(ledgerLead({ siteProblems: 0, waiting: [], asking: 0, toPay: 1, nextSeat: seat('confirmed', 3) })).toBe('an order is waiting for your payment.');
  });

  it('names the next seat by its state', () => {
    expect(ledgerLead({ siteProblems: 0, waiting: null, asking: 0, nextSeat: seat('confirmed', 0) })).toBe('your seat is kept for today.');
    expect(ledgerLead({ siteProblems: 0, waiting: null, asking: 0, nextSeat: seat('waitlist', 3) })).toMatch(/^you are on the waitlist for [A-Z][a-z]+day\.$/);
    expect(ledgerLead({ siteProblems: 0, waiting: null, asking: 0, nextSeat: seat('requested', 3) })).toMatch(/^your seat for [A-Z][a-z]+day is asked for\.$/);
  });
});

describe('a block whose contents have a page', () => {
  const block = (props: Record<string, unknown>) => renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(LedgerBlock, { id: 'orders', label: 'Your orders', children: React.createElement('ul'), ...props })),
  );

  it('makes its heading the door', () => {
    const html = block({ to: '/account/orders' });
    expect(html).toContain('href="/account/orders"');
    expect(html).toContain('data-testid="ledger-door-orders"');
  });

  it('keeps a plain heading when there is no page', () => {
    expect(block({})).not.toContain('ledger-door-orders');
  });

  it('takes a door that does something first, as a button', () => {
    expect(block({ onOpen: () => {} })).toMatch(/<button[^>]*data-testid="ledger-door-orders"/);
  });
});
