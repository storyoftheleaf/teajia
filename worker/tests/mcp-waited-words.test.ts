import { describe, expect, it } from 'vitest';
import { waitedFor } from '../src/mcp';

describe('how long a claim has waited, in words', () => {
  it('never reads "just now ago": a fresh claim waited "a moment"', () => {
    const fresh = new Date(Date.now() - 30_000).toISOString();
    expect(`reported ${waitedFor(fresh)} ago`).toBe('reported a moment ago');
  });
  it('says hours and days plainly', () => {
    expect(waitedFor(new Date(Date.now() - 3 * 3600_000).toISOString())).toBe('3 hours');
    expect(waitedFor(new Date(Date.now() - 2 * 86400_000).toISOString())).toBe('2 days');
  });
});
