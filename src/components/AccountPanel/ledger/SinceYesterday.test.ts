import { describe, expect, it } from 'vitest';
import type { SendSummary } from '../../../admin/types';
import { newsLines, yesterdayStart } from './SinceYesterday';

const send = (over: Partial<SendSummary>) => ({ kind: 'invoice', id: 'inv-1', title: 'TJB-00001', to: 'Mei', opened_times: 1, last_opened_at: '2026-12-24T08:00:00Z', ...over }) as SendSummary;
const from = Date.parse('2026-12-23T00:00:00Z');

describe('since yesterday', () => {
  it('says who opened what and who bought first, newest first, each with a way in', () => {
    const lines = newsLines([send({}), send({ id: 'col', kind: 'collection', title: 'Winter teas', to: '', opened_times: 3, last_opened_at: '2026-12-24T09:00:00Z' } as Partial<SendSummary>)],
      [{ id: 'cus', name: 'Alba', first_order_at: '2026-12-23T10:00:00Z' }], [], from);
    expect(lines.map(line => line.words)).toEqual(['Someone opened “Winter teas” again', 'Mei opened TJB-00001', 'Alba ordered for the first time']);
    expect(lines[1].to).toContain('inv-1');
    expect(lines[2].to).toBe('/admin/people/cus');
  });

  it('says a parcel arrived, and that a tea was kept naming only those who show their first name', () => {
    const lines = newsLines([send({ last_opened_at: null, received_at: '2026-12-24T07:00:00Z' })], [], [{ product_id: 'y562', name: 'Y562', kept_at: '2026-12-24 08:00:00' }, { product_id: 'red', name: 'Wild Red', kept_at: '2026-12-24 06:00:00', by: ['Noah', 'Sari'] }], from);
    expect(lines.map(line => line.words)).toEqual(['Someone kept Y562', 'Mei’s parcel arrived, TJB-00001', 'Noah and Sari kept Wild Red']);
    expect(lines[0].to).toContain('y562');
  });

  it('leaves out what is older and what was never opened', () => {
    expect(newsLines([send({ last_opened_at: '2026-12-22T09:00:00Z' }), send({ last_opened_at: null })], [{ id: 'old', name: 'Old', first_order_at: '2026-11-01' }, { id: 'none', name: 'None', first_order_at: null }], [{ product_id: 'p', name: 'Y562', kept_at: '2026-12-20 09:00:00' }], from)).toEqual([]);
  });

  it('starts at midnight yesterday on the person’s own clock', () => {
    expect(yesterdayStart(new Date(2026, 11, 24, 15, 30))).toBe(new Date(2026, 11, 23).getTime());
  });
});
