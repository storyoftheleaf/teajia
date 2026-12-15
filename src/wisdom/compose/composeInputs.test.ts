import { describe, expect, it } from 'vitest';
import { GENERATED_DRAFT_CLAIMS, GENERATED_DRAFT_PAGES } from '../reference/generatedDraftClaims';
import type { PublicClaim } from '../reference/claims';
import { ageBand, composeInputs, entryProblems, styleName, valuableFacts, yearOf } from './composeInputs';

const pages = GENERATED_DRAFT_PAGES;

const claims = GENERATED_DRAFT_CLAIMS.map(claim => ({ ...claim, text: claim.pendingText ?? claim.text })) as unknown as PublicClaim[];
const naka = { id: 'dddd11d2-7357-4d91-86e8-52a99bb47c51', product_name: 'Naka Gushu', type: 'Shou Puer', form: 'Cake', year: null, origin_region: 'Mengsong, Menghai, Yunnan', origin_country: 'China' };
const brick = { id: 'brick', product_name: 'Ripe Puerh Brick', type: 'Shou Puer', form: 'Brick', year: 1990, origin_region: 'Yunnan', origin_country: 'China', terroir: 'This brick rested in Guangzhou’s tea trade.' };
const ids = (list?: PublicClaim[]) => (list ?? []).map(claim => claim.claimId);

const liuBao = { id: 'liu', product_name: 'Aged Liu Bao Tea', type: 'Dark', form: 'Loose Leaf', year: 1990, origin_region: 'Guangxi, southern China', origin_country: 'China' };

describe('composeInputs for any kit', () => {
  it('names a style the way a sentence needs it', () => {
    expect(styleName('Shou (ripe pu’er)')).toBe('ripe pu’er');
    expect(styleName('Dark tea (hei cha)')).toBe('dark tea');
    expect(styleName('Liu Bao')).toBe('Liu Bao');
    expect(styleName('Taiwan oolong')).toBe('Taiwan oolong');
    expect(styleName('Oolong (wulong)')).toBe('oolong');
  });

  it('hands the writer the lot’s own description as a fact about this lot', () => {
    const shuixian = { id: 'sx', product_name: 'Shuixian Dancong', type: 'Oolong', origin_region: 'Phoenix Mountain, Chaozhou', description: 'Stored about 9 years, roasted three times.' };
    const inputs = composeInputs(shuixian, claims, { thisYear: 2026, pages });
    expect(inputs.record.notes[0]).toBe('Stored about 9 years, roasted three times.');
  });

  it('gives An Cha from Qimen the Liu An basket tea kit', () => {
    const anCha = { id: 'an', product_name: '2020 An Cha', type: 'Dark', form: 'Bamboo basket', year: 2020, origin_region: 'Qimen County, Anhui', origin_country: 'China' };
    const inputs = composeInputs(anCha, claims, { thisYear: 2026, pages });
    expect(ids(inputs.layers.type)[0]).toBe('liu-an:definition');
  });

  it('gives a 1990 Liu Bao its own kit first and the dark tea family behind it', () => {
    const inputs = composeInputs(liuBao, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('liu-bao:definition');
    expect(type).toContain('liu-bao:nanyang-trade');
    expect(type).toContain('dark:definition');
    expect(type).not.toContain('dark:making');
    expect(ids(inputs.layers.age)).toEqual(['liu-bao:age-aged']);
    expect(inputs.fixed).not.toHaveProperty('brewing');
    expect(inputs.fixed.notice?.styleName).toBe('aged Liu Bao');
    expect(inputs.fixed.claimIds).toEqual(['liu-bao:notice-aged']);
  });

  it('explains Wild in the name from its own page, on any kind of tea, and leaves it off teas without the word', () => {
    const shai = { id: 'shai', product_name: 'Ancient Wild Shai Hong', type: 'Red', form: 'Loose', year: null, origin_region: 'Yunnan', origin_country: 'China' };
    const inputs = composeInputs(shai, claims, { thisYear: 2026, pages });
    expect(ids(inputs.layers.type)[0]).toBe('shai-hong:definition');
    expect(ids(inputs.layers.type)).not.toContain('red:making');
    expect(ids(inputs.layers.grade)).toContain('wild:definition');
    const anCha = { id: 'an', product_name: '2024 Wild An Cha (Huangye)', type: 'Dark', form: 'Bamboo basket', year: 2024, origin_region: 'Qimen County, Anhui', origin_country: 'China' };
    expect(ids(composeInputs(anCha, claims, { thisYear: 2026, pages }).layers.grade)).toContain('wild:definition');
    const plain = { ...shai, id: 'plain', product_name: 'Shai Hong' };
    expect(ids(composeInputs(plain, claims, { thisYear: 2026, pages }).layers.grade)).not.toContain('wild:definition');
  });

  it('gives an aged raw pu’er the general ageing section and the aged style line', () => {
    const raw = { id: 'raw', product_name: 'Yiwu Raw Puerh', type: 'Sheng Puer', form: 'Cake', year: 2004, origin_region: 'Yiwu, Yunnan', origin_country: 'China' };
    const inputs = composeInputs(raw, claims, { thisYear: 2026, pages });
    expect(ids(inputs.layers.age)).toEqual(['sheng:ageing']);
    expect(inputs.fixed.notice?.styleName).toBe('aged Sheng Pu’er');
    expect(inputs.fixed.claimIds).toContain('sheng:notice-aged');
    const young = composeInputs({ ...raw, year: 2023 }, claims, { thisYear: 2026, pages });
    expect(ids(young.layers.age)).toEqual(['sheng:age-young']);
    expect(young.fixed.claimIds).toContain('sheng:common-impressions');
  });

  it('gives an aged Taiwan oolong its style kit first, the oolong family behind it, and the aged style line', () => {
    const dongDing = { id: 'dd', product_name: 'Dong Ding Aged', type: 'Oolong', form: 'Rolled', year: 1996, origin_region: 'Lugu, Nantou', origin_country: 'Taiwan' };
    const inputs = composeInputs(dongDing, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('taiwan-oolong:definition');
    expect(type).toContain('oolong:definition');
    expect(ids(inputs.layers.age)).toEqual(['taiwan-oolong:ageing']);
    expect(inputs.fixed.notice?.styleName).toBe('aged Taiwan oolong');
    const anxi = composeInputs({ ...dongDing, id: 'dc', product_name: 'Mi Lan Xiang', origin_region: 'Phoenix, Guangdong', origin_country: 'China' }, claims, { thisYear: 2026, pages });
    expect(ids(anxi.layers.type)[0]).toBe('oolong:definition');
    expect(ids(anxi.layers.age)).toEqual(['oolong:ageing']);
    expect(anxi.fixed.notice?.styleName).toBe('aged oolong');
  });

  it('gives a Yunnan white its style kit and a white from outside Yunnan and Fujian only the white family', () => {
    const yecong = { id: 'yc', product_name: 'Yecong Ancient Forest', type: 'White', form: 'Loose Leaf', year: 2018, origin_region: 'Yunnan', origin_country: 'China' };
    const inputs = composeInputs(yecong, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('yunnan-white:definition');
    expect(type).toContain('white:definition');
    expect(type).not.toContain('yunnan-white:yabao');
    expect(ids(inputs.layers.age)).toEqual(['yunnan-white:ageing']);
    const other = composeInputs({ ...yecong, id: 'zj', product_name: 'Anji Bai Cha', form: 'Cake', year: 2009, origin_region: 'Anji, Zhejiang' }, claims, { thisYear: 2026, pages });
    expect(ids(other.layers.type)[0]).toBe('white:definition');
    expect(ids(other.layers.age)).toEqual(['white:ageing']);
    expect(other.fixed.notice?.styleName).toBe('aged white tea');
  });

  it('gives a Wuyi Rougui the rock tea kit with its own named section only', () => {
    const rougui = { id: 'rg', product_name: 'Lotus Rougui', type: 'Oolong', form: 'Loose Leaf', year: null, origin_region: 'Wuyi Mountains, Fujian', origin_country: 'China' };
    const type = ids(composeInputs(rougui, claims, { thisYear: 2026, pages }).layers.type);
    expect(type[0]).toBe('yancha:definition');
    expect(type).toContain('yancha:rougui');
    expect(type).not.toContain('yancha:da-hong-pao');
    expect(type).toContain('oolong:definition');
    const meizhan = composeInputs({ ...rougui, id: 'mz', product_name: 'Meizhan Yancha', year: 1990 }, claims, { thisYear: 2026, pages });
    expect(ids(meizhan.layers.age)).toEqual(['yancha:ageing']);
    expect(meizhan.fixed.notice?.styleName).toBe('aged Wuyi rock tea');
  });

  it('gives an Anxi Tieguanyin its kit, osmanthus only when scented, and Muzha only the Muzha section', () => {
    const anxi = { id: 'tgy', product_name: 'Tie Guan Yin', type: 'Oolong', form: 'Rolled', year: 1988, origin_region: 'Anxi, Fujian', origin_country: 'China' };
    const inputs = composeInputs(anxi, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('tieguanyin:definition');
    expect(type).toContain('oolong:definition');
    expect(type).not.toContain('tieguanyin:osmanthus');
    expect(type).not.toContain('taiwan-oolong:muzha');
    expect(ids(inputs.layers.age)).toEqual(['tieguanyin:ageing']);
    expect(inputs.fixed.notice?.styleName).toBe('aged Tieguanyin');
    const scented = ids(composeInputs({ ...anxi, id: 'os', product_name: 'Osmanthus Tieguanyin', year: null }, claims, { thisYear: 2026, pages }).layers.type);
    expect(scented).toContain('tieguanyin:osmanthus');
    const muzha = ids(composeInputs({ ...anxi, id: 'mz', product_name: 'Taiwan Tie Guan Yin', year: 1972, origin_region: 'Muzha, Taipei', origin_country: 'Taiwan' }, claims, { thisYear: 2026, pages }).layers.type);
    expect(muzha).toContain('taiwan-oolong:definition');
    expect(muzha).toContain('taiwan-oolong:muzha');
    expect(muzha).not.toContain('tieguanyin:definition');
  });

  it('gives a 1920 Wuyi Lapsang the Lapsang kit, whose ageing replaces the red family line', () => {
    const lapsang = { id: 'ls', product_name: 'Lapsang Souchong', type: 'Red', form: 'Loose', year: 1920, origin_region: 'Wuyi Mountains, Fujian', origin_country: 'China' };
    const inputs = composeInputs(lapsang, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('lapsang:definition');
    expect(type).toContain('lapsang:smoke');
    expect(type).toContain('red:definition');
    expect(ids(inputs.layers.age)).toEqual(['lapsang:ageing']);
    expect(inputs.fixed.notice?.styleName).toBe('aged Lapsang Souchong');
    const zhengshan = composeInputs({ ...lapsang, id: 'zs', product_name: 'Zhengshan Xiaozhong', year: null }, claims, { thisYear: 2026, pages });
    expect(zhengshan.fixed.claimIds).toContain('lapsang:common-impressions');
  });

  it('gives a Wuyi red tea that is not named Lapsang no Lapsang at all: a place never names a style', () => {
    const zhuangyuan = { id: 'zy', product_name: 'Zhuangyuan Hong', type: 'Red', form: 'Loose', year: null, origin_region: 'Wuyi Mountains, Fujian', origin_country: 'China' };
    const inputs = composeInputs(zhuangyuan, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type.filter(id => id.startsWith('lapsang:'))).toEqual([]);
    expect(inputs.fixed.claimIds).toEqual(['red:common-impressions']);
    expect(inputs.fixed.notice?.text).not.toMatch(/smoke/i);
  });

  it('finds the line and aroma type from the recorded cultivar when the name leaves them out', () => {
    const jlk = { id: 'jlk', product_name: 'Chen Nian Mu Shu Dancong', type: 'Oolong', form: 'Loose', year: 2006, origin_region: 'Phoenix Mountain, Chaozhou', origin_country: 'China' };
    const cultivar = 'Jilong Kan (鸡笼刊), Zhi Lan Xiang aroma type';
    const told = composeInputs({ ...jlk, cultivar }, claims, { thisYear: 2026, pages });
    expect(ids(told.layers.type)).toEqual(expect.arrayContaining(['dancong:jilong-kan', 'dancong:zhi-lan-xiang', 'dancong:mother-tree']));
    expect(ids(told.layers.type)).not.toContain('dancong:mi-lan-xiang');
    expect(told.fixed.claimIds).toEqual(['dancong:notice-zhi-lan-xiang']);
    const untold = composeInputs(jlk, claims, { thisYear: 2026, pages });
    expect(ids(untold.layers.type)).not.toContain('dancong:zhi-lan-xiang');
    expect(untold.fixed.claimIds).toEqual(['dancong:notice-aged']);
  });

  it('refuses since when a tea was stored, unless the record says it', () => {
    const tea = { id: 'since', product_name: 'Mi Lan Xiang Dancong', type: 'Oolong', origin_region: 'Phoenix Mountain, Chaozhou', description: 'Stored dry in Guangzhou.' };
    const inputs = composeInputs(tea, claims, { thisYear: 2026, pages });
    const flagged = (text: string) => entryProblems({ productId: 'since', paragraphs: [{ layer: 'lot', text }], missing: [] }, inputs).some(item => /since when/.test(item.problem));
    expect(flagged('It has been stored dry in Guangzhou ever since.')).toBe(true);
    expect(flagged('It is stored dry in Guangzhou.')).toBe(false);
  });

  it('gives a Phoenix Dancong the Dancong kit, and each aroma only its own section', () => {
    const ysx = { id: 'ysx', product_name: 'Ya Shi Xiang Dancong', type: 'Oolong', form: 'Loose', year: null, origin_region: 'Phoenix Mountain, Guangdong', origin_country: 'China' };
    const type = ids(composeInputs(ysx, claims, { thisYear: 2026, pages }).layers.type);
    expect(type[0]).toBe('dancong:definition');
    expect(type).toContain('dancong:ya-shi-xiang');
    expect(type).not.toContain('dancong:mi-lan-xiang');
    expect(type).toContain('oolong:definition');
    const duck = ids(composeInputs({ ...ysx, id: 'dk', product_name: 'Duck Shit Aroma', origin_region: 'Phoenix Mountain', form: 'Bag', year: 2026 }, claims, { thisYear: 2026, pages }).layers.type);
    expect(duck).toContain('dancong:ya-shi-xiang');
    const mlx = composeInputs({ ...ysx, id: 'mlx', product_name: 'Mi Lan Xiang Dancong' }, claims, { thisYear: 2026, pages });
    expect(ids(mlx.layers.type)).toContain('dancong:mi-lan-xiang');
    expect(ids(mlx.layers.type)).not.toContain('dancong:ya-shi-xiang');
    expect(mlx.fixed.claimIds).toEqual(['dancong:common-impressions']);
  });

  it('says what people notice in the variety itself when its section carries a notice, never in it alone', () => {
    const mlxSection = claims.find(claim => claim.claimId === 'dancong:mi-lan-xiang')!;
    const variety = { ...mlxSection, claimId: 'dancong:notice-mi-lan-xiang', sectionKey: 'notice-mi-lan-xiang', text: 'Honey and orchid.' } as PublicClaim;
    const withVariety = [...claims, variety];
    const mlx = { id: 'mlx', product_name: 'Mi Lan Xiang Dancong', type: 'Oolong', form: 'Loose', year: null, origin_region: 'Phoenix Mountain, Guangdong', origin_country: 'China' };
    const inputs = composeInputs(mlx, withVariety, { thisYear: 2026, pages });
    expect(inputs.fixed.claimIds).toEqual(['dancong:notice-mi-lan-xiang']);
    // Says what kind of thing the variety is, for a reader who would take it for a name.
    expect(inputs.fixed.notice?.styleName).toBe('Mi Lan Xiang Phoenix Dancong');
    const headed = [...claims, { ...variety, label: 'What people often notice in honey-orchid Dancong' } as PublicClaim];
    expect(composeInputs(mlx, headed, { thisYear: 2026, pages }).fixed.notice?.styleName).toBe('honey-orchid Dancong');
    expect(ids(inputs.layers.type)).not.toContain('dancong:notice-mi-lan-xiang');
    const ysx = composeInputs({ ...mlx, id: 'ysx', product_name: 'Ya Shi Xiang Dancong' }, withVariety, { thisYear: 2026, pages });
    expect(ysx.fixed.claimIds).toEqual(['dancong:common-impressions']);
  });

  it('gives a Fujian white cake the Fujian kit, and a Yunnan white the Yunnan one', () => {
    const fuding = { id: 'fd', product_name: 'Fuding Eco', type: 'White', form: 'Cake', year: 2009, origin_region: 'Fuding, Fujian', origin_country: 'China' };
    const inputs = composeInputs(fuding, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('fujian-white:definition');
    expect(type).toContain('fujian-white:cakes');
    expect(type).toContain('white:definition');
    expect(ids(inputs.layers.age)).toEqual(['fujian-white:ageing']);
    expect(inputs.fixed.notice?.styleName).toBe('aged Fujian white');
    const yunnan = ids(composeInputs({ ...fuding, id: 'yn', product_name: 'Yunnan Bai Cha', origin_region: 'Yunnan' }, claims, { thisYear: 2026, pages }).layers.type);
    expect(yunnan).not.toContain('fujian-white:definition');
  });

  it('gives a GABA oolong with no recorded origin the GABA kit by its name', () => {
    const gaba = { id: 'gb', product_name: 'Gaba High Mountain', type: 'Oolong', form: 'Loose', year: 2025, origin_region: '', origin_country: '' };
    const inputs = composeInputs(gaba, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('gaba:definition');
    expect(type).toContain('gaba:making');
    expect(type).toContain('oolong:definition');
    expect(inputs.fixed.notice).toBeDefined();
    const plain = ids(composeInputs({ ...gaba, id: 'hm', product_name: 'High Mountain' }, claims, { thisYear: 2026, pages }).layers.type);
    expect(plain).not.toContain('gaba:definition');
  });

  it('gives a 1990 Liu An from Anhui the Liu An kit, and an Anhua tea not', () => {
    const liuAn = { ...liuBao, id: 'la', product_name: 'Liu An', origin_region: 'Anhui', form: 'Loose', year: 1990 };
    const inputs = composeInputs(liuAn, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('liu-an:definition');
    expect(type).toContain('liu-an:basket');
    expect(type).not.toContain('anhua-dark:definition');
    expect(ids(inputs.layers.age)).toEqual(['liu-an:ageing']);
    expect(inputs.fixed.notice?.styleName).toBe('aged Liu An');
    const anhua = ids(composeInputs({ ...liuAn, id: 'ah', product_name: 'Bai Liang', origin_region: 'Anhua, Hunan' }, claims, { thisYear: 2026, pages }).layers.type);
    expect(anhua).not.toContain('liu-an:definition');
  });

  it('gives a 1980 Ya’an Kang brick the Sichuan border tea kit, and an Anhua or Guangxi tea not', () => {
    const kang = { ...liuBao, id: 'kz', product_name: 'Ya’an Kang Brick', origin_region: 'Ya’an, Sichuan', form: 'Brick', year: 1980 };
    const inputs = composeInputs(kang, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('sichuan-dark:definition');
    expect(type).toContain('sichuan-dark:tea-horse-road');
    expect(type).toContain('sichuan-dark:butter-tea');
    expect(type).not.toContain('anhua-dark:definition');
    expect(ids(inputs.layers.age)).toEqual(['sichuan-dark:ageing']);
    expect(inputs.fixed.notice?.styleName).toBe('aged Sichuan border tea');
    expect(inputs.fixed.claimIds).toEqual(['sichuan-dark:notice-aged']);
    const other = composeInputs({ ...kang, id: 'ah', product_name: 'Bai Liang', origin_region: 'Anhua, Hunan' }, claims, { thisYear: 2026, pages });
    expect(ids(other.layers.type)).not.toContain('sichuan-dark:definition');
    const bao = composeInputs({ ...kang, id: 'lb', product_name: 'Liu Bao', origin_region: 'Guangxi' }, claims, { thisYear: 2026, pages });
    expect(ids(bao.layers.type)).not.toContain('sichuan-dark:definition');
  });

  it('gives a green tea the green kit, and the Anhui section only to one from Anhui', () => {
    const green = { id: 'gr', product_name: 'Ruicaokui', type: 'Green', form: 'Loose', year: null, origin_region: 'Anhui', origin_country: 'China' };
    const anhui = composeInputs(green, claims, { thisYear: 2026, pages });
    expect(ids(anhui.layers.type)).toContain('green:definition');
    expect(ids(anhui.layers.type)).toContain('green:making');
    expect(ids(anhui.layers.place)).toContain('green:anhui');
    expect(anhui.fixed.claimIds).toContain('green:common-impressions');
    expect(anhui.fixed.notice?.styleName).toBe('green tea');
    const taiwan = composeInputs({ ...green, id: 'tg', product_name: 'Taiwan Aged Green', year: 1950, origin_region: null, origin_country: 'Taiwan' }, claims, { thisYear: 2026, pages });
    expect(ids(taiwan.layers.place ?? [])).not.toContain('green:anhui');
    expect(ids(taiwan.layers.age)).toEqual(['green:ageing']);
    const red = composeInputs({ ...green, id: 'rd', type: 'Red', product_name: 'Dian Hong' }, claims, { thisYear: 2026, pages });
    expect(ids(red.layers.type)).not.toContain('green:definition');
  });

  it('gives an Anhua dark tea the Anhua kit, ahead of the dark family', () => {
    const bailiang = { ...liuBao, id: 'bl', product_name: 'Bai Liang', origin_region: 'Anhua, Hunan', form: 'Brick', year: 2006 };
    const inputs = composeInputs(bailiang, claims, { thisYear: 2026, pages });
    const type = ids(inputs.layers.type);
    expect(type[0]).toBe('anhua-dark:definition');
    expect(type).toContain('anhua-dark:rolls');
    expect(type).toContain('dark:definition');
    expect(type).not.toContain('liu-bao:definition');
    expect(ids(inputs.layers.age)).toEqual(['anhua-dark:ageing']);
    expect(inputs.fixed.notice?.styleName).toBe('aged Anhua dark tea');
  });

  it('gives a dark tea from none of Guangxi, Anhua, Anhui or Sichuan only the family kit', () => {
    const inputs = composeInputs({ ...liuBao, id: 'ya', product_name: 'Qing Zhuan', origin_region: 'Zhaoliqiao, Hubei', form: 'Brick' }, claims, { thisYear: 2026, pages });
    expect(ids(inputs.layers.type)).not.toContain('liu-bao:definition');
    expect(ids(inputs.layers.type)).not.toContain('anhua-dark:definition');
    expect(ids(inputs.layers.type)[0]).toBe('dark:definition');
  });
});

describe('composeInputs for a grade the name carries', () => {
  const palace = { id: 'palace', product_name: 'Banzhang Palace Grade Shou Cha', type: 'Shou Puer', form: 'Loose', year: null, origin_region: 'Banzhang, Yunnan', origin_country: 'China' };

  it('fills the grade layer from Palace Grade in the name, so the Gong Ting page reaches the entry', () => {
    const inputs = composeInputs(palace, claims, { thisYear: 2026, pages });
    expect(ids(inputs.layers.grade)).toEqual(expect.arrayContaining(['gong-ting:definition', 'gong-ting:appearance']));
    expect(ids(inputs.layers.grade).every(id => id.startsWith('gong-ting:'))).toBe(true);
  });

  it('fills the grade layer from every grade and picking word in the name, not only the first', () => {
    const menghai = { id: 'menghai', product_name: 'Menghai Pre-Qingming Tender-Bud Palace Tea', chinese_name: '勐海明前嫩芽宫廷', type: 'Shou Puer', form: 'Loose', year: null, origin_region: 'Menghai', origin_country: null };
    const pageIds = new Set(ids(composeInputs(menghai, claims, { thisYear: 2026, pages }).layers.grade).map(id => id.split(':')[0]));
    expect([...pageIds].sort()).toEqual(['gong-ting', 'pre-qingming', 'tender-bud']);
  });

  it('leaves the grade layer out when the name carries no grade with a page', () => {
    expect(composeInputs(brick, claims, { thisYear: 2026, pages }).layers.grade).toBeUndefined();
    const bull = { ...palace, product_name: 'Golden Bull Hengfengyuan Shou Cha' };
    expect(composeInputs(bull, claims, { thisYear: 2026, pages }).layers.grade).toBeUndefined();
  });
});

describe('composeInputs for a named tea', () => {
  const superseded = "San He, meaning Three Cranes, is the house brand of the Wuzhou Tea Factory, founded in 1953. Wuzhou is where modern liu bao production was concentrated, and the factory became the best-known name in the category, its mark widely respected across southern China and Southeast Asia.";
  const sanHe = { id: 'b11a8bad-89d9-4518-9406-25145d4c6e2c', product_name: 'San He Liu Bao', type: 'Dark', form: 'Loose Leaf', year: '1990s', origin_region: 'Wuzhou, Guangxi', origin_country: 'China', lore: superseded, processing_notes: 'anything' };

  it('leads with the named history and keeps the Liu Bao kit behind it', () => {
    const inputs = composeInputs(sanHe, claims, { thisYear: 2026, pages });
    expect(ids(inputs.layers.named)).toEqual(expect.arrayContaining(['san-he-liu-bao:three-cranes']));
    expect(ids(inputs.layers.named).every(id => id.startsWith('san-he-liu-bao:'))).toBe(true);
    expect(ids(inputs.layers.type)[0]).toBe('liu-bao:definition');
  });

  it('never feeds the writer prose the review superseded', () => {
    const inputs = composeInputs(sanHe, claims, { thisYear: 2026, pages });
    expect(inputs.record.notes).not.toContain(superseded);
    // San He's review replaces nothing in its lore, so the superseded lore is simply dropped.
    expect(inputs.record.notes).toEqual(['anything']);
  });

  it('gives a tea that is not a confirmed lot no named layer, whatever its name', () => {
    const inputs = composeInputs({ ...sanHe, id: 'someone-else' }, claims, { thisYear: 2026, pages });
    expect(inputs.layers.named).toBeUndefined();
  });
});

describe('composeInputs', () => {
  it('reads years and decades', () => {
    expect(yearOf(1990)).toEqual({ label: '1990', year: 1990 });
    expect(yearOf('1980s')).toEqual({ label: 'the 1980s', year: 1985 });
    expect(yearOf('')).toBeNull();
    expect([ageBand(2), ageBand(7), ageBand(36)]).toEqual(['age-young', 'age-settling', 'age-aged']);
  });

  it('gives Naka its place and type, no age and no notice', () => {
    const inputs = composeInputs(naka, claims, { thisYear: 2026, noNotice: [naka.id], pages });
    expect(ids(inputs.layers.place)).toContain('menghai-county:mengsong-naka');
    expect(ids(inputs.layers.type)).toEqual(expect.arrayContaining(['shou:definition', 'shou:wet-piling', 'puer:definition'].filter(id => claims.some(claim => claim.claimId === id))));
    expect(ids(inputs.layers.type).every(id => !/age-|brewing|notice|common-impressions/.test(id))).toBe(true);
    expect(inputs.layers.age).toBeUndefined();
    expect(inputs.fixed.notice).toBeUndefined();
    expect(inputs.missing[0]).toMatch(/year/);
  });

  it('gives a thin 1990 brick the aged band, and reads no place from Yunnan alone', () => {
    const inputs = composeInputs(brick, claims, { thisYear: 2026, pages });
    expect(inputs.record.ageYears).toBe(36);
    expect(ids(inputs.layers.age)).toEqual(['shou:age-aged']);
    expect(inputs.fixed.claimIds).toEqual(['shou:notice-aged']);
    expect(inputs.fixed.notice?.styleName).toBe('aged ripe pu’er');
    const loose = composeInputs({ ...brick, form: 'Loose Leaf', year: 2022 }, claims, { thisYear: 2026, pages });
    expect(loose.fixed.notice?.styleName).toBe('ripe pu’er');
    expect(inputs.layers.place).toBeUndefined();
    expect(inputs.record.notes).toEqual([brick.terroir]);
  });

  it('flags dashes, foreign links, taste in the story and invented numbers', () => {
    const inputs = composeInputs(brick, claims, { thisYear: 2026, pages });
    const problems = entryProblems({
      productId: 'brick', missing: [],
      paragraphs: [{ layer: 'age', text: 'A [ripe](sheng:definition) brick — sweet and pressed in 1991.' }],
    }, inputs).map(problem => problem.problem);
    expect(problems).toEqual(expect.arrayContaining([
      'links sheng:definition, which was not supplied', 'uses a dash; the house style has none', 'taste word "sweet" belongs in the notice', 'the number 1991 is in no input',
    ]));
    expect(entryProblems({ productId: 'brick', missing: [], paragraphs: [{ layer: 'lot', text: 'A brick from 1990.' }], notice: { layer: 'notice', styleName: 'aged ripe pu’er', text: 'People often find it smooth.' } }, inputs)
      .map(problem => problem.problem)).toContain('the notice speaks of this lot ("it", "this"); describe the style instead');
    expect(entryProblems({ productId: 'brick', missing: [], paragraphs: [{ layer: 'lot', text: 'A [ripe pu’er](shou:definition) brick from 1990, kept in Guangzhou.' }] }, inputs)).toEqual([]);
  });

  it('holds the schema: plain facts, no keeping tips, within the span', () => {
    const inputs = composeInputs(brick, claims, { thisYear: 2026, pages });
    const say = (text: string) => entryProblems({ productId: 'brick', missing: [], paragraphs: [{ layer: 'lot', text }] }, inputs).map(problem => problem.problem);
    expect(say('A brick from 1990, the grower’s word.')).toContain('"the grower’s word": say it plainly, Adrian trusts the grower');
    expect(say('A brick from 1990, said to be from old trees.').some(problem => problem.includes('said to be'))).toBe(true);
    expect(say('A brick from 1990. Keep it in a sealed jar.').some(problem => problem.includes('no keeping'))).toBe(true);
    expect(say(Array.from({ length: 410 }, () => 'brick').join(' ')).some(problem => problem.includes('words; About this tea stays within 200 to 400'))).toBe(true);
  });
});

describe('valuable facts are always told', () => {
  const pages = [{ id: 'phoenix-mountain', kind: 'major_region', label: 'Phoenix Mountain' }] as const;
  it('reads plant kind, age and mountain with the source of each', () => {
    const facts = valuableFacts({ id: 'x', product_name: 'X', plant_kind: 'mother_tree', plant_age_years: 300, place_mountain: 'phoenix-mountain', place_mountain_source: 'checked' }, pages);
    expect(facts.map(fact => [fact.ladder, fact.source])).toEqual([['plant', 'seller'], ['plant', 'seller'], ['place', 'checked']]);
    expect(facts[0].mustSay.test('the mother tree on the slope')).toBe(true);
    expect(facts[1].mustSay.test('about 300 years old')).toBe(true);
    expect(facts[2].mustSay.test('grown on Phoenix Mountain')).toBe(true);
  });
  it('reads nothing when the record holds nothing', () => {
    expect(valuableFacts({ id: 'x', product_name: 'X', plant_kind: 'shrub' }, pages)).toEqual([]);
  });
});
