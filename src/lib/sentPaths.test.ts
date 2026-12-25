import { describe, expect, it } from 'vitest';
import { collectionShow, salesPathFromCollections, salesPathFromSent, sentInvoicePath } from './sentPaths';

describe('salesPathFromSent', () => {
  it('opens an old invoice link on the same invoice, its delete question still asked', () => {
    expect(salesPathFromSent('?send=invoice%3Aabc')).toBe(sentInvoicePath('abc'));
    expect(salesPathFromSent('?send=invoice%3Aabc&remove=invoice%3Aabc')).toBe(sentInvoicePath('abc', 'delete'));
  });
  it('opens an old collection link under Links', () => {
    expect(salesPathFromSent('?send=collection%3Apub')).toBe('/admin/activity?tab=orders&show=links&send=collection%3Apub');
    expect(salesPathFromSent('?kind=collection&shown=all')).toBe('/admin/activity?tab=orders&show=links&shown=all');
  });
  it('keeps the old lists and the search', () => {
    expect(salesPathFromSent('?owed=1&q=tiya')).toBe('/admin/activity?tab=orders&show=unpaid&search=tiya');
    expect(salesPathFromSent('?paid=1')).toBe('/admin/activity?tab=orders&show=paid');
    expect(salesPathFromSent('')).toBe('/admin/activity?tab=orders');
  });
});

describe('salesPathFromCollections', () => {
  it('opens the old Collections page, its lists and its new form as a tab of Sales', () => {
    expect(salesPathFromCollections('')).toBe('/admin/activity?tab=collections');
    expect(salesPathFromCollections('?tab=draft')).toBe('/admin/activity?tab=collections&show=draft');
    expect(salesPathFromCollections('?list=inbound')).toBe('/admin/activity?tab=collections&show=inbound');
    expect(salesPathFromCollections('?new=1')).toBe('/admin/activity?tab=collections&new=1');
  });
  it('reads the choice from the address, and never takes the Sales tab for one', () => {
    expect(collectionShow(new URLSearchParams('tab=collections&show=active'))).toBe('active');
    expect(collectionShow(new URLSearchParams('tab=collections&show=unpaid'))).toBe('all');
  });
});
