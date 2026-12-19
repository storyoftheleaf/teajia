import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { afterSaveTap, clearSaveNote, currentSaveNote, SAVE_NOTE_MS } from './saveNote';

describe('the note after a tap on Save', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { clearSaveNote(); vi.useRealTimers(); });

  it('a tap that saves shows the note for that button, and it goes by itself', () => {
    afterSaveTap('liu-bao', false);
    expect(currentSaveNote()).toBe('liu-bao');
    vi.advanceTimersByTime(SAVE_NOTE_MS - 1);
    expect(currentSaveNote()).toBe('liu-bao');
    vi.advanceTimersByTime(1);
    expect(currentSaveNote()).toBeNull();
  });

  it('a tap that unsaves shows none, and puts away the one that was up', () => {
    afterSaveTap('liu-bao', true);
    expect(currentSaveNote()).toBeNull();
    afterSaveTap('liu-bao', false);
    afterSaveTap('liu-bao', true);
    expect(currentSaveNote()).toBeNull();
  });

  it('a guest gets none', () => {
    afterSaveTap(null, false);
    expect(currentSaveNote()).toBeNull();
  });

  it('there is only ever one: a new save replaces it and starts its own four seconds', () => {
    afterSaveTap('liu-bao', false);
    vi.advanceTimersByTime(SAVE_NOTE_MS - 500);
    afterSaveTap('dan-cong', false);
    expect(currentSaveNote()).toBe('dan-cong');
    vi.advanceTimersByTime(1000);
    expect(currentSaveNote()).toBe('dan-cong');
    vi.advanceTimersByTime(SAVE_NOTE_MS);
    expect(currentSaveNote()).toBeNull();
  });
});
