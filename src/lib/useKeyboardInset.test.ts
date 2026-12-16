import { describe, expect, it } from 'vitest';
import { isOverscrolled, keyboardCover, toolbarCover } from './useKeyboardInset';

describe('keyboardCover', () => {
  it('reads the keyboard as what the visual viewport lost at the bottom', () => {
    expect(keyboardCover(844, { height: 508, offsetTop: 0, scale: 1 })).toBe(336);
  });
  it('subtracts a page that iOS panned up to reach the input', () => {
    expect(keyboardCover(844, { height: 508, offsetTop: 100, scale: 1 })).toBe(236);
  });
  it('ignores the toolbar settling and a pinch zoom', () => {
    expect(keyboardCover(844, { height: 800, offsetTop: 0, scale: 1 })).toBe(0);
    expect(keyboardCover(844, { height: 400, offsetTop: 0, scale: 2 })).toBe(0);
    expect(keyboardCover(844, null)).toBe(0);
  });
});

describe('toolbarCover', () => {
  it('lifts the bars by what Safari\'s toolbar covers at the foot', () => {
    expect(toolbarCover(844, { height: 761, offsetTop: 0, scale: 1 }, false)).toBe(83);
  });
  it('rests where it always did when the foot is visible', () => {
    expect(toolbarCover(844, { height: 844, offsetTop: 0, scale: 1 }, false)).toBe(0);
    expect(toolbarCover(844, { height: 843, offsetTop: 0, scale: 1 }, false)).toBe(0);
    expect(toolbarCover(844, { height: 900, offsetTop: 0, scale: 1 }, false)).toBe(0);
  });
  it('leaves the keyboard and a pinch zoom alone', () => {
    expect(toolbarCover(844, { height: 508, offsetTop: 0, scale: 1 }, true)).toBe(0);
    expect(toolbarCover(844, { height: 400, offsetTop: 0, scale: 2 }, false)).toBe(0);
    expect(toolbarCover(844, null, false)).toBe(0);
  });
  it('reads more than a toolbar is tall as a keyboard on its way out, and leaves it', () => {
    expect(toolbarCover(844, { height: 400, offsetTop: 0, scale: 1 }, false)).toBe(0);
    expect(toolbarCover(844, { height: 684, offsetTop: 0, scale: 1 }, false)).toBe(160);
  });
});

describe('isOverscrolled', () => {
  it('is true while the page bounces past its end or top', () => {
    expect(isOverscrolled(1260, 844, 2000, 0)).toBe(true);
    expect(isOverscrolled(-40, 844, 2000, 0)).toBe(true);
    expect(isOverscrolled(900, 844, 2000, -12)).toBe(true);
  });
  it('is false at rest, the page end included', () => {
    expect(isOverscrolled(1156, 844, 2000, 0)).toBe(false);
    expect(isOverscrolled(0, 844, 2000, 0)).toBe(false);
    expect(isOverscrolled(0, 844, 600, 0)).toBe(false);
  });
});
