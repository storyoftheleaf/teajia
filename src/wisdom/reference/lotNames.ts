// Names a maker or the shop gave one lot, which no Wisdom page can explain
// because they belong to that tea alone ("Amitabha", "Lotus"). Each carries
// what the name means in Adrian's own words, the source for it. The needs check
// (nameWords.ts) counts the word as explained, and the composer
// (composeInputs.ts) reads the note as part of the tea's record.
// A word with no note is one that neither research nor Adrian could explain:
// the entry leaves it out rather than guess (Adrian, 2026-11-30: "If you don't
// know them and you can't find them and I don't know them, then let me know").

interface LotName {
  /** The word as the product name writes it. */
  word: string;
  /** What it means, as a plain fact about this lot. None when nobody knows. */
  note?: string;
  /** Who said so, and when. */
  source: string;
}

const LOT_NAMES = new Map<string, readonly LotName[]>([
  ['3e29dc84-eb0d-4f18-bd71-702b18000b2a', [{
    word: 'Amitabha',
    note: 'This tea is named Amitabha after a mantra that was played to it.',
    source: 'Adrian, 2026-11-29',
  }]],
  ['dfde3e28-c848-4116-ba2b-ea55590b0f1e', [{
    word: 'Lotus',
    note: 'Lotus is the name the maker gave this Rougui.',
    source: 'Adrian, 2026-11-29',
  }]],
  ['7400ece7-a8ed-4328-b462-ac18178b9dfa', [{
    word: 'Bamboo Leaf',
    note: 'This tea is a Liu Bao, and Bamboo Leaf in the name is how it is wrapped: in bamboo leaf.',
    source: 'Adrian, 2026-11-30',
  }]],
  ['b2057039-6c27-4ebf-8385-930bb15cdb4f', [{
    word: 'Millennial',
    note: 'The Chinese name, 千年古树, calls these thousand-year-old trees.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['0382d7c6-d084-4940-af85-f336d6911131', [{ word: 'Qing Mao', source: 'Not found in research; Adrian does not know, 2026-11-30' }]],
  ['e62c0616-4f3a-415c-8b82-03316a6cfb08', [{ word: 'Qing Mao', source: 'Not found in research; Adrian does not know, 2026-11-30' }]],
  ['2086d7ce-1a33-4230-977d-1f3f9880f09e', [
    { word: 'Chu', source: 'Not found in research; Adrian does not know, 2026-11-30' },
    {
      word: 'Thousand-Year',
      note: 'Thousand-Year in the name follows the Chinese name; it is the seller\u2019s own description, not a measured age.',
      source: 'The tea\u2019s Chinese name, 2026-11-30',
    },
  ]],
  ['41aaf817-d053-4b97-a911-3a4bc9ad45b5', [{
    word: 'Wulongshan',
    note: 'Wulongshan in the name is the mountain this tea comes from.',
    source: 'Adrian (TODO intake, before 2026-12-03); no published source found for a Yunnan Wulongshan, 2026-12-03',
  }]],
  ['4643e7ef-c25c-4941-aea4-a85ef4e66c44', [{
    word: 'Tuan Cha',
    note: 'Tuan Cha means round pressed tea; this one is a flat 100 g puck with no hollow.',
    source: 'Adrian, 2026-12-03 ("This is a puck shape", 100 g, "no hole")',
  }]],
  ['ebdcf8c9-57e9-4e4b-bab0-683f1776792f', [{ word: 'Sheng Cha Essence', source: 'Not found in research; Adrian does not know, 2026-11-30' }]],
  ['2d489d83-99ce-4a0d-ad45-ddb4bf0430e5', [{
    word: 'Golden Nectar',
    note: 'This tea is Meizhan, the Fujian cultivar known above all as a Wuyi rock tea bush, taken to Taiwan and grown there; the Taiwan growers rolled it and made it as a tea of its own, not as rock tea.',
    source: 'Adrian, 2026-12-16',
  }]],
  ['7871ff39-1980-4edc-b5cb-edebf5a62232', [{
    word: 'Golden Nectar',
    note: 'This tea is Meizhan, the Fujian cultivar known above all as a Wuyi rock tea bush, taken to Taiwan and grown there; the Taiwan growers rolled it and made it as a tea of its own, not as rock tea.',
    source: 'Adrian, 2026-12-16',
  }]],
  ['b05e2498-389d-4663-ba1f-46a0eb4c1b11', [{
    word: '600 Year',
    note: 'The leaf comes from old trees in an area of Lincang where the trees are about 600 years old; it is not from one tree.',
    source: 'Adrian, 2026-12-16',
  }]],
  ['78bdc812-b5da-47fb-88a9-b8d9cb69ad3a', [{
    word: 'Muyun',
    note: 'Muyun (\u6bcd\u97f5) in the name means mother\u2019s charm: yun is the word drinkers use for the character a tea leaves in the mouth after it is swallowed.',
    source: 'Reading of the Chinese name, told to Adrian 2026-12-17',
  }]],
  ['8c24430b-49d5-4c9d-9ea8-2d353057e2b9', [{
    word: 'Ruigong',
    note: 'Ruigong (\u745e\u8d21) in the name means auspicious tribute, after the pu\u2019er Yunnan once sent to the Qing court; jin zhuan (\u91d1\u7816) means gold brick. The tribute word is a name of praise, not a record of where this brick went.',
    source: 'Reading of the Chinese name, told to Adrian 2026-12-17',
  }]],
  ['e4531569-2424-48ec-8e24-3bca2550c661', [{
    word: 'Guogai',
    note: 'Guogai (\u9505\u76d6) in the name means pot lid: the cake is pressed thick and domed, like the lid of a wok.',
    source: 'Adrian, 2026-12-17 ("I think one means potlid")',
  }]],
  ['c93e6e5a-cd4a-40a4-97e9-15fba5f6e251', [{
    word: 'Dragon',
    note: 'Dragon in the name, \u9f99\u997c (dragon cake), is the dragon written on the cake itself.',
    source: 'Adrian, 2026-12-17 ("Dragon is just what\u2019s written on the cake")',
  }]],
  ['5e306193-0f9b-465a-955b-4c2388e391c9', [{
    word: 'Ancient',
    note: 'The Chinese name, 千年野生古树, calls these thousand-year-old wild trees.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['dff84849-ba07-4ccb-94b9-b94df9a4b2f1', [{
    word: 'Bullet',
    note: 'Bullet tuo (子弹沱) is a name for the shape: a small tuo pressed like a bullet.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['d91c484e-ff69-46f7-8822-0c0e3959dae9', [{
    word: 'Powder',
    note: 'Powder in the name is 茶末, the fine broken leaf, here loose and never pressed.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['e01c590b-b8b4-4d44-93b2-3ecde1161e13', [{
    word: 'Stem',
    note: 'The Chinese name, 老茶梗, means old tea stems: this tea is the stems rather than the leaf.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['1ce96c77-6c8c-4cf3-a1ee-dcba5189622f', [{
    word: 'Yue Chen Yue Xiang',
    note: 'Yue Chen Yue Xiang (越陈越香) means the older, the more fragrant.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['b6654adc-2754-4388-8e6b-f9c9660f2f96', [{
    word: 'Yun Shen Chu',
    note: 'Yun Shen Chu (云深处) means the place deep in the clouds. It is a poetic name for the cake, not a place.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['b0d36eda-3756-40af-a285-24dee2610445', [{
    word: 'Wan Zhi',
    note: 'Wan Zhi (万枝) means ten thousand branches. It is the name of the cake.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['8cfed807-4557-4409-bd82-7d373c549421', [{
    word: 'Monkey Black',
    source: 'Not found in research, 2026-12-24',
  }]],
  ['eb546627-c0fd-4486-b0ab-1263ab04a983', [{
    word: 'Shui Island',
    source: 'Not found in research, 2026-12-24',
  }, {
    word: 'Mengqing',
    source: 'Not found in research, 2026-12-24',
  }]],
  ['c5c84d4f-d6ac-4a5b-997b-cec70c45a350', [{
    word: 'Huakang',
    source: 'Not found in research, 2026-12-24',
  }]],
  ['e1e3373c-dde0-41a2-9e41-99dc2ecbf0fb', [{
    word: '1958',
    note: 'The leaf comes from cakes pressed in 1958 that aged in a Hong Kong warehouse. Over the decades the cakes shed loose leaves and small pieces at their edges, and those were swept together year after year until there was enough to sell.',
    source: 'The tea’s approved entry of November 2026, written from its own Stock record',
  }]],
  ['f8eb9207-8abe-4fd7-aaea-58c1b0ee50f8', [{
    word: 'Small Yellow Mark',
    note: 'Small Yellow Mark (小黄印) is a collectors’ name for raw cakes of the state factory years, after the yellow print on the wrapper. This tea is broken pieces from such cakes.',
    source: 'The tea’s approved entry of November 2026, written from its own Stock record',
  }]],
  ['92d1bdc0-531f-4b3b-b0f4-89cc9b2eb71f', [{
    word: 'Millennia',
    note: 'The Chinese name, 千年野生, calls these thousand-year-old wild trees.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }, {
    word: 'Pearls',
    note: 'Pearls are 龙珠, dragon pearls: each one was rolled by hand while the leaf was still pliable. Rolling bruises the leaf a little, which white tea normally avoids, so the pearls carry a slight oxidation on top of the white tea.',
    source: 'The tea’s approved entry of November 2026, written from its own Stock record',
  }]],
  ['5d24a7a0-f93f-4d94-8709-1b6cc804b498', [{
    word: 'Xiao Qing Gan',
    note: 'Xiao Qing Gan (小青柑) means small green mandarin. The ripe pu’er is packed inside small green mandarins from Xinhui, in Jiangmen, Guangdong. Each one is picked young, before it ripens, then hollowed out, filled with the tea and dried together with it.',
    source: 'The tea’s approved entry of November 2026, written from its own Stock record',
  }]],
  ['b56b1acc-7542-44e6-9f64-35e99ae91eef', [{
    word: 'Ginseng',
    note: 'Ginseng (人参) in the name is ginseng itself: this cake was infused with it.',
    source: 'The tea’s approved entry of November 2026, written from its own Stock record',
  }]],
  ['3a49cede-89ad-45fd-8c7b-afe80c883e98', [{
    word: 'Purple Bud',
    note: 'Purple Bud (紫芽) means the young buds come out purple instead of green, and 嫩 in the Chinese name means tender: they were picked young.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['00ae378f-9474-4b71-8091-e7f41b75b4c0', [{
    word: 'Buddha Palm',
    note: 'Buddha Palm is Fo Shou (佛手, Buddha’s hand), an oolong cultivar from Yongchun in Fujian with large leaves, named because they look like the leaves of the Buddha’s hand citron. This one was oxidised to a medium degree and given a moderate roast.',
    source: 'Cultivar: Wikipedia, Fo Shou tea, and a 2021 study in Scientia Agricultura Sinica, read 2026-12-24; making: the tea’s approved entry of November 2026',
  }]],
  ['4f910dce-bd4c-4a7c-b030-d391ee2f6707', [{
    word: 'Xiaguan',
    note: 'This brick was pressed under the Xiaguan name. Xiaguan is a town in Dali, in western Yunnan, known for pressing and trading tea rather than growing it. Its merchants first pressed the tuo in 1902, and its factory began in 1941 as the Kangzang Tea Factory, set up to press tea for Tibet.',
    source: 'data/tea-reference/pages/xiaguan-tea-factory.md and the tea’s approved entry of November 2026',
  }]],
  ['ea0fc824-5e0f-4057-8d1a-0ea448aa0d99', [{
    word: 'Banzhang Gongting',
    note: 'The Chinese name, 班章宫廷手扎龙珠, reads: Banzhang, a group of tea villages on Bulang Mountain in Menghai County; Gong Ting (palace), the finest grade of loose ripe pu’er, sorted for small leaf and many buds; and hand-tied dragon pearls, the leaf shaped by hand into balls.',
    source: 'Reading of the Chinese name against the Wisdom pages banzhang and gong-ting, 2026-12-24',
  }]],
  ['65f1e532-4c89-4519-9aa0-5ab5c14fbcbd', [{
    word: 'Gaoshan',
    note: 'Gaoshan (高山) means high mountain, and in Taiwan the word is used for tea grown above about 1,000 metres.',
    source: 'Reading of the Chinese name, 2026-12-24, and the Wisdom page taiwan',
  }]],
  ['35d3071e-570a-4a7c-a452-6b4568a62481', [{
    word: 'Huangye',
    note: 'Huangye (荒野) means open, untended land. On tea it names gardens that were planted and then left alone for years, not trees that came up by themselves in the forest.',
    source: 'Reading of the Chinese name, 2026-12-24, and the Wisdom page wild',
  }]],
  ['497f48ae-7ba0-4dc0-a051-36823ba40a9d', [{
    word: 'Huangye',
    note: 'Huangye (荒野) means open, untended land. On tea it names gardens that were planted and then left alone for years, not trees that came up by themselves in the forest.',
    source: 'Reading of the Chinese name, 2026-12-24, and the Wisdom page wild',
  }]],
  ['531c1d45-6246-4388-8574-7ce3558da644', [{
    word: 'Wild An Cha',
    note: 'Wild here is 荒野 (huang ye), open, untended land. On tea it names gardens that were planted and then left alone for years, not trees that came up by themselves in the forest.',
    source: 'Reading of the Chinese name, 2026-12-24, and the Wisdom page wild',
  }]],
  ['da83f352-9402-437e-867e-412b6f0b5df8', [{
    word: 'Wild An Cha',
    note: 'Wild here is 荒野 (huang ye), open, untended land. On tea it names gardens that were planted and then left alone for years, not trees that came up by themselves in the forest.',
    source: 'Reading of the Chinese name, 2026-12-24, and the Wisdom page wild',
  }]],
  ['76396f61-48ec-4bd6-bcf1-dd22c73633f4', [{
    word: 'Yi Ji',
    note: 'Yi Ji (一级) means first grade.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['de14c4e4-2170-4a2f-9476-d4a1c29dcabc', [{
    word: 'Yi Ji',
    note: 'Yi Ji (一级) means first grade.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
  ['7c89fdac-12f2-4858-88f7-28b8e1bf9bb6', [{
    word: 'White Needle Golden Lotus',
    note: 'White Needle Golden Lotus is the Chinese name of the cake, 白针金莲 (Bai Zhen Jin Lian), word for word.',
    source: 'Reading of the Chinese name, 2026-12-24',
  }]],
]);

const namesOf = (productId?: string | null) => (productId ? LOT_NAMES.get(productId) ?? [] : []);

/** The lot's own names, lower-cased word by word, for the needs check. */
export function lotNameWords(productId?: string | null): Set<string> {
  return new Set(namesOf(productId).flatMap(name => name.word.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)));
}

/** What the lot's own names mean, as record notes for the composer. */
export function lotNameNotes(productId?: string | null): string[] {
  return namesOf(productId).flatMap(name => (name.note ? [name.note] : []));
}

/** Words in the name nobody could explain, which the entry leaves out. */
export function unknownNameWords(productId?: string | null): string[] {
  return namesOf(productId).filter(name => !name.note).map(name => name.word);
}
