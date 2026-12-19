// Your place offers one next thing at a time, in order, and nothing once done.
import { describe, expect, it } from 'vitest';
import { placeSteps, pouringMeta } from './YourPlace';

describe('your place', () => {
  it('offers a tea first, then who they are, and never asks how they are paid', () => {
    const none = { hasProfile: false, identityReady: false, isPublished: false, publishedPaymentMethods: 0 };
    const done = { hasProfile: true, identityReady: true, isPublished: true, publishedPaymentMethods: 1 };
    expect(placeSteps({ hasTea: false, person: none }).map(step => step.id)).toEqual(['tea', 'you']);
    expect(placeSteps({ hasTea: true, person: { ...done, identityReady: false } }).map(step => step.id)).toEqual(['you']);
    expect(placeSteps({ hasTea: true, person: done })).toEqual([]);
  });

  it('says the day, their hours and the area', () => {
    const meta = pouringMeta({ id: 'p', whatsapp: null, teas: [], title: 'Winter teas', slug: 's', event_date: '2026-12-20T07:00:00.000Z', timezone: 'Asia/Makassar', area: 'Sayan', arrive_from: '15:00', arrive_until: '18:00', host: 'Mei' });
    expect(meta).toContain('there 3:00 to 6:00');
    expect(meta).toContain('Sayan');
  });
});
