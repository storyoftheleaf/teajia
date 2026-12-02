import { describe, expect, it } from 'vitest';
import { rejectReasonText } from './RejectReasonSheet';

describe('the words a Reject reason saves', () => {
  it('keeps the tapped reasons in their own order, then the note', () => {
    expect(rejectReasonText(['Quality not there', 'Too expensive'], ' thin finish ')).toBe('Too expensive, Quality not there. thin finish');
  });
  it('saves a tapped reason alone, or a note alone', () => {
    expect(rejectReasonText(['Have one like it'], '')).toBe('Have one like it');
    expect(rejectReasonText([], 'too smoky')).toBe('too smoky');
    expect(rejectReasonText([], '  ')).toBe('');
  });
});
