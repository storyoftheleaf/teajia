import { describe, expect, it } from 'vitest';
import { START_WAYS } from './startWays';

describe('Offerings: a door to sit at a table', () => {
  it('opens the public tables with a photograph already on the site', () => {
    const way = START_WAYS.find(candidate => candidate.id === 'sit-at-a-table');
    expect(way?.title).toBe('Sit at a table');
    expect(way?.to).toBe('/events');
    expect(way?.photo).toMatch(/^\/(start|read|photos)\//);
  });
});
