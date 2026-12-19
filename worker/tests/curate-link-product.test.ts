import { describe, expect, it } from 'vitest';
import { linkRefusal } from '../src/mcpTools/curateLinkProduct';

describe('curate_link_product refusals', () => {
  const entry = { id: 'tea', draft_product_id: null };
  it('joins an unlinked pair', () => {
    expect(linkRefusal(entry, { id: 'p', source_compass_entry_id: null }, 0)).toBeNull();
  });
  it('refuses a missing product, a product of another tea, a tea already linked, and a second product', () => {
    expect(linkRefusal(entry, null, 0)).toMatch(/No product/);
    expect(linkRefusal(entry, { id: 'p', source_compass_entry_id: 'other' }, 0)).toMatch(/another Curate tea/);
    expect(linkRefusal({ id: 'tea', draft_product_id: 'q' }, { id: 'p', source_compass_entry_id: null }, 0)).toMatch(/already linked/);
    expect(linkRefusal(entry, { id: 'p', source_compass_entry_id: null }, 1)).toMatch(/Another product/);
  });
});
