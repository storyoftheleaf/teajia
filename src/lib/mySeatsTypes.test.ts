import { describe, expect, it } from 'vitest';
import { pastSeatPath } from './mySeatsTypes';

describe('where a past table opens from Your sits', () => {
  it('opens the after page by the guest’s own seat link when they sat there', () => {
    expect(pastSeatPath({ slug: 'lamplight', after: 'seat token' })).toBe('/m/seat%20token');
  });

  it('opens the invitation when there is no after page for them', () => {
    expect(pastSeatPath({ slug: 'lamplight' })).toBe('/event/lamplight');
  });
});
