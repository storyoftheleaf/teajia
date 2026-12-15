import assert from 'node:assert/strict';
import test from 'node:test';
import { judgePrompt, parseVerdict } from '../lib/judge.mjs';

test('a clear approval is read as an approval', () => {
  assert.deepEqual(parseVerdict('{"choice": "approve", "reason": "Every fact is in the note."}'), { choice: 'approve', reason: 'Every fact is in the note.' });
});

test('anything unreadable goes to Adrian, never up', () => {
  assert.equal(parseVerdict('I think this is fine.').choice, 'ask');
  assert.equal(parseVerdict('{"choice": "yes"}').choice, 'ask');
  assert.equal(parseVerdict('{"choice": "approve", "reason": ').choice, 'ask');
});

test('a rework carries its fix', () => {
  assert.deepEqual(parseVerdict('{"choice": "rework", "reason": "No research note.", "fix": "Research the route."}'), { choice: 'rework', reason: 'No research note.', fix: 'Research the route.' });
});

test('the prompt carries the page rules and says when the research note is missing', () => {
  const prompt = judgePrompt({ kind: 'claim', groupLabel: 'Naka', groupMeta: 'Place', label: 'Where it is', text: 'Naka is a village.', before: null, scope: 'Naka', sources: [] }, { pages: 'RULE-ONE', voice: 'VOICE' }, null);
  assert.match(prompt, /RULE-ONE/);
  assert.match(prompt, /research note behind the page is missing/);
});

test('an entry names the words nobody could explain, so leaving them out is not held', () => {
  const entry = { kind: 'entry', groupLabel: 'Qing Mao Hong Cha', groupMeta: 'Red', paragraphs: ['Hong cha is red tea.'] };
  assert.match(judgePrompt({ ...entry, leftOut: ['Qing Mao'] }, { pages: '', voice: '' }, null), /left out on purpose \(Adrian, 2026-11-30\): Qing Mao\./);
  assert.doesNotMatch(judgePrompt(entry, { pages: '', voice: '' }, null), /left out on purpose/);
});

test('an entry carries what the name words mean, from the record', () => {
  const entry = { kind: 'entry', groupLabel: 'Bamboo Leaf Old Tea', groupMeta: 'Dark', paragraphs: ['It is wrapped in bamboo leaf.'], nameNotes: ['Bamboo Leaf in the name is how this tea is wrapped: in bamboo leaf.'] };
  assert.match(judgePrompt(entry, { pages: '', voice: '' }, null), /which count as fact: Bamboo Leaf in the name is how this tea is wrapped/);
});

test('an entry shows its closing section, so the judge reads what the page shows', () => {
  const entry = { kind: 'entry', groupLabel: 'Chen Nian Mu Shu Dancong', groupMeta: 'Oolong', paragraphs: ['This is a Dancong.'] };
  const notice = { styleName: 'orchid-scented Dancong', text: 'People notice the orchid scent first.' };
  assert.match(judgePrompt({ ...entry, notice }, { pages: '', voice: '' }, null), /What people often notice in orchid-scented Dancong" .*: People notice the orchid scent first\./);
  assert.match(judgePrompt(entry, { pages: '', voice: '' }, null), /what people often notice: none\./);
});
