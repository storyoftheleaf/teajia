import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import type { HostedTableSummary } from '../../lib/hostingApi';
import { HostWalk, walkDoors } from './HostWalk';

const NOW = Date.parse('2026-12-25T04:00:00Z');
const table = (id: string, day: string, more: Partial<HostedTableSummary> = {}): HostedTableSummary => ({
  id, slug: id, title: id, event_date: `${day}T08:00:00Z`, timezone: 'Asia/Makassar', door: 'request', seats: 6,
  lifecycle_status: 'published', guests: { confirmed: 0, requested: 0, waitlist: 0 }, link: `https://teajia.test/event/${id}`, ...more,
});

it('leads each step to the table it is true of', () => {
  const doors = walkDoors([table('later', '2027-01-20'), table('next', '2026-12-30'), table('last', '2026-12-10'), table('older', '2026-11-10')], NOW);
  expect(decodeURIComponent(doors.link!)).toContain('https://teajia.test/event/next');
  expect(doors).toMatchObject({
    way: '/account/host/next?part=way', teas: '/account/host/next?part=teas',
    thanks: '/account/host/last?part=came', again: '/account/host/last?again=form',
  });
});

it('offers no door a table cannot answer', () => {
  expect(walkDoors([], NOW)).toEqual({});
  expect(walkDoors([table('off', '2026-12-30', { lifecycle_status: 'cancelled' })], NOW)).toEqual({});
  expect(walkDoors([table('last', '2026-12-10')], NOW)).toEqual({
    teas: '/account/host/last?part=teas', thanks: '/account/host/last?part=came', again: '/account/host/last?again=form',
  });
  // Held for a tea space owner's yes: there is no open link to send yet.
  expect(walkDoors([table('held', '2026-12-30', { space_ask: 'asked' })], NOW).link).toBeUndefined();
});

it('gives a host with a table the step buttons, and a new host only "Set your table"', () => {
  const words = (doors: ReturnType<typeof walkDoors>) => [...renderToStaticMarkup(
    <MemoryRouter><HostWalk setTable="/set" doors={doors} /></MemoryRouter>,
  ).matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map(m => m[1]);
  expect(words({})).toEqual(['Set your table', 'Set your table', 'Set your table']);
  expect(words(walkDoors([table('last', '2026-12-10'), table('next', '2026-12-30')], NOW))).toEqual([
    'Set your table', 'Set your table', 'Send in WhatsApp', 'Add a photograph', 'Add a tea', 'Mark who came', 'Same table again',
  ]);
});
