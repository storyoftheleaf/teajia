import { describe, expect, it } from 'vitest';
import { privateHostNoLine } from './DeniedView';

describe("the host's no on a person's own table", () => {
  it('is one plain line that names the host', () => {
    expect(privateHostNoLine('Sandbox Owner')).toBe('Sandbox Owner could not seat you this time.');
  });

  it('still reads when the table names nobody', () => {
    expect(privateHostNoLine(null)).toBe('The host could not seat you this time.');
    expect(privateHostNoLine('  ')).toBe('The host could not seat you this time.');
  });
});
