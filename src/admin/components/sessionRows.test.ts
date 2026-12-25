import { describe, expect, it } from 'vitest';
import type { TeaEvent } from '../../types/events';
import { pickSessions, sessionRows, spacedCode, type TastingRecord } from './sessionRows';

const NOW = Date.parse('2026-01-05T00:00:00Z');
const table = (id: string, eventDate: string, more: Partial<TeaEvent> = {}) =>
  ({ id, slug: id, title: `Table ${id}`, eventDate, status: 'active', totalCapacity: 8, timezone: 'Asia/Makassar', ...more }) as TeaEvent;
const tasting = (id: string, more: Partial<TastingRecord> = {}): TastingRecord =>
  ({ id, title: `Tasting ${id}`, status: 'active', created_at: '2026-01-04T08:00:00Z', member_count: 3, tea_count: 5, ...more });
const ids = (rows: ReturnType<typeof sessionRows>) => rows.map(row => row.key);

describe('tables and tastings as one list', () => {
  const events = [
    table('later', '2026-01-15T11:00:00Z'), table('soon', '2026-01-09T08:00:00Z', { areaHint: 'Garden pavilion' }),
    table('old', '2025-12-01T08:00:00Z'), table('older', '2025-11-01T08:00:00Z'),
    table('draft', '2026-02-01T08:00:00Z', { status: 'draft' }), table('stale-draft', '2025-10-01T08:00:00Z', { status: 'draft' }),
  ];
  const tastings = [tasting('open', { event_id: 'soon', title: null, join_code: '482913' }), tasting('done', { status: 'completed', created_at: '2025-11-20T08:00:00Z' })];
  const rows = sessionRows(events, tastings, NOW);

  it('sets the next first in Upcoming and the last first in Past', () => {
    expect(ids(pickSessions(rows, 'upcoming'))).toEqual(['table-soon', 'tasting-open', 'table-later']);
    expect(ids(pickSessions(rows, 'past'))).toEqual(['table-old', 'tasting-done', 'table-older', 'table-stale-draft']);
  });

  it('keeps every draft in Drafts, whatever its day', () => {
    expect(ids(pickSessions(rows, 'drafts')).sort()).toEqual(['table-draft', 'table-stale-draft']);
  });

  it("takes a tied tasting's name, day and place from its table", () => {
    const row = rows.find(r => r.key === 'tasting-open')!;
    expect(row.title).toBe('Table soon');
    expect(row.facts[0]).toBe('Fri, Jan 9');
    expect(row.facts[1]).toMatch(/^4:00 PM/);
    expect(row.facts[2]).toBe('Garden pavilion');
  });

  it('names the year of a day more than half a year away', () => {
    expect(sessionRows([table('long-ago', '2025-03-01T08:00:00Z')], [], NOW)[0].facts[0]).toBe('Sat, Mar 1, 2025');
  });

  it('keeps an open tasting in Upcoming after its day, until it is ended', () => {
    const [row] = sessionRows([], [tasting('left-open', { created_at: '2025-06-01T08:00:00Z' })], NOW);
    expect(row.tabs).toEqual(['upcoming']);
  });

  it('sets a tasting left open for days under what is still to come', () => {
    const mixed = sessionRows([table('next', '2026-01-09T08:00:00Z')], [tasting('forgotten', { created_at: '2025-12-20T08:00:00Z' }), tasting('today')], NOW);
    expect(ids(pickSessions(mixed, 'upcoming'))).toEqual(['tasting-today', 'table-next', 'tasting-forgotten']);
  });

  it('searches across every tab by word, place, year, kind and code', () => {
    expect(ids(pickSessions(rows, null, 'garden'))).toEqual(['table-soon', 'tasting-open']);
    expect(ids(pickSessions(rows, null, '482 913'))).toEqual(['tasting-open']);
    expect(ids(pickSessions(rows, null, '482913'))).toEqual(['tasting-open']);
    expect(ids(pickSessions(rows, null, 'nov 1, 2025'))).toEqual(['table-older']);
    expect(ids(pickSessions(rows, null, 'completed'))).toEqual(['tasting-done']);
  });

  it('reads a tasting whose table is not in the list by its own day', () => {
    const [row] = sessionRows([], [tasting('alone', { event_id: 'gone' })], NOW);
    expect(row.facts).toHaveLength(2);
    expect(row.title).toBe('Tasting alone');
  });

  it('spaces a six-figure code', () => {
    expect(spacedCode('482913')).toBe('482 913');
  });
});
