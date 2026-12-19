import { describe, expect, it } from 'vitest';
import { privateHostNoLine, privateHostNoWhy } from './DeniedView';

describe("the host's no on a person's own table", () => {
  it('is one plain line that names the host', () => {
    expect(privateHostNoLine('Sandbox Owner')).toBe('Sandbox Owner could not seat you this time.');
  });

  it('still reads when the table names nobody', () => {
    expect(privateHostNoLine(null)).toBe('The host could not seat you this time.');
    expect(privateHostNoLine('  ')).toBe('The host could not seat you this time.');
  });
});

describe('why a person\'s own table said no', () => {
  it('says whose table it is, what the guest can do, and that only the host sees it', () => {
    expect(privateHostNoWhy('Ana Host')).toBe('This is Ana’s own table and Ana chooses who sits. If Ana would want you there, say so. Only Ana sees it.');
  });

  it('still reads when the table names nobody', () => {
    expect(privateHostNoWhy(null)).toBe('This is the host’s own table and the host chooses who sits. If the host would want you there, say so. Only the host sees it.');
  });
});
