import { describe, expect, it } from 'vitest';
import { marksOn, parseMarks } from './wordMarks';

describe('highlighted words', () => {
  const text = 'Honey sits underneath. Honey comes back in the third steep.';

  it('joins highlights that overlap or touch, in reading order', () => {
    expect(marksOn(text, [{ start: 6, quote: 'sits underneath' }, { start: 0, quote: 'Honey sits' }])).toEqual([{ start: 0, quote: 'Honey sits underneath' }]);
  });

  it('follows its words when the text around them moves, to the nearest place they stand', () => {
    expect(marksOn(`Today. ${text}`, [{ start: 23, quote: 'Honey' }])).toEqual([{ start: 30, quote: 'Honey' }]);
  });

  it('drops a highlight whose words are gone, and anything that is not a highlight', () => {
    expect(marksOn(text, [{ start: 0, quote: 'Orchid' }])).toEqual([]);
    expect(parseMarks('[{"start":-1,"quote":"a"},{"start":2},null,{"start":0,"quote":"Honey"}]')).toEqual([{ start: 0, quote: 'Honey' }]);
    expect(parseMarks('broken')).toEqual([]);
  });
});
