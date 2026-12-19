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
  it('never guesses from a place or repeats the shelf', () => {
    expect(teaStyleWord({ name: 'Wuyi Mountain Oolong', type: 'Oolong' })).toBeNull();
    expect(teaStyleWord({ name: 'Dragon Shou', type: 'Shou Puer' })).toBeNull();
    expect(teaStyleWord({ name: 'Liu Bao', type: 'Oolong' })).toBeNull();
    expect(teaStyleWord({ name: 'Naka Gushu', type: 'Shou Puer' })).toBeNull();
  });
});
