import { describe, expect, it } from 'vitest';
import type { Product } from '../types';
import { spreadAmount } from './invoiceLineAmounts';
import { teaMessage } from './TeaMessageModal';

const tea = (over: Partial<Product>) => ({ productName: 'Aged Liu Bao', type: 'Dark', originRegion: 'Guangxi', supplier: 'Huang Wei', shortCode: 'V12T3', ...over }) as Product;

describe('one tea on several lines of an invoice, given one amount', () => {
  it('adds to the last line and takes away from the end', () => {
    expect(spreadAmount([50, 100], 200)).toEqual([50, 150]);
    expect(spreadAmount([50, 100], 120)).toEqual([50, 70]);
    expect(spreadAmount([50, 100], 30)).toEqual([30, 0]);
    expect(spreadAmount([50], 0)).toEqual([0]);
  });
});

describe('the message about teas', () => {
  it('says nothing until a tea is chosen', () => {
    expect(teaMessage('recommend', 'Mei', [], 'Hello')).toBe('');
  });

  it('names the teas by the names given to them, with the note, and never who they came from', () => {
    const said = teaMessage('recommend', 'Mei', [tea({}), tea({ givenName: 'Inward', originRegion: undefined })], ' For the rain. ', 'the full moon table');
    expect(said).toContain('Following our session at the full moon table');
    expect(said).toContain('• Aged Liu Bao · Dark, Guangxi');
    expect(said).toContain('• Inward · Dark');
    expect(said).toContain('\nFor the rain.\n');
    expect(said).not.toMatch(/Huang|V12/);
  });

  it('offers one tea as a sample', () => {
    expect(teaMessage('sample', 'Mei', [tea({})], '')).toContain("I have a sample of Aged Liu Bao I'd love to send you: Dark, Guangxi.");
  });
});
