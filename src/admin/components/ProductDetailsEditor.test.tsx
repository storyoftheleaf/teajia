import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProductDetailsEditor } from './ProductDetailsEditor';
import type { Product } from '../types';

const tea = (over: Partial<Product> = {}) => ({
  id: 't1', givenName: 'Aged Mother Tree Dancong', productName: 'Chen Nian Mu Shu Dancong', type: 'Oolong',
  description: 'Leaf from the Jilong Kan mother bush.', processingNotes: '', lore: '', terroir: '', cultivar: '', ...over,
}) as Product;

describe('ProductDetailsEditor', () => {
  it('offers an unknown fact as a quiet "+", never a blank box (Adrian, 2026-12-15)', () => {
    const markup = renderToStaticMarkup(<ProductDetailsEditor product={tea()} />);
    expect(markup).toContain('>+ How it was made<');
    expect(markup).not.toContain('Lore');
    expect(markup).not.toContain('Terroir');
    expect(markup).toContain('Strain');
    expect(markup).toContain('This lot');
  });

  it('shows a fact as its field once it is known, and keeps older notes that hold words', () => {
    const markup = renderToStaticMarkup(<ProductDetailsEditor product={tea({ processingNotes: 'Charcoal roast', lore: 'An old story' })} />);
    expect(markup).not.toContain('>+ How it was made<');
    expect(markup).toContain('Charcoal roast');
    expect(markup).toContain('Lore (older note)');
  });
});
