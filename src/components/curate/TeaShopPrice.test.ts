import { describe, expect, it } from 'vitest';
import { PRICE_STEP, steppedPrice } from './TeaShopPrice';

describe('the shop price steps', () => {
  it('moves a cent a gram, to the cent', () => {
    expect(steppedPrice(0.82, 1, PRICE_STEP.gram)).toBe(0.83);
    expect(steppedPrice(0.82, -1, PRICE_STEP.gram)).toBe(0.81);
    expect(steppedPrice(0.1, 1, PRICE_STEP.gram)).toBe(0.11);
  });
  it('never goes below zero', () => {
    expect(steppedPrice(0, -1, PRICE_STEP.gram)).toBe(0);
    expect(steppedPrice(0.5, -1, PRICE_STEP.piece)).toBe(0);
  });
});
