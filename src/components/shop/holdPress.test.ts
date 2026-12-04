import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHold, HOLD_MS } from './holdPress';

describe('a tap and a held press on Save', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('a tap is only a tap: nothing opens and the click goes through', () => {
    const onHold = vi.fn();
    const hold = createHold(onHold);
    hold.down(10, 10);
    vi.advanceTimersByTime(HOLD_MS - 50);
    hold.up();
    vi.advanceTimersByTime(1000);
    expect(onHold).not.toHaveBeenCalled();
    expect(hold.swallowClick()).toBe(false);
  });

  it('a held press opens once, and swallows the one click that ends it', () => {
    const onHold = vi.fn();
    const hold = createHold(onHold);
    hold.down(10, 10);
    vi.advanceTimersByTime(HOLD_MS);
    expect(onHold).toHaveBeenCalledTimes(1);
    hold.up();
    expect(hold.swallowClick()).toBe(true);
    // The next tap saves as usual.
    hold.down(10, 10);
    hold.up();
    expect(hold.swallowClick()).toBe(false);
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  it('a finger that slides away is scrolling, not holding', () => {
    const onHold = vi.fn();
    const hold = createHold(onHold);
    hold.down(10, 10);
    hold.move(12, 14);
    hold.move(10, 40);
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(onHold).not.toHaveBeenCalled();
    expect(hold.swallowClick()).toBe(false);
  });

  it('cancelling forgets a hold that already fired', () => {
    const hold = createHold(() => {});
    hold.down(0, 0);
    vi.advanceTimersByTime(HOLD_MS);
    hold.cancel();
    expect(hold.swallowClick()).toBe(false);
  });
});
