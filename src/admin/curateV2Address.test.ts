import { describe, expect, it } from 'vitest';
import { carryQuery } from './carryQuery';
import { curateV2Target } from './curateV2Address';

const land = (search: string) => carryQuery(curateV2Target(search), search);

describe('old Curate version 2 addresses', () => {
  it('Today lands on Waiting', () => {
    expect(land('')).toBe('/admin/compass?tab=library&show=waiting');
    expect(land('?tab=today')).toBe('/admin/compass?tab=library&show=waiting');
  });
  it('each tab lands on its live place', () => {
    expect(land('?tab=table')).toBe('/admin/compass?tab=sourcing');
    expect(land('?tab=teas')).toBe('/admin/compass?tab=library');
    expect(land('?tab=vendors')).toBe('/admin/compass?tab=library');
    expect(land('?tab=orders')).toBe('/admin/compass?tab=buying');
  });
  it('keeps the rest of the query', () => {
    expect(land('?tab=teas&entry=e1')).toBe('/admin/compass?tab=library&entry=e1');
    expect(land('?tab=table&sampleOrder=open&set=s1')).toBe('/admin/compass?tab=sourcing&sampleOrder=open&set=s1');
    expect(land('?drive=connected')).toBe('/admin/compass?tab=library&show=waiting&drive=connected');
  });
  it('an unknown tab lands on Curate with the query kept', () => {
    expect(land('?tab=library&entry=e2')).toBe('/admin/compass?tab=library&entry=e2');
  });
});
