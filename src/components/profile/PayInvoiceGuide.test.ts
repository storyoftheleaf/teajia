import { describe, expect, it } from 'vitest';
import { notKeptLine } from './PayInvoiceGuide';

describe('the line for what cannot be kept', () => {
  it('says plainly which lines are not a tea in the shop', () => {
    expect(notKeptLine(['Old tray'])).toBe('Old tray is not a tea in the shop, so it cannot be kept.');
    expect(notKeptLine(['Old tray', 'Cloth'])).toBe('Old tray and Cloth are not teas in the shop, so they cannot be kept.');
  });
});
