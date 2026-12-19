import { describe, expect, it } from 'vitest';
import { publishWithoutEntryRefusal } from '../src/wisdomEntryPrompt';
import ids from '../../shared/needsYou/wisdomEntryIds.json';

describe('a tea goes on the shop told through the schema', () => {
  it('refuses a tea with no composed entry unless Adrian said so', () => {
    expect(publishWithoutEntryRefusal('no-entry-yet', 'Shou Puer', true, false)).toMatchObject({ error: 'no_wisdom_entry' });
    expect(publishWithoutEntryRefusal('no-entry-yet', 'Shou Puer', true, true)).toBeNull();
  });
  it('lets through hiding, teaware and teas with an entry', () => {
    expect(publishWithoutEntryRefusal('no-entry-yet', 'Shou Puer', false, false)).toBeNull();
    expect(publishWithoutEntryRefusal('no-entry-yet', 'Teaware', true, false)).toBeNull();
    expect(publishWithoutEntryRefusal((ids as string[])[0], 'Oolong', true, false)).toBeNull();
  });
});
