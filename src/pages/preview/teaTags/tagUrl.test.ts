import { describe, expect, it } from 'vitest';
import { printedCode, tagName, teaTagShortUrl, TAG_URL_MAX } from './tagUrl';

describe('the address on a tea tag', () => {
  it('is the short code in capitals', () => {
    expect(teaTagShortUrl('V1T10')).toBe('HTTPS://TEAJIA.COM/Q/V1T10');
    expect(teaTagShortUrl('v13 o2')).toBe('HTTPS://TEAJIA.COM/Q/V13O2');
  });
  it('stays inside a version 2 QR for the longest code the shop can hand out', () => {
    expect(teaTagShortUrl('ABCD9999T99999')!.length).toBeLessThanOrEqual(TAG_URL_MAX);
  });
  it('refuses anything that is not a tea code', () => {
    expect(teaTagShortUrl('yiwu')).toBeNull();
    expect(teaTagShortUrl('V1')).toBeNull();
    expect(teaTagShortUrl(null)).toBeNull();
  });
  it('prints the code in two parts', () => {
    expect(printedCode('V36T104')).toEqual(['V36', 'T104']);
  });
  it('moves the year beside the code and keeps every other word', () => {
    expect(tagName('2019 Lao Ban Zhang Ancient Tree Sheng (spring)')).toEqual({ name: 'Lao Ban Zhang Ancient Tree Sheng (spring)', year: '2019' });
    expect(tagName('Da Hong Pao')).toEqual({ name: 'Da Hong Pao', year: null });
  });
});
