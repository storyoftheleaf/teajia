import { describe, expect, it } from 'vitest';
import { canonicalYixingClay, stockClayReading, TEAWARE_CLAY_CHOICES, yixingTeapotClay } from './teawareClay';
import { YIXING_CLAY_WORDS } from './yixingClayWords';
import { YIXING_CLAYS, YIXING_WHEEL } from './yixingClays';
import measured from '../../scripts/yixing-wheel/measured.json';

describe('Stock clay reading', () => {
  it.each([
    ['Jianshui purple clay', 'Wanyao village', 'www.ihchina.cn'],
    ['Chaozhou clay', 'Fengxi', 'www.ihchina.cn'],
  ])('links the regional material %s to a documented tradition', (material, excerpt, domain) => {
    const reading = stockClayReading({ material });
    expect(reading?.paragraphs.join(' ')).toContain(excerpt);
    expect(reading?.paragraphs[0]).toContain('Teajia lists the clay as ' + material + '.');
    expect(reading?.links?.[0].href).toContain(domain);
  });

  it('separates a regional Stock label, a named clay and an owner confirmation', () => {
    for (const material of ['Clay', 'Rock mine clay', 'White clay', 'Red clay', 'Purple clay', 'Possibly Yixing clay']) {
      expect(stockClayReading({ material })).toBeUndefined();
    }
    expect(stockClayReading({ material: 'Yixing clay', teawareDetails: { is_yixing: false } })).toBeUndefined();
    expect(stockClayReading({ material: 'Chaozhou clay', teawareDetails: { clay_type: '朱泥' } })).toBeUndefined();
  });

  it('keeps entered clay history intact without crediting an unrelated source for it', () => {
    const reading = stockClayReading({ material: 'Jianshui purple clay', teawareDetails: { clay_history: 'Record from this workshop.' } });
    expect(reading?.paragraphs).toEqual(['Teajia lists the clay as Jianshui purple clay.', 'Record from this workshop.']);
    expect(reading?.links).toBeUndefined();
  });
});

describe('A Yixing teapot’s clay on the wheel', () => {
  it('lights a clay only when the record names it', () => {
    for (const name of ['Zini', 'Zi Ni', '紫泥', 'Yixing zini']) {
      expect(yixingTeapotClay({ material: 'Yixing clay', teawareDetails: { clay_type: name } })?.clay?.id, name).toBe('zi-ni');
    }
    expect(yixingTeapotClay({ material: 'Yixing clay' })).toEqual({ otherName: undefined, history: undefined });
    expect(yixingTeapotClay({ material: '宜兴紫砂' })).toBeDefined();
    const possible = yixingTeapotClay({ material: 'Yixing clay', teawareDetails: { clay_type: 'Possibly Zhuni' } });
    expect(possible?.clay).toBeUndefined();
    expect(possible?.possibly?.id).toBe('zhu-ni');
    expect(yixingTeapotClay({ material: 'Yixing clay', teawareDetails: { clay_type: 'Zini', clay_history: 'From this workshop.' } })?.history).toBe('From this workshop.');
  });

  it('gives the wheel to Yixing teapots alone, and never two clay sections', () => {
    expect(yixingTeapotClay({ material: 'Red clay' })).toBeUndefined();
    expect(yixingTeapotClay({ material: 'Possibly Yixing clay' })).toBeUndefined();
    expect(yixingTeapotClay({ material: 'Chaozhou clay', teawareDetails: { clay_type: '朱泥' } })).toBeUndefined();
    expect(yixingTeapotClay({ material: 'Yixing clay', teawareDetails: { is_yixing: false } })).toBeUndefined();
    expect(yixingTeapotClay({ material: '', teawareDetails: { is_yixing: true } })).toBeDefined();
    expect(stockClayReading({ material: 'Yixing clay', teawareDetails: { clay_type: 'Zini' } })).toBeUndefined();
  });

  it('keeps the wheel to teapots, and a cup keeps its recorded history', () => {
    const cup = { material: 'Yixing clay', subcategory: 'cup', teawareDetails: { clay_type: 'Zini', clay_history: 'From this workshop.' } };
    expect(yixingTeapotClay(cup)).toBeUndefined();
    expect(stockClayReading(cup)?.paragraphs).toContain('From this workshop.');
    for (const subcategory of ['pot', 'Teapot', '']) expect(yixingTeapotClay({ ...cup, subcategory }), subcategory).toBeDefined();
  });

  it('knows every name Stock can save', () => {
    expect(TEAWARE_CLAY_CHOICES).toEqual(expect.arrayContaining(['Zini', 'Hongni', 'Benshan lüni', 'Zhuni', 'Duanni', 'Dicaoqing', 'Yixing clay', 'Jianshui purple clay', 'Chaozhou clay']));
    expect(canonicalYixingClay('Possibly Zhu Ni')).toBe('Zhuni');
    expect(canonicalYixingClay('底槽清')).toBe('Dicaoqing');
  });

  it('has words and sources for every clay, and a drawn slice for every place on the wheel', () => {
    const ids = YIXING_CLAYS.map(clay => clay.id);
    expect(Object.keys(YIXING_CLAY_WORDS).sort()).toEqual([...ids].sort());
    for (const id of ids) expect(YIXING_CLAY_WORDS[id].sources.length, id).toBeGreaterThan(0);
    for (const slice of YIXING_WHEEL) expect(ids).toContain(slice.clay);
    expect(measured).toHaveLength(YIXING_WHEEL.length);
  });
});
