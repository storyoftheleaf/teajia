import { expect, it } from 'vitest';
import { hasWisdomEntry, wisdomEntryPrompt } from '../src/wisdomEntryPrompt';
import { GENERATED_ENTRIES } from '../../src/wisdom/reference/generatedEntries';

it('knows the same approved entries the shop page shows', () => {
  for (const id of Object.keys(GENERATED_ENTRIES)) expect(hasWisdomEntry(id)).toBe(true);
  expect(hasWisdomEntry('a-tea-added-today')).toBe(false);
});

it('a newly added tea is told its entry is still to write; teaware and written teas are not', () => {
  expect(wisdomEntryPrompt('a-tea-added-today', 'Oolong')).toMatchObject({ wisdom_entry: 'missing', wisdom_entry_next: expect.stringContaining('/tea-wisdom') });
  expect(wisdomEntryPrompt('a-cup', 'Teaware')).toEqual({});
  expect(wisdomEntryPrompt('eafe9534-659a-47d5-bf71-8ab5cf9312d0', 'Oolong')).toEqual({});
});
