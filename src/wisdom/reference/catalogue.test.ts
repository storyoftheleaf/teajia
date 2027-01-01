import { describe, expect, it } from 'vitest';
import type { PublicProduct } from '../../types';
import type {
  PublicReferenceEntry,
  PublicReferencePreview,
  PublicReferenceStatement,
} from '../receiving/previewImporter';
import {
  buildGeneratedTeaReferenceFacts,
  buildGeneratedTeaReferenceCatalogue,
  buildInventoryBackedReferenceCandidates,
  buildTeaReferenceCatalogue,
  findProductOriginReference,
} from './catalogue';

const statement = (id: string): PublicReferenceStatement => ({
  id,
  label: 'Identity',
  text: `Public reference note for ${id}.`,
  excerpt: `Public excerpt for ${id}.`,
  citation: {
    sourceId: `source-${id}`,
    label: 'Tea Institute, Reference (2026)',
    url: `https://example.com/${id}`,
  },
});

const entry = (
  id: string,
  label: string,
  entityKind: string,
  statements: PublicReferenceStatement[] = [statement(`${id}-fact`)],
): PublicReferenceEntry => ({
  id,
  label,
  entityKind,
  kindLabel: entityKind.replace(/_/g, ' '),
  statements,
  reportUrl: `mailto:hello@teajia.com?subject=${id}`,
});

const referenceEntries = [
  entry('resolution-puer', 'Pu’er', 'tea_family'),
  entry('resolution-sheng', 'Sheng', 'tea_style'),
  entry('resolution-shou', 'Shou', 'tea_style'),
  entry('resolution-yunnan', 'Yunnan', 'major_region'),
  entry('resolution-yiwu', 'Yiwu', 'tea_area'),
  entry('resolution-bulang', 'Bulang Mountain', 'mountain'),
  entry('resolution-laomane', 'Lao Man’e', 'village'),
  entry('resolution-menghai', 'Menghai', 'locality'),
  entry('resolution-jingmai', 'Jingmai', 'mountain'),
  entry('resolution-vendor-valley', 'Vendor Valley', 'tea_area'),
  entry('resolution-taxonomy', 'Raw tea', 'taxonomy_term'),
  entry('resolution-glossary', 'Cake', 'glossary_term'),
] as const;

function preview(entries: readonly PublicReferenceEntry[] = referenceEntries): PublicReferencePreview {
  return {
    title: 'Tea reference',
    deck: 'Cited public tea knowledge.',
    sourceCount: 2,
    entryCount: entries.length,
    sections: [
      { id: 'reference', label: 'Reference', description: 'Public entries.', entries: [...entries] },
    ],
    geographicScale: [],
    sources: [
      {
        sourceId: 'source-z',
        publisher: 'Zed Institute',
        publisherRoleLabel: 'Institute',
        title: 'Zed source',
        author: 'Zed',
        publishedDate: '2026-01-01',
        url: 'https://example.com/z',
      },
      {
        sourceId: 'source-a',
        publisher: 'Alpha Institute',
        publisherRoleLabel: 'Institute',
        title: 'Alpha source',
        author: 'Alpha',
        publishedDate: '2025-01-01',
        url: 'https://example.com/a',
      },
    ],
    reportUrl: 'mailto:hello@teajia.com?subject=Tea%20Reference',
  };
}

function product(overrides: Partial<PublicProduct> & Pick<PublicProduct, 'id'>): PublicProduct {
  const { id, ...rest } = overrides;
  return {
    id,
    type: 'Sheng',
    givenName: 'Spring cake',
    productName: 'Old tree tea',
    originCountry: 'China',
    originRegion: 'Yiwu',
    pricePerGramUSD: 0.5,
    stockGrams: 100,
    description: '',
    tastingNotes: [],
    imageUrl: '',
    status: 'Active',
    isPersonal: false,
    canReorder: false,
    isOneOfAKind: false,
    ...rest,
  };
}

const qualifyingProducts: PublicProduct[] = [
  product({
    id: 'tea-sheng-active',
    type: 'Sheng',
    givenName: 'Lao Man’e spring cake',
    productName: 'Bulang Mountain old tree',
    originCountry: 'Yunnan, China',
    originRegion: 'Yiwu',
  }),
  product({ id: 'tea-sheng-sold-out', type: 'Sheng', status: 'Sold Out', originRegion: 'Menghai' }),
  product({ id: 'tea-shou-active', type: 'Shou', givenName: 'Ripe cake', originRegion: 'Menghai' }),
  product({ id: 'tea-oolong', type: 'Oolong', originCountry: 'Taiwan', originRegion: 'Nantou' }),
  product({
    id: 'tea-oolong-sheng-name',
    type: 'Oolong',
    givenName: 'Sheng Reserve',
    productName: 'Oolong',
    originCountry: 'Taiwan',
    originRegion: 'Nantou',
  }),
];

describe('sellable Tea Reference catalogue', () => {
  it('emits one generated fact per section with a deterministic complete citation trail', () => {
    const facts = buildGeneratedTeaReferenceFacts({
      id: 'two-source-page',
      slug: 'two-source-page',
      kind: 'major_region',
      label: 'Two-source page',
      sourceIds: ['source-a', 'source-b'],
      sections: [{
        key: 'overview',
        label: 'Overview',
        text: 'One section supported by two sources.',
        sourceIds: ['source-b', 'source-a'],
      }],
    }, [
      {
        sourceId: 'source-b',
        publisher: 'Beta Institute',
        publisherRoleLabel: 'Institute',
        title: 'Beta source',
        author: '',
        publishedDate: '2026-01-02',
        url: 'https://example.com/b',
      },
      {
        sourceId: 'source-a',
        publisher: 'Alpha Institute',
        publisherRoleLabel: 'Institute',
        title: 'Alpha source',
        author: '',
        publishedDate: '2025-01-02',
        url: 'https://example.com/a',
      },
    ]);

    expect(facts).toHaveLength(1);
    expect(facts[0].id).toBe('two-source-page:overview');
    expect(facts[0].citation.sourceId).toBe('source-a');
    expect(facts[0].citations?.map(citation => citation.sourceId)).toEqual(['source-a', 'source-b']);
  });

  it('builds a production-safe catalogue from canonical Markdown without preview transport wording', () => {
    const result = buildGeneratedTeaReferenceCatalogue(qualifyingProducts);

    expect(result.pages.map(page => page.id)).toEqual([
      '7572',
      'aged-liu-bao',
      'aged-oolong',
      'aged-tea',
      'aged-white-tea',
      'ailao-mountain',
      'alishan',
      'alishan-zhulu',
      'anhua',
      'anhua-dark',
      'anhui',
      'anji-bai-cha',
      'anji-county-zhejiang',
      'anxi',
      'asahi',
      'asatsuyu',
      'assam',
      'awa-bancha',
      'ba-xian',
      'bai-hao-yin-zhen',
      'bai-ji-guan',
      'bai-mu-dan',
      'bai-wen',
      'bai-ya-qi-lan',
      'bailin-gongfu',
      'baiying-mountain',
      'bamboo-tube',
      'ban-komaen',
      'ban-tian-yao',
      'bangwai',
      'banzhang',
      'basket-tea',
      'batabata-cha',
      'bei-dou',
      'beigang-maojian',
      'beipu',
      'ben-shan',
      'benifuki',
      'benihikari',
      'bi-luo-chun',
      'bi-luo-chun-qunti',
      'bingdao',
      'bulang-mountain',
      'bullet-tuo',
      'butter-tea',
      'camphor-aroma',
      'cangwu',
      'ceylon',
      'cha-wang-shu',
      'charcoal-roast',
      'chiang-rai-province',
      'chiayi-county',
      'chin-hsin',
      'china-national-tea-corporation',
      'chuanhong',
      'cui-yu',
      'da-hong-pao',
      'da-li-cha',
      'da-wu-ye',
      'da-xue-shan',
      'da-ye-qing',
      'da-ye-zhong',
      'da-yeh-oolong',
      'da-yu-ling',
      'dali',
      'dancong',
      'daping-anxi',
      'darjeeling',
      'dark',
      'dayao-mountain',
      'dehong',
      'dian-hong',
      'dong-ding',
      'dong-fang-hong',
      'dongguo',
      'dongting-mountains-suzhou',
      'dry-stored',
      'duyun-maojian',
      'enshi-yulu',
      'farmhouse-liu-bao',
      'fengqing',
      'fo-shou',
      'fu-an-city-fujian',
      'fu-an-da-bai',
      'fu-brick',
      'fuding',
      'fuding-da-bai',
      'fuding-da-hao',
      'fujian',
      'fujian-white',
      'fukuoka-prefecture',
      'gaba',
      'gedeng-and-mangzhi',
      'genmaicha',
      'georgian-tea',
      'ginseng-oolong',
      'goishi-cha',
      'goko',
      'golden-flower',
      'gong-mei',
      'gong-ting',
      'gongjian',
      'greater-yiwu',
      'green',
      'gu-hua-cha',
      'guafengzhai',
      'guangdong',
      'guangxi',
      'gui-fei',
      'gui-hua-xiang',
      'guiping-xishan',
      'gunpowder',
      'gushu',
      'guzhu-zisun',
      'gyokuro',
      'ha-gu-lao',
      'hadong-tea',
      'hai-di-lao-zhen',
      'haiwan-tea',
      'hanoi-lotus-tea',
      'hei-brick',
      'hekai',
      'high-mountain',
      'hojicha',
      'honey-fragrance',
      'hong-shui',
      'hong-yu',
      'hong-yun',
      'hsinchu',
      'hua-juan',
      'hualien-county',
      'huang-guan-yin',
      'huang-jin-gui',
      'huang-pian',
      'huang-zhi-xiang',
      'huangshan',
      'huangshan-maofeng',
      'huangshan-qunti-zhong',
      'huoshan-huangdacha',
      'huoshan-huangya',
      'huqiu-township-anxi',
      'ilam-tea',
      'india',
      'insect-tea',
      'inzatsu-131',
      'ishizuchi-kurocha',
      'japan',
      'jasmine-tea',
      'jia-ji',
      'jian-ou-city-fujian',
      'jiang-hua-xiang',
      'jiangcheng',
      'jianyang',
      'jilong-kan',
      'jin-jun-mei',
      'jin-mu-dan',
      'jin-xuan',
      'jinggu',
      'jinggu-da-bai',
      'jingmai',
      'jingshan-tea',
      'jingyang-fu',
      'jinuo-mountain',
      'jinzhai-county-lu-an',
      'jiu-qu-hong-mei',
      'ju-duo-zai',
      'junshan-island-hunan',
      'junshan-yinzhen',
      'kagoshima-prefecture',
      'kaihua-longding',
      'kamairicha',
      'kanayamidori',
      'kang-brick',
      'keemun',
      'kirari-31',
      'komakage',
      'korean-coin-tea',
      'korean-green-tea',
      'koshun',
      'kukicha',
      'kunlu-mountain',
      'kunming-tea-factory',
      'kyobancha',
      'lahijan-tea',
      'lahpet',
      'lam-dong-province',
      'lao-man-e',
      'lao-tong-zhi',
      'lao-xian-weng',
      'laoshan-green',
      'lapsang',
      'lei-kou-chai',
      'li-shan',
      'lianghe',
      'lincang',
      'ling-tou-dancong',
      'lingyun-bai-hao',
      'liu-an',
      'liu-bao',
      'liubao-town',
      'long-jing-43',
      'long-jing-qunti-zhong',
      'long-yuan-hao',
      'longji-tea',
      'longjing',
      'luan-guapian',
      'lugu',
      'lushan-yunwu',
      'luxi',
      'lychee-red',
      'mae-salong-chiang-rai',
      'magnolia-scented',
      'mahei',
      'mahei-gushu-red',
      'malaysian-returned-liu-bao',
      'mansong',
      'manzhuan',
      'mao-jian',
      'mao-xie',
      'matcha',
      'mei-zhan',
      'meiryoku',
      'meitan-cuiya',
      'mengding-ganlu-green',
      'mengding-huangya',
      'mengding-mountain-ya-an',
      'menghai-county',
      'menghai-tea-factory',
      'mengku-da-ye-zhong',
      'mengku-township-lincang',
      'mengsong',
      'mi-brick',
      'mi-lan-xiang',
      'miang',
      'miaoli-county',
      'mie-prefecture',
      'mingjian-township-nantou',
      'miyazaki-prefecture',
      'mo-li-xiang-dancong',
      'moc-chau-son-la',
      'mogan-huangya',
      'moonlight-white',
      'mother-tree',
      'mushroom-tuo',
      'muzha',
      'muzha-tie-guan-yin',
      'myanmar',
      'naka',
      'nangang-district-taipei',
      'nannuo-mountain',
      'nanqiao-ruigong-brick',
      'nanshan-bai-mao',
      'nantou',
      'nara-prefecture',
      'nilgiri-tea',
      'ninghong',
      'nishio-city-aichi',
      'northern-vietnam-highlands',
      'oil-tea',
      'oku-yutaka',
      'okuhikari',
      'okumidori',
      'old-tea-stems',
      'oolong',
      'organic',
      'oriental-beauty',
      'osmanthus-scented',
      'pasha',
      'phalap',
      'phoenix-mountain',
      'phoenix-shui-xian',
      'phongsali',
      'phou-san',
      'pinghe-county-fujian',
      'pinglin-district-new-taipei',
      'pingyang-huang-tang',
      'po-tou',
      'pre-qingming',
      'pu-er-city-yunnan',
      'puer',
      'purple-bud',
      'qi-dan',
      'qi-lan',
      'qi-men-zhong',
      'qi-zi-bing',
      'qimen',
      'qing-xin',
      'qing-xin-da-mao',
      'qing-xin-gan-zhi',
      'qing-zhuan',
      'que-she',
      'red',
      'red-oolong',
      'red-seal',
      'rize-tea',
      'rose-red',
      'rou-gui',
      'rou-gui-xiang',
      'rui-xiang',
      'ruicaokui',
      'saemidori',
      'saitama-prefecture',
      'samidori',
      'san-he-liu-bao',
      'sanjiang',
      'se-zhong',
      'sencha',
      'shai-hong',
      'shan-lin-xi-nantou',
      'shan-qie-ye',
      'shen-xiang',
      'sheng',
      'shi-da-cha',
      'shifeng-mountain-hangzhou',
      'shincha',
      'shizu-7132',
      'shizuoka',
      'shou',
      'shou-mei',
      'shui-jin-gui',
      'shui-xian',
      'si-ji-chun',
      'sichuan-dark',
      'single-bush',
      'small-yellow-mark',
      'sofu',
      'song-zhong',
      'songluo',
      'sticky-rice',
      'suan-gan-cha',
      'sun-moon-lake-red',
      'tai-di-cha',
      'taiping-county-anhui',
      'taiping-houkui',
      'taiwan',
      'taiwan-oolong',
      'taiwanese-wild-tea',
      'takachiho',
      'tangerine-peel',
      'tanyang-gongfu',
      'tay-con-linh',
      'tea-heads',
      'tender-bud',
      'thai-nguyen-tea',
      'three-cranes',
      'tian-jian',
      'tie-bing',
      'tie-guan-yin',
      'tie-luo-han',
      'tieguanyin',
      'tong-tian-xiang',
      'tongmu-village-wuyi',
      'tongqinghao',
      'tribute-tea',
      'tuo-cha',
      'tuo-fu-hou',
      'uji',
      'ujihikari',
      'valle-del-cauca',
      'wakocha',
      'wangong-and-bohetang',
      'wazuka-town-kyoto',
      'weishan-maojian',
      'wenshan-baozhong',
      'west-lake-hangzhou',
      'wet-stored',
      'white',
      'white-needle-golden-lotus',
      'wild',
      'wu-yi',
      'wudong-mountain-chaozhou',
      'wuliang-mountain',
      'wuyi-cai-cha',
      'wuyi-mountains',
      'wuzhou',
      'wuzhou-tea-factory',
      'xiaguan-tea-factory',
      'xiao-qing-gan',
      'xiao-ye-zhong',
      'xiaohusai',
      'xigui',
      'xing-ren-xiang',
      'xinyang-maojian',
      'xiong-di-zai',
      'xishuangbanna-prefecture',
      'y562',
      'ya-an',
      'ya-bao',
      'ya-shi-xiang',
      'yabukita',
      'yancha',
      'ye-lai-xiang',
      'yellow',
      'yellow-label',
      'yi-bang-village-yunnan',
      'yi-ji',
      'yihong',
      'yilan-county',
      'ying-xiang',
      'yingde-red',
      'yiwu-da-ye-zhong',
      'yixing-red',
      'yongchun-fo-shou',
      'yongde',
      'yongxi-huoqing',
      'yu-lan-xiang',
      'yuan-an-luyuan',
      'yuchi',
      'yuhua',
      'yunnan',
      'yunnan-green',
      'yunnan-white',
      'yutakamidori',
      'zairai',
      'zhangping-shui-xian',
      'zhao-an-county-fujian',
      'zhejiang',
      'zhenghe',
      'zhenghe-da-bai',
      'zhenghe-gongfu',
      'zhengyan-area-wuyi',
      'zhi-lan-xiang',
      'zhong-cha-pai',
      'zhu-ye-dancong',
      'zhu-ye-qing',
      'zhuangyuan-hong',
      'zhudong',
      'zhulan-scented',
      'zi-juan',
      'zong-suo-xie',
    ]);
    // A written family or type is listed without a tea too; the ones with teas are checked here.
    expect(result.families.map(family => family.id)).toContain('yellow');
    expect(result.types.map(type => type.id)).toContain('longjing');
    expect(result.families.filter(family => family.productIds.length)).toEqual([
      // Oolong's kit is approved, so the Taiwan oolongs reach its family; a Sheng-sounding name changes nothing.
      expect.objectContaining({ id: 'oolong', productIds: ['tea-oolong', 'tea-oolong-sheng-name'] }),
      expect.objectContaining({
        id: 'puer',
        name: 'Pu’er',
        productIds: ['tea-sheng-active', 'tea-sheng-sold-out', 'tea-shou-active'],
      }),
    ]);
    expect(result.families.find(family => family.id === 'puer')!.facts.map(fact => fact.text)).toContain(
      'Pu’er belongs to Yunnan’s long tea history. The name now gathers a family of teas whose identity is tied not only to manufacture, but also to material, place, and the traditions that developed around them.',
    );
    expect(result.types.filter(type => type.productIds.length)).toEqual([
      expect.objectContaining({
        id: 'sheng',
        name: 'Sheng Pu’er',
        familyId: 'puer',
        productIds: ['tea-sheng-active', 'tea-sheng-sold-out'],
      }),
      expect.objectContaining({
        id: 'shou',
        familyId: 'puer',
        productIds: ['tea-shou-active'],
      }),
      expect.objectContaining({ id: 'taiwan-oolong', familyId: 'oolong', productIds: ['tea-oolong', 'tea-oolong-sheng-name'] }),
    ]);
    expect(result.origins).toEqual([
      // The sample cake is named "Bulang Mountain old tree", so the Bulang Mountain page reaches it.
      expect.objectContaining({ id: 'bulang-mountain', parentId: 'menghai-county', productIds: ['tea-sheng-active'] }),
      expect.objectContaining({ id: 'greater-yiwu', parentId: 'yunnan', productIds: ['tea-sheng-active'] }),
      // It is also named "Lao Man’e spring cake", so that village's page reaches it.
      expect.objectContaining({ id: 'lao-man-e', parentId: 'bulang-mountain', productIds: ['tea-sheng-active'] }),
      // Bulang Mountain sits inside Menghai County, so its tea is counted there too.
      expect.objectContaining({ id: 'menghai-county', parentId: 'yunnan', productIds: ['tea-sheng-active', 'tea-sheng-sold-out', 'tea-shou-active'] }),
      // The two Nantou oolongs reach the Nantou page, and through it Taiwan.
      expect.objectContaining({ id: 'nantou', parentId: 'taiwan', productIds: ['tea-oolong', 'tea-oolong-sheng-name'] }),
      expect.objectContaining({ id: 'taiwan', productIds: ['tea-oolong', 'tea-oolong-sheng-name'] }),
      expect.objectContaining({ id: 'yunnan', productIds: ['tea-sheng-active', 'tea-sheng-sold-out', 'tea-shou-active'] }),
    ]);
    expect(result.sources.find(source => source.sourceId === 'ctma-puer-history-2021')?.title).toBe(
      "A millennium in one leaf: a history of Yunnan Pu'er tea",
    );
    expect(JSON.stringify(result)).not.toMatch(/evidenceId|excerptSha256|translation|holdReason|candidateValue/i);
  });

  it('links a public Shou Puer lot to its most specific recorded origin and back', () => {
    const naka = product({
      id: 'naka-gushu',
      productName: 'Naka Gushu',
      type: 'Shou Puer' as PublicProduct['type'],
      originRegion: 'Mengsong, Menghai, Yunnan',
    });
    const soldOut: PublicProduct = { ...naka, id: 'sold-out', status: 'Sold Out' };
    const personal = { ...naka, id: 'personal', isPersonal: true };
    const result = buildGeneratedTeaReferenceCatalogue([naka, soldOut, personal]);

    expect(result.origins.find(origin => origin.id === 'mengsong')?.productIds)
      .toEqual(['naka-gushu', 'sold-out']);
    expect(findProductOriginReference(result, naka.id, naka.originRegion)?.id).toBe('mengsong');
    expect(findProductOriginReference(result, personal.id, personal.originRegion)).toBeUndefined();
    expect(findProductOriginReference(result, naka.id, 'Unknown')).toBeUndefined();
    expect(buildGeneratedTeaReferenceCatalogue([soldOut, personal]).origins).toEqual([]);
  });

  it('derives sellable Sheng and Shou types and keeps their Pu’er family through its children', () => {
    const result = buildTeaReferenceCatalogue(preview(), qualifyingProducts);

    expect(result.types).toEqual([
      {
        id: 'sheng',
        name: 'Sheng',
        familyId: 'puer',
        facts: [statement('resolution-sheng-fact')],
        productIds: ['tea-sheng-active', 'tea-sheng-sold-out'],
      },
      {
        id: 'shou',
        name: 'Shou',
        familyId: 'puer',
        facts: [statement('resolution-shou-fact')],
        productIds: ['tea-shou-active'],
      },
    ]);
    expect(result.families).toEqual([
      {
        id: 'puer',
        name: 'Pu’er',
        facts: [statement('resolution-puer-fact')],
        productIds: ['tea-sheng-active', 'tea-sheng-sold-out', 'tea-shou-active'],
      },
    ]);
  });

  it('derives a controlled type without a handoff entity and omits Shou when no product matches it', () => {
    const entriesWithoutStyles = referenceEntries.filter(item => item.entityKind !== 'tea_style');
    const result = buildTeaReferenceCatalogue(preview(entriesWithoutStyles), [qualifyingProducts[0]]);

    expect(result.types).toEqual([
      { id: 'sheng', name: 'Sheng', familyId: 'puer', facts: [], productIds: ['tea-sheng-active'] },
    ]);
    expect(result.types.some(type => type.id === 'shou')).toBe(false);
    expect(result.families[0]?.id).toBe('puer');
  });

  it('qualifies the Pu’er family directly through an active family-matched tea and then includes its history', () => {
    const result = buildTeaReferenceCatalogue(preview(), [
      product({
        id: 'active-family-match',
        type: 'Dark',
        givenName: 'Pu’er family cake',
        productName: 'Unclassified dark tea',
      }),
      product({
        id: 'sold-out-family-history',
        type: 'Dark',
        status: 'Sold Out',
        givenName: 'Pu’er reserve cake',
        productName: 'Unclassified dark tea',
      }),
    ]);

    expect(result.types).toEqual([]);
    expect(result.families).toEqual([{
      id: 'puer',
      name: 'Pu’er',
      facts: [statement('resolution-puer-fact')],
      productIds: ['active-family-match', 'sold-out-family-history'],
    }]);
  });

  it('does not let a sold-out family match qualify the Pu’er family by itself', () => {
    const result = buildTeaReferenceCatalogue(preview(), [
      product({
        id: 'sold-out-family-only',
        type: 'Dark',
        status: 'Sold Out',
        givenName: 'Pu’er family cake',
        productName: 'Unclassified dark tea',
      }),
    ]);

    expect(result.types).toEqual([]);
    expect(result.families).toEqual([]);
  });

  it('ignores personal, non-tea, and non-sellable records', () => {
    const excluded = [
      product({ id: 'personal-sheng', isPersonal: true, type: 'Sheng' }),
      product({ id: 'non-tea', type: 'Teaware', productName: 'Sheng Yiwu tea tray' }),
      product({ id: 'archived-sheng', type: 'Sheng', status: 'Archived' as PublicProduct['status'] }),
    ];

    const result = buildTeaReferenceCatalogue(preview(), [...qualifyingProducts, ...excluded]);
    const surfacedIds = result.families.flatMap(family => family.productIds)
      .concat(result.types.flatMap(type => type.productIds), result.origins.flatMap(origin => origin.productIds));

    expect(surfacedIds).not.toContain('personal-sheng');
    expect(surfacedIds).not.toContain('non-tea');
    expect(surfacedIds).not.toContain('archived-sheng');
    expect(result.types.flatMap(type => type.productIds)).not.toContain('tea-oolong');
    expect(result.types.flatMap(type => type.productIds)).not.toContain('tea-oolong-sheng-name');
  });

  it('excludes active products with zero stock or zero effective retail while retaining a sellable active tea', () => {
    const result = buildTeaReferenceCatalogue(preview(), [
      product({ id: 'cvb', stockGrams: 0, pricePerGramUSD: 0 }),
      product({ id: 'zero-stock', stockGrams: 0 }),
      product({ id: 'zero-price', pricePerGramUSD: 0, fixedRetailPriceUSD: null }),
      product({ id: 'fixed-retail', pricePerGramUSD: 0, fixedRetailPriceUSD: 0.75 }),
      product({ id: 'per-gram-retail', pricePerGramUSD: 0.5, fixedRetailPriceUSD: 0 }),
    ]);
    const surfacedIds = result.families.flatMap(family => family.productIds)
      .concat(result.types.flatMap(type => type.productIds), result.origins.flatMap(origin => origin.productIds));

    expect(surfacedIds).not.toContain('cvb');
    expect(surfacedIds).not.toContain('zero-stock');
    expect(surfacedIds).not.toContain('zero-price');
    expect(surfacedIds).toContain('fixed-retail');
    expect(surfacedIds).toContain('per-gram-retail');
  });

  it('exposes controlled inventory types as review candidates without inventing families or cited facts', () => {
    const candidates = buildInventoryBackedReferenceCandidates([
      product({ id: 'oolong-2023', type: 'Oolong', givenName: 'House Oolong', year: 2023 }),
      product({ id: 'oolong-2024', type: 'Oolong', givenName: 'House Oolong', year: 2024 }),
      product({ id: 'oolong-2024', type: 'Oolong', givenName: 'Zed duplicate', year: 2025 }),
      product({ id: 'dark-2020', type: 'Dark', year: 2020 }),
      product({ id: 'white-2022', type: 'White', year: 2022 }),
      product({ id: 'red-2021', type: 'Red', year: 2021 }),
      product({ id: 'personal-red', type: 'Red', isPersonal: true }),
      product({ id: 'empty-white', type: 'White', stockGrams: 0 }),
    ]);

    expect(candidates.map(candidate => candidate.canonicalType)).toEqual(['Dark', 'Oolong', 'Red', 'White']);
    expect(candidates.find(candidate => candidate.canonicalType === 'Oolong')).toMatchObject({
      matchMethod: 'controlled_type',
      familyId: null,
      facts: [],
      lots: [
        { productId: 'oolong-2023', displayName: 'House Oolong', year: 2023 },
        { productId: 'oolong-2024', displayName: 'House Oolong', year: 2024 },
      ],
    });
    expect(candidates.every(candidate => candidate.modelGap.includes('reviewed reference family'))).toBe(true);
    expect(JSON.stringify(candidates)).not.toMatch(/publisher|producer|vendor/i);
  });

  it('deduplicates inventory review lots deterministically', () => {
    const products = [
      product({ id: 'same-lot', type: 'Oolong', givenName: 'Zed duplicate', year: 2025 }),
      product({ id: 'same-lot', type: 'Oolong', givenName: 'House Oolong', year: 2024 }),
    ];

    const forward = buildInventoryBackedReferenceCandidates(products);
    const reversed = buildInventoryBackedReferenceCandidates([...products].reverse());

    expect(reversed).toEqual(forward);
    expect(forward[0].lots).toEqual([{ productId: 'same-lot', displayName: 'House Oolong', year: 2024 }]);
  });

  it('does not let sold-out history qualify a controlled type by itself', () => {
    const result = buildTeaReferenceCatalogue(preview(), [
      product({ id: 'sold-out-sheng', type: 'Sheng', status: 'Sold Out' }),
    ]);

    expect(result.types).toEqual([]);
    expect(result.families).toEqual([]);
  });

  it('keeps sold-out history after an active tea independently qualifies the type', () => {
    const result = buildTeaReferenceCatalogue(preview(), [
      product({ id: 'active-sheng', type: 'Sheng', status: 'Active' }),
      product({ id: 'sold-out-sheng', type: 'Sheng', status: 'Sold Out' }),
    ]);

    expect(result.types.find(type => type.id === 'sheng')?.productIds).toEqual([
      'active-sheng',
      'sold-out-sheng',
    ]);
  });

  it('does not let a sold-out origin qualify a public place by itself', () => {
    const result = buildTeaReferenceCatalogue(preview(), [
      product({ id: 'sold-out-menghai', type: 'Sheng', status: 'Sold Out', originRegion: 'Menghai' }),
    ]);

    expect(result.origins).toEqual([]);
  });

  it('keeps sold-out history after an active tea independently qualifies the origin', () => {
    const result = buildTeaReferenceCatalogue(preview(), [
      product({ id: 'active-menghai', type: 'Sheng', status: 'Active', originRegion: 'Menghai' }),
      product({ id: 'sold-out-menghai', type: 'Sheng', status: 'Sold Out', originRegion: 'Menghai' }),
    ]);

    expect(result.origins.find(origin => origin.id === 'resolution-menghai')?.productIds).toEqual([
      'active-menghai',
      'sold-out-menghai',
    ]);
  });

  it('matches public origins at token boundaries while preserving every exact place level', () => {
    const result = buildTeaReferenceCatalogue(preview(), qualifyingProducts);

    expect(result.origins).toEqual([
      expect.objectContaining({ id: 'resolution-bulang', level: 'mountain', productIds: ['tea-sheng-active'] }),
      expect.objectContaining({ id: 'resolution-laomane', level: 'village', productIds: ['tea-sheng-active'] }),
      expect.objectContaining({ id: 'resolution-menghai', level: 'locality', productIds: ['tea-sheng-sold-out', 'tea-shou-active'] }),
      expect.objectContaining({ id: 'resolution-yiwu', level: 'tea_area', productIds: ['tea-sheng-active'] }),
      expect.objectContaining({ id: 'resolution-yunnan', level: 'major_region', productIds: ['tea-sheng-active'] }),
    ]);
    expect(result.origins.every(origin => origin.parentId === undefined)).toBe(true);
    expect(result.origins.some(origin => origin.id === 'resolution-jingmai')).toBe(false);
    expect(result.origins.some(origin => origin.id === 'resolution-taxonomy')).toBe(false);
    expect(result.origins.some(origin => origin.id === 'resolution-glossary')).toBe(false);
  });

  it('connects ordinary catalogue place names to cited labels with geographic qualifiers', () => {
    const yunnan = entry('resolution-qualified-yunnan', 'Yunnan Pu’er production regions', 'major_region');
    const yiwu = entry('resolution-qualified-yiwu', 'Greater Yiwu', 'tea_area');
    const menghai = entry('resolution-qualified-menghai', 'Menghai County', 'tea_area');
    const products = [
      product({ id: 'tea-yunnan', originRegion: 'Yunnan' }),
      product({ id: 'tea-yiwu', originRegion: 'Yiwu, Yunnan' }),
      product({ id: 'tea-menghai', originRegion: 'Menghai, Yunnan' }),
    ];

    const result = buildTeaReferenceCatalogue(preview([yunnan, yiwu, menghai]), products);

    expect(result.origins).toEqual([
      expect.objectContaining({ id: menghai.id, productIds: ['tea-menghai'] }),
      expect.objectContaining({ id: yiwu.id, productIds: ['tea-yiwu'] }),
      expect.objectContaining({ id: yunnan.id, productIds: ['tea-menghai', 'tea-yiwu', 'tea-yunnan'] }),
    ]);
  });

  it('does not match origins from supplier or vendor data', () => {
    const supplierOnly = Object.assign(product({
      id: 'supplier-only',
      type: 'Sheng',
      givenName: 'Plain tea',
      productName: 'Plain cake',
      originCountry: 'China',
      originRegion: 'Unknown',
    }), { supplier: 'Vendor Valley', vendor: 'Vendor Valley' });

    const result = buildTeaReferenceCatalogue(preview(), [supplierOnly]);

    expect(result.origins.some(origin => origin.id === 'resolution-vendor-valley')).toBe(false);
  });

  it('retains the verified public ancestor chain of a directly matched origin', () => {
    const grandparent = entry('resolution-ancestor-region', 'Southwestern Range', 'major_region');
    const parent = Object.assign(
      entry('resolution-ancestor-area', 'Six Great Tea Mountains', 'tea_area'),
      { parentId: grandparent.id },
    );
    const child = Object.assign(
      entry('resolution-matched-village', 'Mansa', 'village'),
      { parentId: parent.id },
    );
    const matched = product({
      id: 'tea-mansa',
      type: 'Sheng',
      givenName: 'Spring cake',
      productName: 'Old tree tea',
      originCountry: 'China',
      originRegion: 'Mansa',
    });

    const result = buildTeaReferenceCatalogue(preview([grandparent, parent, child]), [matched]);

    expect(result.origins).toEqual([
      expect.objectContaining({
        id: parent.id,
        level: 'tea_area',
        parentId: grandparent.id,
        productIds: [matched.id],
      }),
      expect.objectContaining({
        id: grandparent.id,
        level: 'major_region',
        productIds: [matched.id],
      }),
      expect.objectContaining({
        id: child.id,
        level: 'village',
        parentId: parent.id,
        productIds: [matched.id],
      }),
    ]);
    expect(result.origins.find(origin => origin.id === grandparent.id)?.parentId).toBeUndefined();
  });

  it('omits missing, self-referential, and cyclic public parent relations without following them', () => {
    const missing = Object.assign(
      entry('resolution-missing-parent-child', 'Missing Parent Village', 'village'),
      { parentId: 'resolution-does-not-exist' },
    );
    const self = Object.assign(
      entry('resolution-self-parent', 'Self Parent Village', 'village'),
      { parentId: 'resolution-self-parent' },
    );
    const cycleA = Object.assign(
      entry('resolution-cycle-a', 'Cycle Start Village', 'village'),
      { parentId: 'resolution-cycle-b' },
    );
    const cycleB = Object.assign(
      entry('resolution-cycle-b', 'Unmatched Cycle Area', 'tea_area'),
      { parentId: 'resolution-cycle-a' },
    );
    const products = [
      product({ id: 'tea-missing-parent', originRegion: missing.label }),
      product({ id: 'tea-self-parent', originRegion: self.label }),
      product({ id: 'tea-cycle', originRegion: cycleA.label }),
    ];

    const result = buildTeaReferenceCatalogue(preview([missing, self, cycleA, cycleB]), products);

    expect(result.origins.map(origin => origin.id)).toEqual([
      cycleA.id,
      missing.id,
      self.id,
    ]);
    expect(result.origins.every(origin => origin.parentId === undefined)).toBe(true);
    expect(result.origins.some(origin => origin.id === cycleB.id)).toBe(false);
  });

  it('omits inverted and same-rank geographic parent relations', () => {
    const narrowParent = entry('resolution-narrow-parent', 'Narrow Parent Village', 'village');
    const invertedChild = Object.assign(
      entry('resolution-inverted-child', 'Matched Broad Area', 'tea_area'),
      { parentId: narrowParent.id },
    );
    const peerParent = entry('resolution-peer-parent', 'Peer Parent Village', 'village');
    const peerChild = Object.assign(
      entry('resolution-peer-child', 'Matched Peer Village', 'village'),
      { parentId: peerParent.id },
    );
    const result = buildTeaReferenceCatalogue(preview([
      narrowParent,
      invertedChild,
      peerParent,
      peerChild,
    ]), [
      product({ id: 'tea-inverted', originRegion: invertedChild.label }),
      product({ id: 'tea-peer', originRegion: peerChild.label }),
    ]);

    expect(result.origins.map(origin => origin.id)).toEqual([invertedChild.id, peerChild.id]);
    expect(result.origins.every(origin => origin.parentId === undefined)).toBe(true);
  });

  it('preserves Unicode letters and numbers when matching Chinese origins', () => {
    const yiwu = entry('resolution-chinese-yiwu', '易武', 'tea_area');
    const result = buildTeaReferenceCatalogue(preview([yiwu]), [
      product({ id: 'tea-chinese-exact', originRegion: '易武' }),
      product({ id: 'tea-chinese-token', originRegion: '云南 易武 古树' }),
    ]);

    expect(result.origins).toEqual([
      expect.objectContaining({
        id: yiwu.id,
        productIds: ['tea-chinese-exact', 'tea-chinese-token'],
      }),
    ]);
  });

  it('orders catalogue output by locale-independent code points', () => {
    const codePointPreview = preview([
      entry('a-origin', 'Alpha Place', 'tea_area'),
      entry('Z-origin', 'Zulu Place', 'tea_area'),
      entry('family-a', 'Puer', 'tea_family', [statement('a-fact'), statement('Z-fact')]),
      entry('style-sheng', 'Sheng', 'tea_style'),
    ]);
    codePointPreview.sources = [
      { ...codePointPreview.sources[0], sourceId: 'a-source' },
      { ...codePointPreview.sources[1], sourceId: 'Z-source' },
      { ...codePointPreview.sources[0], sourceId: '\u{E000}-source' },
      { ...codePointPreview.sources[1], sourceId: '\u{10000}-source' },
    ];
    const result = buildTeaReferenceCatalogue(codePointPreview, [
      product({ id: 'a-product', originRegion: 'Alpha Place Zulu Place' }),
      product({ id: 'Z-product', originRegion: 'Alpha Place Zulu Place' }),
    ]);

    expect(result.types[0].productIds).toEqual(['Z-product', 'a-product']);
    expect(result.families[0].facts.map(fact => fact.id)).toEqual(['Z-fact', 'a-fact']);
    expect(result.origins.map(origin => origin.id)).toEqual(['Z-origin', 'a-origin']);
    expect(result.sources.map(source => source.sourceId)).toEqual([
      'Z-source',
      'a-source',
      '\u{E000}-source',
      '\u{10000}-source',
    ]);
  });

  it('copies only allowlisted public fields and returns deterministic, deduplicated ordering', () => {
    const unsafePreview = preview();
    Object.assign(unsafePreview, { privateVerification: [{ status: 'held', evidenceIds: ['secret'] }] });
    Object.assign(unsafePreview.sections[0].entries[0], { candidateValue: 'private candidate', parentId: 'guessed-parent' });
    Object.assign(unsafePreview.sections[0].entries[0].statements[0], { evidenceId: 'secret-evidence', status: 'held' });
    Object.assign(unsafePreview.sections[0].entries[0].statements[0].citation, { verification: 'private' });
    Object.assign(unsafePreview.sources[0], { held: true, candidate: 'private' });
    const products = [...qualifyingProducts, qualifyingProducts[0]];

    const forward = buildTeaReferenceCatalogue(unsafePreview, products);
    const reversed = buildTeaReferenceCatalogue({
      ...unsafePreview,
      sections: [...unsafePreview.sections].reverse().map(section => ({
        ...section,
        entries: [...section.entries].reverse(),
      })),
      sources: [...unsafePreview.sources].reverse(),
    }, [...products].reverse());

    expect(forward).toEqual(reversed);
    expect(JSON.stringify(forward)).not.toMatch(
      /privateVerification|verification|evidenceIds?|candidateValue|candidate|\bstatus\b|held|guessed-parent|secret/i,
    );
    expect(new Set(forward.types[0].productIds).size).toBe(forward.types[0].productIds.length);
    expect(forward.types[0].facts[0].citation.sourceId).toBe('source-resolution-sheng-fact');
    expect(forward.sources.map(source => source.sourceId)).toEqual(['source-a', 'source-z']);
  });
});

describe('style and family pages beyond pu’er', () => {
  const tea = (id: string, type: string, originRegion: string): PublicProduct => ({
    ...product({ id, productName: id, originRegion }),
    type: type as PublicProduct['type'],
  });

  it('gives GABA oolong only the oolongs whose name says GABA, with or without an origin', () => {
    const result = buildGeneratedTeaReferenceCatalogue([
      tea('Gaba High Mountain', 'Oolong', ''),
      tea('Alishan High Mountain', 'Oolong', 'Alishan, Chiayi'),
      tea('Gaba Red', 'Red', ''),
    ]);
    expect(result.types.find(type => type.id === 'gaba')?.productIds).toEqual(['Gaba High Mountain']);
  });

  it('gives Liu Bao its Guangxi dark teas and Dark tea every dark tea, from the record and never the name', () => {
    const result = buildGeneratedTeaReferenceCatalogue([
      tea('liu-bao-1990', 'Dark', 'Guangxi, southern China'),
      tea('fu-brick', 'Dark', 'Anhua, Hunan'),
      tea('liu-bao-by-name-only', 'Shou Puer', 'Yunnan'),
    ]);
    expect(result.types.find(type => type.id === 'liu-bao')?.productIds).toEqual(['liu-bao-1990']);
    expect(result.types.find(type => type.id === 'liu-bao')?.familyId).toBe('dark');
    expect(result.families.find(family => family.id === 'dark')?.productIds).toEqual(['fu-brick', 'liu-bao-1990']);
  });

  it('never lists a tea under a style its place alone suggests (Adrian, 2026-11-29)', () => {
    const result = buildGeneratedTeaReferenceCatalogue([
      tea('600 Year Gushu Red', 'Red', 'Lincang, Yunnan'),
      tea('Dian Hong Golden Bud', 'Red', 'Fengqing, Yunnan'),
      tea('Bamboo Leaf Old Tea', 'Dark', 'Guangxi'),
    ]);
    expect(result.types.find(type => type.id === 'dian-hong')?.productIds).toEqual(['Dian Hong Golden Bud']);
    expect(result.types.find(type => type.id === 'liu-bao')?.productIds ?? []).toEqual([]);
  });
});
