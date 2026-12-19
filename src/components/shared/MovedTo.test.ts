import { describe, expect, it } from 'vitest';
import { movedPath } from './MovedTo';

describe('an old address that moved', () => {
  it('keeps the query and the hash the old link carried', () => {
    expect(movedPath('/account/sits', {}, '?from=mail', '#saved-setups')).toBe('/account/sits?from=mail#saved-setups');
    expect(movedPath('/account/settings', {}, '?articleOffer=write', '#pay-access', '#your-page')).toBe('/account/settings?articleOffer=write#pay-access');
  });

  it('opens on the default part only when the old link named none', () => {
    expect(movedPath('/account/settings', {}, '', '', '#your-page')).toBe('/account/settings#your-page');
  });

  it('carries a route parameter into the new path', () => {
    expect(movedPath(({ id }) => `/account/sits/${encodeURIComponent(id ?? '')}`, { id: 'old sit' }, '', '')).toBe('/account/sits/old%20sit');
  });
});
