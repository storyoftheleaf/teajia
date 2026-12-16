import { describe, expect, it } from 'vitest';
import { joinPhone, splitPhone } from './PhoneNumberInput';

describe('splitPhone', () => {
  it('finds the country by its longest code', () => {
    expect(splitPhone('+62 812 345 678')).toEqual({ region: 'ID', code: '+62', local: '812345678' });
    expect(splitPhone('+886912345678')).toMatchObject({ region: 'TW', code: '+886', local: '912345678' });
    expect(splitPhone('+15551234', 'CA')).toMatchObject({ region: 'CA', code: '+1' });
  });
  it('keeps bare digits without a country, and an unlisted code as typed', () => {
    expect(splitPhone('0812345678')).toEqual({ region: '', code: '', local: '0812345678' });
    expect(splitPhone('+9991234567')).toMatchObject({ region: 'other' });
  });
});

describe('joinPhone', () => {
  it('drops the home zero once a country is picked, so the number works abroad', () => {
    expect(joinPhone({ region: 'ID', code: '+62', local: '0812345678' })).toBe('+62812345678');
    expect(joinPhone({ region: 'ID', code: '+62', local: '812345678' })).toBe('+62812345678');
  });
  it('keeps the zero with no country, and for Italy', () => {
    expect(joinPhone({ region: '', code: '', local: '0812345678' })).toBe('0812345678');
    expect(joinPhone({ region: 'IT', code: '+39', local: '0612345678' })).toBe('+390612345678');
  });
  it('is empty with no number', () => {
    expect(joinPhone({ region: 'ID', code: '+62', local: '' })).toBe('');
  });
});
