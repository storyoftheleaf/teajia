import { describe, expect, it } from 'vitest';
import { dialCountryFor, guessDialCountry } from './dialCodes';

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
});
