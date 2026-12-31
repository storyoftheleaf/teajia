import { describe, expect, it } from 'vitest';
import { teaStyleWord } from './teaStyle';

describe('teaStyleWord (Adrian, 2026-12-19: "oolong is actually yancha")', () => {
  it('places a named rock tea under Yancha', () => {
    expect(teaStyleWord({ name: 'Amitabha Rougui', type: 'Oolong' })).toBe('Yancha');
    expect(teaStyleWord({ name: 'Muyun Da Hong Pao', type: 'Oolong' })).toBe('Yancha');
  });
  it('reads Dancong and Liu Bao from the name', () => {
    expect(teaStyleWord({ name: 'Mi Lan Xiang Dancong', type: 'Oolong' })).toBe('Dancong');
    expect(teaStyleWord({ name: 'Organic Liu Bao, Grade 5', type: 'Dark' })).toBe('Liu Bao');
  });
  // The same words tests/shop-tile-style.spec.ts reads off the shop's tiles. A new
  // Wisdom page can change one; this check runs on every pull request, that one does not.
  it('gives each tea on the tile test its word', () => {
    const word = (name: string, type: string) => teaStyleWord({ name, type });
    expect(word('Moonlight White', 'White')).toBe('Moonlight White');
    expect(word('Fujian white', 'White')).toBe('Fujian white');
    expect(word('Taiwan oolong', 'Oolong')).toBe('Taiwan oolong');
    expect(word('Tieguanyin', 'Oolong')).toBe('Tieguanyin');
    expect(word('Rougui', 'Oolong')).toBe('Yancha');
    expect(word('Plain white tea', 'White')).toBeNull();
  });
  it('never guesses from a place or repeats the shelf', () => {
    expect(teaStyleWord({ name: 'Wuyi Mountain Oolong', type: 'Oolong' })).toBeNull();
    expect(teaStyleWord({ name: 'Dragon Shou', type: 'Shou Puer' })).toBeNull();
    expect(teaStyleWord({ name: 'Liu Bao', type: 'Oolong' })).toBeNull();
    expect(teaStyleWord({ name: 'Naka Gushu', type: 'Shou Puer' })).toBeNull();
  });
});
