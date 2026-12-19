import { describe, expect, it } from 'vitest';
import { dialCountryFor, dialCountryForTable, guessDialCountry } from './dialCodes';

describe('dial codes', () => {
  it('opens on the browser region and on none when it is unknown', () => {
    expect(guessDialCountry(['en-ID', 'id'])?.dial).toBe('+62');
    expect(guessDialCountry(['en'])).toBeNull();
    expect(guessDialCountry(['xx-ZZ'])).toBeNull();
  });
  it('tells apart countries sharing a code by region', () => {
    expect(dialCountryFor('+1', 'CA')?.name).toBe('Canada');
    expect(dialCountryFor('+1', null)?.dial).toBe('+1');
    expect(dialCountryFor('+999', null)).toBeNull();
  });
  it('names the country of a table from its shop or its time zone', () => {
    expect(dialCountryForTable({ timezone: 'Asia/Makassar' })?.dial).toBe('+62');
    expect(dialCountryForTable({ country: 'Taiwan', timezone: 'Asia/Makassar' })?.region).toBe('TW');
    expect(dialCountryForTable({ country: 'id' })?.region).toBe('ID');
    expect(dialCountryForTable({ timezone: 'America/Toronto' })?.name).toBe('Canada');
    expect(dialCountryForTable({ timezone: 'UTC' })).toBeNull();
    expect(dialCountryForTable({})).toBeNull();
  });
});
