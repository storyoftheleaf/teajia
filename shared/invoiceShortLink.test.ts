import { describe, expect, it } from 'vitest';
import { invoiceShortCode, invoiceShortPath, parseInvoiceShortCode, shortLinkOrigin } from './invoiceShortLink';

const TOKEN = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';

describe('the short invoice link', () => {
  it('is the invoice number and twelve characters of the token', () => {
    expect(invoiceShortCode('TJB-00007', TOKEN)).toBe('TJB-00007-0a1b2c3d4e5f');
    expect(invoiceShortPath('TJB-00007', TOKEN)).toBe('/i/TJB-00007-0a1b2c3d4e5f');
  });

  it('reads back to the same two halves, dashes in the number included', () => {
    expect(parseInvoiceShortCode('TJB-00007-0a1b2c3d4e5f')).toEqual({ reference: 'TJB-00007', tokenPrefix: '0a1b2c3d4e5f' });
    expect(parseInvoiceShortCode(encodeURIComponent('INV 2026-01-0a1b2c3d4e5f'))).toEqual({ reference: 'INV 2026-01', tokenPrefix: '0a1b2c3d4e5f' });
  });

  it('refuses a short or odd token, and a number that could break the path', () => {
    expect(parseInvoiceShortCode('TJB-00007-0a1b')).toBeNull();
    expect(parseInvoiceShortCode('TJB-00007-zzzzzzzzzzzz')).toBeNull();
    expect(parseInvoiceShortCode('-0a1b2c3d4e5f')).toBeNull();
    expect(invoiceShortCode('a/b', TOKEN)).toBeNull();
    expect(invoiceShortCode('TJB-00007', 'short')).toBeNull();
    expect(invoiceShortCode(null, TOKEN)).toBeNull();
  });

  it('is printed on the bare domain', () => {
    expect(shortLinkOrigin('https://www.teajia.com/')).toBe('https://teajia.com');
    expect(shortLinkOrigin('http://localhost:7777')).toBe('http://localhost:7777');
  });
});
