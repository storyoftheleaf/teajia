import { describe, expect, it } from 'vitest';
import { canRemove, copiesOf, sendStates, sentList } from './SentView';
import { reminderText } from '../components/SendNextMove';
import type { SendSummary } from '../types';

const base: SendSummary = {
  kind: 'invoice', id: 'inv', title: 'TJB-00007', to: 'Tiya', sent_at: '2026-11-27 05:00:00', live: true, teas: 4,
  total_usd: 262.35, payment_status: 'unpaid', opened_times: 0, first_opened_at: null, last_opened_at: null,
  teas_opened: 0, counted_before: 0, orders: 1, link: null, collection_id: null, status: 'Draft', payment_reported: false,
};
const link: SendSummary = {
  ...base, kind: 'collection', id: 'pub', title: 'Intaaya', to: null, total_usd: null, payment_status: null,
  orders: 0, link: 'https://teajia.com/c/intaaya', collection_id: 'col', status: null,
};
const labels = (send: SendSummary) => sendStates(send).map(s => `${s.variant}:${s.label}`);

// A card says at a glance, in colour, whether it was opened and paid.
describe('sendStates', () => {
  it('marks an invoice nobody opened or paid', () => {
    expect(labels(base)).toEqual(['warn:Not paid yet', 'quiet:Not opened yet']);
  });
  it('marks a paid, opened invoice green, and a reported payment gold', () => {
    expect(labels({ ...base, payment_status: 'paid', opened_times: 2, last_opened_at: '2026-11-27 05:00:00' }))
      .toEqual(expect.arrayContaining(['ok:Paid', expect.stringMatching(/^ok:Opened 2×/)]));
    expect(labels({ ...base, payment_reported: true })[0]).toBe('gold:Payment reported, check it');
  });
  it('says the teas looked at and the orders a link brought', () => {
    expect(labels({ ...link, opened_times: 1, last_opened_at: '2026-11-27 05:00:00', teas_opened: 3, orders: 1 }))
      .toEqual(expect.arrayContaining(['gold:3 teas looked at', 'ok:1 order']));
  });
  it('says a link taken down and nothing else', () => {
    expect(labels({ ...link, live: false })).toEqual(['quiet:Link taken down']);
  });
});

describe('copiesOf', () => {
  it('marks the older of two sends with the same title, person and teas', () => {
    const newer = { ...link, id: 'a' };
    const older = { ...link, id: 'b', sent_at: '2026-06-01 04:44:03' };
    const other = { ...link, id: 'c', title: 'Puers' };
    expect([...copiesOf([newer, older, other])]).toEqual(['collection:b']);
  });
});

describe('canRemove', () => {
  it('lets a link or an unpaid invoice go, never one with money on it', () => {
    expect(canRemove(link)).toBe(true);
    expect(canRemove(base)).toBe(true);
    expect(canRemove({ ...base, payment_status: 'paid' })).toBe(false);
    expect(canRemove({ ...base, payment_reported: true })).toBe(false);
    expect(canRemove({ ...base, status: 'Filled' })).toBe(false);
    expect(canRemove({ ...link, live: false })).toBe(false);
  });
});

describe('sentList', () => {
  const owed = { ...base, id: 'owed' };
  const paid = { ...base, id: 'paid', payment_status: 'paid' };
  const reported = { ...base, id: 'reported', payment_reported: true };
  const gone = { ...base, id: 'gone', live: false };
  it('puts a buyer who says they paid first, then keeps newest first', () => {
    expect(sentList([owed, paid, reported, link], { showRemoved: false, owedOnly: false }).map(s => s.id))
      .toEqual(['reported', 'owed', 'paid', 'pub']);
  });
  it('shows only what is still owed when asked', () => {
    expect(sentList([owed, paid, reported, link, gone], { showRemoved: true, owedOnly: true }).map(s => s.id))
      .toEqual(['reported', 'owed']);
  });
  it('leaves removed sends out unless asked', () => {
    expect(sentList([gone, owed], { showRemoved: false, owedOnly: false }).map(s => s.id)).toEqual(['owed']);
  });
});

describe('reminderText', () => {
  it('greets by first name and carries the total and the link', () => {
    expect(reminderText({ ...base, to: 'Tiya Rose', total_usd: 64 }, 'https://teajia.com/i/x'))
      .toBe('Hi Tiya, a gentle note about TJB-00007 ($64.00). Here is the pay link again: https://teajia.com/i/x');
  });
});
