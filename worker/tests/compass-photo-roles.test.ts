import { describe, expect, it } from 'vitest';
import { decodeCompassWrite } from '../src/compassCodec';

describe('photo places on a Curate tea', () => {
  it('stores known places as JSON and drops unknown ones', () => {
    const result = decodeCompassWrite({ photo_roles: { 'https://x/a.jpg': 'label', 'https://x/b.jpg': 'kettle' } }, true);
    expect(result).toEqual({ values: { photo_roles: JSON.stringify({ 'https://x/a.jpg': 'label' }) } });
  });

  it('clears with null', () => {
    expect(decodeCompassWrite({ photo_roles: null }, true)).toEqual({ values: { photo_roles: null } });
  });
});
