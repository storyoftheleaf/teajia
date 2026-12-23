// Guard: the Wisdom web (scripts/wisdom-graph/build.mjs) is current, every tie in it
// resolves, nothing public leans on something private, and every place ends in a country.
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('the Wisdom web', () => {
  it('builds with no broken tie and matches the committed file', () => {
    expect(() => execFileSync('node', ['scripts/wisdom-graph/build.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  }, 60_000);
});
