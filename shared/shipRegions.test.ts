import { describe, expect, it } from 'vitest';
import { laneEnds, regionFromCountry } from './shipRegions';

describe('regionFromCountry', () => {
  it('puts British and EU buyers in their own regions', () => {
    expect(regionFromCountry('United Kingdom')?.id).toBe('uk');
    expect(regionFromCountry('England')?.id).toBe('uk');
    expect(regionFromCountry('Germany')?.id).toBe('eu');
    expect(regionFromCountry('The Netherlands')?.id).toBe('eu');
  });

  it('keeps Bali, the US and holding countries as before', () => {
    expect(regionFromCountry('Indonesia', 'Ubud')?.id).toBe('bali');
    expect(regionFromCountry('USA')?.id).toBe('us');
    expect(regionFromCountry('China')?.id).toBe('china');
    expect(regionFromCountry('Norway')).toBeNull();
  });
});

describe('laneEnds', () => {
  it('reads the new UK and EU lanes', () => {
    expect(laneEnds('bali-uk')).toEqual({ from: 'bali', to: 'uk' });
    expect(laneEnds('china-eu')).toEqual({ from: 'china', to: 'eu' });
  });
});
