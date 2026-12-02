import { describe, expect, it } from 'vitest';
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
