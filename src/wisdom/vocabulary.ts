/**
 * The controlled words. Everything that names a tea attribute resolves here.
 *
 * Before this existed the app carried fifteen separate tea-type lists in four
 * dialects (Red vs Black vs Puerh vs Aged/Hei/Yancha), so the same tea read
 * differently on every screen. `normalizeTeaType` is the bridge: it accepts any
 * dialect ever written into a record and returns the one canonical word, which
 * is what makes retiring the other lists safe.
 */

export const TEA_TYPES = ['Green', 'White', 'Yellow', 'Oolong', 'Red', 'Dark', 'Sheng', 'Shou', 'Herbal'] as const;
export type TeaType = typeof TEA_TYPES[number];

// Rolled is a real, distinct form: 23 of Adrian's own teas are ball-rolled
// oolong, which is not the same object as loose leaf. It was the single
// largest gap the coverage audit found.
export const TEA_FORMS = ['Loose', 'Rolled', 'Cake', 'Brick', 'Tuo', 'Ball', 'Bag'] as const;
export type TeaForm = typeof TEA_FORMS[number];

export const SEASONS = ['Spring', 'Summer', 'Fall', 'Winter'] as const;
export type Season = typeof SEASONS[number];

export const STORAGE_STYLES = ['Dry', 'Wet/Traditional', 'HK', 'Malaysian', 'Natural'] as const;
export type StorageStyle = typeof STORAGE_STYLES[number];

/**
 * Ways of making a tea that its own name can carry (GABA, tea heads). The one
 * word list: the Wisdom needs check reads names against it, and every claim
 * that matches on `process_in_name` must point at a page listed here (guarded
 * by wisdomNeeds.test.ts). `pageId` (and `sectionKey`, for a process written up
 * as one section of a style kit) is where its write-up lives or will live.
 */
export interface TeaProcess {
  id: string;
  name: string;
  altNames: string[];
  pageId: string;
  sectionKey?: string;
}

export const TEA_PROCESSES: readonly TeaProcess[] = [
  { id: 'gaba', name: 'GABA', altNames: ['Jiayelong', '佳葉龍', '佳叶龙'], pageId: 'gaba' },
  { id: 'tea-heads', name: 'Tea heads', altNames: ['Tea head', 'Lao cha tou', 'Laochatou', '老茶头', '老茶頭', '茶头', '茶頭'], pageId: 'tea-heads' },
  { id: 'wet-piling', name: 'Wet piling', altNames: ['Wet piled', 'Wo dui', 'Wodui', '渥堆'], pageId: 'shou', sectionKey: 'wet-piling' },
  { id: 'sticky-rice', name: 'Sticky rice', altNames: ['Nuo mi xiang', 'Nuomixiang', '糯米香'], pageId: 'sticky-rice' },
  { id: 'bamboo-tube', name: 'Bamboo tube', altNames: ['Zhu tong', 'Zhutong', '竹筒'], pageId: 'bamboo-tube' },
  // A growing word, not a way of making, kept here because sellers put it in the name the same way.
  { id: 'wild', name: 'Wild', altNames: ['Ye sheng', 'Yesheng', '野生', 'Huang ye', 'Huangye', '荒野'], pageId: 'red', sectionKey: 'wild' },
];

/** Categories that are not tea but share the same records. */
export const NON_TEA_TYPES = ['Teaware', 'Misc'] as const;

const key = (value: string) => value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Every spelling any surface has ever written, mapped to the canonical word.
 * Chinese convention: hong cha is Red, not Black. Bare "puerh" is deliberately
 * absent because it cannot be resolved to Sheng or Shou without a human.
 */
const TYPE_ALIASES: Record<string, TeaType> = {
  green: 'Green', matcha: 'Green', sencha: 'Green', gyokuro: 'Green',
  white: 'White', baicha: 'White',
  yellow: 'Yellow', huangcha: 'Yellow',
  oolong: 'Oolong', wulong: 'Oolong', yancha: 'Oolong', rockoolong: 'Oolong', dancong: 'Oolong',
  red: 'Red', black: 'Red', hongcha: 'Red',
  dark: 'Dark', heicha: 'Dark', hei: 'Dark', liubao: 'Dark', darktea: 'Dark',
  sheng: 'Sheng', raw: 'Sheng', shengpu: 'Sheng', shengpuer: 'Sheng', shengpuerh: 'Sheng',
  rawpuer: 'Sheng', rawpuerh: 'Sheng', rawpu: 'Sheng', shengcha: 'Sheng',
  shou: 'Shou', shu: 'Shou', ripe: 'Shou', shoupu: 'Shou', shoupuer: 'Shou', shoupuerh: 'Shou',
  shupu: 'Shou', shupuer: 'Shou', shupuerh: 'Shou', ripepuer: 'Shou', ripepuerh: 'Shou',
  cooked: 'Shou', shoucha: 'Shou',
  herbal: 'Herbal', tisane: 'Herbal', flower: 'Herbal', floral: 'Herbal',
};

const FORM_ALIASES: Record<string, TeaForm> = {
  loose: 'Loose', looseleaf: 'Loose', maocha: 'Loose', leaf: 'Loose',
  rolled: 'Rolled', ballrolled: 'Rolled', ballrolledoolong: 'Rolled', semiball: 'Rolled',
  cake: 'Cake', bing: 'Cake', beeng: 'Cake', disc: 'Cake', bingcha: 'Cake',
  brick: 'Brick', zhuan: 'Brick', zhuancha: 'Brick',
  tuo: 'Tuo', tuocha: 'Tuo', nest: 'Tuo',
  ball: 'Ball', dragonball: 'Ball', longzhu: 'Ball', pearl: 'Ball',
  bag: 'Bag', teabag: 'Bag', sachet: 'Bag',
};

/** Returns the canonical tea type for any known spelling, or null when unresolvable. */
export function normalizeTeaType(value: string | null | undefined): TeaType | null {
  if (!value) return null;
  return TYPE_ALIASES[key(value)] ?? null;
}

export function normalizeTeaForm(value: string | null | undefined): TeaForm | null {
  if (!value) return null;
  return FORM_ALIASES[key(value)] ?? null;
}

export const isTeaType = (value: string): value is TeaType => (TEA_TYPES as readonly string[]).includes(value);
export const isTeaForm = (value: string): value is TeaForm => (TEA_FORMS as readonly string[]).includes(value);

/**
 * Option list for a picker that must not silently drop a value a record already
 * holds. Older records carry spellings that predate this vocabulary.
 */
export function withExistingValue(vocabulary: readonly string[], current: string): string[] {
  const value = current.trim();
  return value && !vocabulary.includes(value) ? [...vocabulary, value] : [...vocabulary];
}

/** Full Puer labels for inventory; preserve unrelated and unresolved types. */
export function inventoryTeaType(value: string): string {
  const canonical = normalizeTeaType(value);
  return canonical === 'Sheng' ? 'Sheng Puer' : canonical === 'Shou' ? 'Shou Puer' : value;
}

export const INVENTORY_TEA_TYPES = TEA_TYPES.map(inventoryTeaType);

/** Every stored spelling of a tea type: the short words and the inventory's "Sheng Puer"/"Shou Puer". */
export const STORED_TEA_TYPES: readonly string[] = [...new Set<string>([...TEA_TYPES, ...INVENTORY_TEA_TYPES])];

/** True for a product row's type when it is a tea, whichever stored spelling it uses. */
export const isStoredTeaType = (value: string): boolean => STORED_TEA_TYPES.includes(value);
