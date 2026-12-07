import { describe, expect, it } from 'vitest';
import { styleInGeneral, teaPageLabel } from './noticeHeading';

describe('the heading over a kind of tea on a tea page', () => {
  it('names the kind and says it is general', () => {
    expect(styleInGeneral('Phoenix Dancong')).toBe('Phoenix Dancong in general');
    expect(teaPageLabel('What people often notice in aged Wuyi rock tea')).toBe('Aged Wuyi rock tea in general');
  });
  it('leaves other labels as they are', () => {
    expect(teaPageLabel('What people often notice')).toBe('What people often notice');
    expect(teaPageLabel('Terroir')).toBe('Terroir');
  });
});
