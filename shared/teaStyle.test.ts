import { describe, expect, it } from 'vitest';
import { teaStyleWord, teaTags } from './teaStyle';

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

describe('teaTags', () => {
  it('puts every Liu Bao on its shelf, whatever name it goes by', () => {
    const teas = [
      { name: 'Inward', variant: 'Liu Bao', chineseName: '六堡茶' },
      { name: 'Aged Liu Bao', variant: 'Aged Liu Bao Tea' },
      { name: 'Malaysian Returned', variant: 'Malaysian Returned Liu Bao' },
      { name: '1111 Liu Bao Tea', chineseName: '1111 六堡茶' },
      { name: '0211 Liubao' },
      // Its name says neither: Adrian did.
      { id: '7400ece7-a8ed-4328-b462-ac18178b9dfa', name: 'Bamboo Leaf Old Tea', variant: 'Bamboo Leaf Old Tea', chineseName: '1990年竹叶老茶' },
    ];
    for (const tea of teas) expect(teaTags({ ...tea, type: 'Dark' }), tea.name).toEqual(['dark', 'liu-bao']);
    expect(teaTags({ name: 'Fu Brick', type: 'Dark' })).not.toContain('liu-bao');
  });

  it('gives a pu’er its family and its type, and teaware none', () => {
    expect(teaTags({ name: 'Small Tuo', type: 'Shou Puer' })).toEqual(['puer', 'shou']);
    expect(teaTags({ name: 'Yiwu', type: 'Sheng' })).toEqual(['puer', 'sheng']);
    expect(teaTags({ name: 'Lotus Rougui', type: 'Oolong' })).toEqual(['oolong', 'yancha']);
    expect(teaTags({ name: 'Liu Bao jar', type: 'Teaware' })).toEqual([]);
  });
});
