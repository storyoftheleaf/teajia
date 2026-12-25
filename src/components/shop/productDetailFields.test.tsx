import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { InventoryItem } from '../../types';
import { AlcoveAboutSection } from './alcove/AlcoveAboutSection';
import { definingFigure, plantFigure, productGallery, teaIntroduction, teaReading, teawareFacts, teawareReading } from './productDetailFields';

const item: InventoryItem = {
  id: 'test', category: 'tea', type: 'Shou', name: 'Test', variant: '', year: '', origin: '',
  stock_g: 0, cost_price: '0', description: 'Introduction text', tags: [], image: '/one.jpg',
  additionalImages: ['/two.jpg', '/three.jpg', '/four.jpg'],
};

describe('product fields on the page and quick view', () => {
  it('preserves the quick view chapters and gallery while the page separates the style reference', () => {
    const tea = { ...item, lore: 'Origin story', terroir: 'From this place', processingNotes: 'Process\n## Style aroma reference\nCited style detail' };
    const card = renderToStaticMarkup(<AlcoveAboutSection reading={teaReading(tea, 'card')} />);
    const page = renderToStaticMarkup(<AlcoveAboutSection reading={teaReading(tea, 'page')} variant="page" />);
    for (const text of ['Origin story', 'From this place']) {
      expect(card).toContain(text);
      expect(page).toContain(text);
    }
    expect(card).toContain('Style aroma reference');
    expect(card).toContain('Introduction text');
    // The box line is built from records; the description stays whole in About this tea.
    expect(teaReading(tea, 'page').introduction).toBeUndefined();
    expect(page).toContain('Introduction text');
    expect(page).not.toContain('Cited style detail');
    expect(productGallery(tea, 'card').allImages).toHaveLength(3);
    expect(productGallery(tea, 'page').allImages).toHaveLength(4);
  });

  it('opens on the kind of tea, its place and plant, from the records', () => {
    expect(teaReading({ ...item, name: 'Test', description: 'Test.' }, 'page').introduction).toBeUndefined();
    expect(teaReading({ ...item, description: '', form: 'Loose Leaf', origin: 'Wuzhou, Guangxi' }, 'page').introduction)
      .toBe('Shou, a pu’er from Wuzhou in Guangxi.');
    expect(teaReading({ ...item, form: 'Cake', origin: 'Menghai, Yunnan, China' }, 'page').introduction)
      .toBe('Shou, a pu’er cake from Menghai in Yunnan.');
    expect(teaReading({ ...item, type: '', description: '', form: 'Loose Leaf', origin: 'Wuzhou, Guangxi' }, 'page').introduction)
      .toBe('This tea comes from Wuzhou in Guangxi.');
    // The plant is said plainly, never as someone's word (Adrian, 2026-12-15).
    expect(teaReading({ ...item, type: 'Sheng Puer', description: '', form: 'Loose Leaf', origin: 'Bulang Mountain, China', plantKind: 'wild' }, 'page').introduction)
      .toBe('Harvested from wild trees: Sheng Puer from Bulang Mountain.');
    // Adrian, 2026-12-15: say what kind of tea it is first, place the mountain in Chaozhou,
    // and say what the words of the name mean. A description's claim never reaches the box.
    const dancong: InventoryItem = { ...item, type: 'Oolong', variant: 'Jilong Kan Mother Tree Dancong', form: 'Loose Leaf',
      origin: 'Phoenix Mountain, Chaozhou, China', plantKind: 'mother_tree', plantAgeYears: 300,
      cultivar: 'Jilong Kan (鸡笼刊), Zhi Lan Xiang aroma type', description: 'Made in 2006 and kept dry in Guangzhou ever since.' };
    // Adrian, 2026-12-15: Phoenix said once, the tree is the Jilong Kan mother tree itself,
    // and the line opens on the most defining fact, then widens: tree › aroma type › kind › family › place.
    // The aroma type describes the scent and closes the line; it is not a rung.
    // The tree's age is the figure beside the year, never said again in the line (Adrian's 300-twice note).
    expect(teaReading(dancong, 'page').introduction).toBe('Picked from the Jilong Kan (chicken coop) mother tree itself: '
      + 'Dancong, an oolong from Phoenix Mountain in Chaozhou, with a Zhi Lan Xiang (orchid fragrance) scent.');
    expect(teaReading({ ...dancong, plantKind: 'old_tree', plantAgeYears: undefined }, 'page').introduction)
      .toBe('Picked from old trees (gushu): Dancong, an oolong from Phoenix Mountain in Chaozhou. '
        + 'Its strain is Jilong Kan (chicken coop), with a Zhi Lan Xiang (orchid fragrance) scent.');
    expect(teaReading(dancong, 'page').sections[0].paragraphs).toEqual(['Made in 2006 and kept dry in Guangzhou ever since.']);
  });

  it('sets the defining plant beside the year', () => {
    expect(plantFigure({ plantKind: 'wild' })).toEqual({ value: 'Wild', label: 'trees', to: '/wisdom/grade/wild', words: 'wild trees', rung: 'old trees' });
    expect(plantFigure({ plantKind: 'mother_tree', plantAgeYears: 300 })).toEqual({ value: '300', label: 'year mother tree', to: '/wisdom/grade/mother-tree', words: 'mother tree', rung: 'one plant' });
    expect(plantFigure({ plantKind: 'garden' })).toBeUndefined();
    expect(plantFigure({})).toBeUndefined();
  });

  it('leads the object facts with its form, capacity and condition', () => {
    const ware: InventoryItem = { ...item, category: 'ware', form: 'Hexagonal', capacityMl: 250, material: 'Clay',
      teawareDetails: { mark: 'Incised', condition: 'Small rim chip' } };
    expect(teawareFacts(ware).filter(fact => fact.value).map(fact => fact.label))
      .toEqual(['Form', 'Capacity', 'Condition', 'Material', 'Mark']);
  });
  it('replaces the reviewed lot’s disputed prose on both surfaces while retaining independently recorded fields', () => {
    const tea = { ...item, name: 'Y562', id: 'cb7efd7b-9da6-4dc8-be76-3c7e69bdb02e',
      lore: "The Y562 is a named export recipe from Yunnan's state tea trade house, not an anonymous cake. In old puerh coding the Y prefix marks it as the Yunnan Tea Import and Export Company, and Jixing, meaning fortune, was their export brand. The number itself is shorthand for leaf grade and factory. Grade 5 to 6 points to fine tender leaf, in contrast to the coarse ripe bricks of the same period.",
      terroir: "The leaf comes from Menghai, a warm humid county in southern Yunnan near the Burma and Laos borders. This is the historic home of large-leaf puerh, where old tea plants grow in red iron-rich soil. The climate is hot in summer and mild in winter, which suits the thick fleshy leaves that puerh needs.",
      processingNotes: "Ripe puerh is made by wo dui, a wet piling step developed in the early 1970s where damp leaves are heaped and turned so microbes speed up the ageing. Rather than pressed into a cake, this lot was kept loose in a 100 gram box, then aged in Hong Kong dry storage from around 1993, a steady climate that lets the tea settle cleanly. Ripe puerh of this age drinks dark, smooth, and thick in the mouth.",
      experience: 'Separately recorded experience' };
    for (const surface of ['card', 'page'] as const) {
      const read = (row: InventoryItem) => {
        const reading = teaReading(row, surface);
        return [reading.introduction, ...reading.sections.flatMap(section => section.paragraphs)].filter(Boolean);
      };
      const text = read(tea);
      expect(text).toEqual([item.description]);
      expect(read({ ...tea, lore: '  ' + tea.lore.replace(/ /g, '\n') + '  ',
        terroir: 'Newly confirmed origin' }))
        .toEqual([item.description, 'Newly confirmed origin']);
      expect(read({ ...tea, id: 'different-lot' }))
        .toEqual([item.description, tea.lore, tea.terroir, tea.processingNotes]);
    }
  });

  it('never shows the imported Mood and Experience text on a tea', () => {
    const tea = { ...item, mood: 'bold warmth', experience: 'The cinnamon hits immediately.' };
    for (const surface of ['card', 'page'] as const) {
      const reading = teaReading(tea, surface);
      expect(reading.sections.map(section => section.label)).not.toContain('Mood');
      expect(reading.sections.map(section => section.label)).not.toContain('Experience');
      expect(reading.sections.flatMap(section => section.paragraphs)).not.toContain(tea.experience);
    }
  });

  it('maps vessel data into the same reading component and carries the originating shop into suggested teas', () => {
    const ware: InventoryItem = { ...item, category: 'ware', form: 'Hexagonal', material: 'Unknown',
      teawareDetails: { mark: 'Incised characters', recommended_tea_type: 'Oolong', clay_history: 'Clay history text' } };
    expect(teawareFacts(ware).filter(fact => fact.value).map(fact => fact.label)).toEqual(['Form', 'Mark']);
    const page = renderToStaticMarkup(<MemoryRouter><AlcoveAboutSection reading={teawareReading(ware, 'fixture-shop')} variant="page" /></MemoryRouter>);
    expect(page).toContain('Clay history text');
    expect(page).toContain('/shop?type=Oolong&amp;store=fixture-shop');
    expect(page).not.toContain('Flavor &amp; Aroma Profile');
  });

  it('picks the second figure from the ladder: plant, aroma, strain, grade, pressed piece, never loose leaf', () => {
    const tea = { variant: '', name: 'Qishi Niandai Gong Ting Pu\'er', chineseName: '七十年代宮廷普洱', form: 'Loose Leaf' };
    expect(definingFigure(tea)).toMatchObject({ value: 'Gong Ting', label: 'grade', rung: 'grade' });
    expect(definingFigure({ variant: '', name: 'Jasmine Tea', chineseName: '茉莉花茶', form: 'Loose Leaf' })).toMatchObject({ value: 'Jasmine tea', label: 'kind of tea' });
    expect(definingFigure({ ...tea, cultivar: 'Zhi Lan Xiang aroma type' })).toMatchObject({ label: 'aroma', rung: 'aroma' });
    expect(definingFigure({ ...tea, cultivar: 'Zhi Lan Xiang aroma type', plantKind: 'wild' })).toMatchObject({ rung: 'old trees' });
    expect(definingFigure({ variant: '', name: 'Plain', form: 'Loose Leaf' })).toBeUndefined();
    // The ginseng aroma in the name outranks the grade (Adrian, 2026-12-16: "the ginseng is the interesting aspect").
    expect(definingFigure({ ...tea, chineseName: '七十年代蔘香宮廷普洱' }))
      .toMatchObject({ value: 'Ginseng', label: 'aroma', to: '/wisdom/grade/shen-xiang', rung: 'aroma' });
    expect(teaReading({ ...item, ...tea, type: 'Shou Puer', description: '', chineseName: '七十年代蔘香宮廷普洱' }, 'page').introduction)
      .toBe('Shou Puer, with a ginseng aroma.');
    // With no place, the aroma closes the line instead of leaving the box to the old rows.
    expect(teaReading({ ...item, type: 'Shou Puer', description: '', cultivar: 'Zhi Lan Xiang aroma type' }, 'page').introduction)
      .toMatch(/^Shou.*with a Zhi Lan Xiang \(orchid fragrance\) scent\.$/);
    expect(definingFigure({ variant: '', name: 'Plain', form: 'Cake', pieceWeightG: 357 })).toMatchObject({ value: '357 g', label: 'cake', rung: 'piece' });
  });
});

describe('the line under the year', () => {
  it('describes sticky rice as a scent without implying an ingredient', () => {
    const tea = { ...item, type: 'Shou Puer', form: 'Cake', name: 'Wuliangshan Sticky Rice Ripe',
      origin: "Wuliang Mountain, Jingdong County, Pu'er City, Yunnan, China",
      description: '100% pu’er, with nothing added. It carries a sticky rice scent of its own.' };
    expect(teaIntroduction(tea))
      .toBe("Shou Puer, a tea cake from Wuliang Mountain in Jingdong County, Pu'er City, Yunnan, with a sticky rice scent.");
  });

  it.each([
    ['Northern Vietnam highlands, on the Yunnan border', 'Northern Vietnam highlands on the Yunnan border'],
    ['Tea Hill, near the river, China', 'Tea Hill near the river'],
    ['Tea Hill, in the valley', 'Tea Hill in the valley'],
  ])('keeps the recorded preposition in %s', (origin, place) => {
    expect(teaIntroduction({ ...item, type: 'Shou Puer', origin })).toBe(`Shou Puer from ${place}.`);
  });

  it('never says "tea tea" when the family is itself named a tea', () => {
    const line = teaIntroduction({ ...item, type: 'Dark', name: 'Inward', variant: 'Liu Bao', origin: 'Cangwu, Guangxi', origin_region: 'Cangwu, Guangxi', origin_country: 'China' } as InventoryItem);
    expect(line).not.toMatch(/\btea tea\b/);
  });
});
