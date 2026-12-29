/**
 * The Yixing clays: names, short facts and the color wheel's order. A teapot's
 * shop page, its private draft and /wisdom/yixing-clay all read this file; the
 * longer words for the page are in yixingClayWords.ts.
 *
 * A teapot stands under a clay only when its own record names that clay. Never
 * choose one from a photograph, a color or a pot's name.
 */
import { matchKey } from './matchKey';

export interface YixingClay {
  id: string;
  name: string;
  chinese: string;
  english: string;
  /** How it is to the finger, or, where only its look is known, what it shows up close. */
  feel?: string;
  close?: string;
  /** "Tested" and "by tradition" stay in the words: most pairings were never tested. */
  teas?: string;
  shrinks?: string;
  /** The name Stock saves for this clay, where Stock offers it. */
  stockName?: string;
  also?: string[];
}

export const YIXING_CLAY_PATH = '/wisdom/yixing-clay';
export const yixingClayHref = (id?: string) => (id ? `${YIXING_CLAY_PATH}?clay=${id}` : YIXING_CLAY_PATH);

export const YIXING_CLAYS: YixingClay[] = [
  { id: "zi-ni", name: "Zi Ni", chinese: "紫泥", english: "Purple clay", feel: "Fine sand you can see and feel.", teas: "Tie Guan Yin and dark tea, tested in it. Ripe pu‑erh and roasted oolong, by tradition.", shrinks: "8 to 10 parts in 100", stockName: "Zini" },
  { id: "di-cao-qing", name: "Di Cao Qing", chinese: "底槽青", english: "The dark one at the bottom", feel: "Like the skin of a pear.", shrinks: "About 10 parts in 100", stockName: "Dicaoqing", also: ["底槽清"] },
  { id: "qing-shui-ni", name: "Qing Shui Ni", chinese: "清水泥", english: "Clear water clay", feel: "Even and fine." },
  { id: "hong-ni", name: "Hong Ni", chinese: "红泥", english: "Red clay", feel: "Smooth and dense.", teas: "Light Tie Guan Yin, tested in it. Dancong and rock tea, by tradition.", shrinks: "13 to 15 parts in 100", stockName: "Hongni", also: ["紅泥"] },
  { id: "zhu-ni", name: "Zhu Ni", chinese: "朱泥", english: "Vermilion clay", feel: "Tight and silky.", teas: "Dancong, rock tea and light Tie Guan Yin, by tradition.", shrinks: "More than any other clay", stockName: "Zhuni" },
  { id: "duan-ni", name: "Duan Ni", chinese: "段泥", english: "Yellow clay", feel: "Open and grainy.", teas: "Green, white and yellow tea, by tradition.", stockName: "Duanni" },
  { id: "zhi-ma-duan", name: "Zhi Ma Duan", chinese: "芝麻段", english: "Sesame duanni", close: "Pale and sandy." },
  { id: "ben-shan-lu-ni", name: "Ben Shan Lü Ni", chinese: "本山绿泥", english: "Green clay from our own hill", feel: "Soft and fine.", shrinks: "11 to 14 parts in 100", stockName: "Benshan lüni", also: ["本山綠泥"] },
  { id: "jiang-po-ni", name: "Jiang Po Ni", chinese: "降坡泥", english: "Clay from the lowered slope", close: "Red with yellow grains." },
  { id: "pin-zi", name: "Pin Zi", chinese: "拼紫", english: "Blended purple", close: "Dark, even and smooth." },
  { id: "tiao-sha", name: "Tiao Sha", chinese: "调砂", english: "Clay with sand put back", close: "Pale grains in the wall." },
  { id: "hong-pi-long", name: "Hong Pi Long", chinese: "红皮龙", english: "Red-skinned dragon", feel: "Sandy and open." },
  { id: "hei-ni", name: "Hei Ni", chinese: "黑泥", english: "Black clay", close: "Smooth and black." },
  { id: "tian-qing-ni", name: "Tian Qing Ni", chinese: "天青泥", english: "Sky-dark clay", close: "Deep brown." },
  { id: "da-hong-pao", name: "Da Hong Pao", chinese: "大红袍", english: "Big red robe", close: "Dense and red." },
  { id: "xiao-mei-yao-zhu-ni", name: "Xiao Mei Yao Zhu Ni", chinese: "小煤窑朱泥", english: "Vermilion clay from the little coal mine", feel: "Smooth and tight." },
  { id: "dou-bi-ni", name: "Dou Bi Ni", chinese: "豆碧泥", english: "Bean green clay", feel: "Sandy." },
  { id: "li-pi-ni", name: "Li Pi Ni", chinese: "梨皮泥", english: "Pear skin clay", close: "Pale, with rust-red specks." },
  { id: "shi-huang-ni", name: "Shi Huang Ni", chinese: "石黄泥", english: "Stone yellow clay" },
  { id: "shi-huang", name: "Shi Huang", chinese: "石黄", english: "Stone yellow, the tobacco pouch" },
  { id: "hei-xing-tu", name: "Hei Xing Tu", chinese: "黑星土", english: "Black star earth", close: "Brown, with black points." },
  { id: "wu-hui", name: "Wu Hui", chinese: "捂灰", english: "Smothered in ash", close: "Soft, uneven black." },
  { id: "mo-lu-ni", name: "Mo Lü Ni", chinese: "墨绿泥", english: "Ink green clay", close: "Pale yellow once fired." },
  { id: "wu-se-tu", name: "Wu Se Tu", chinese: "五色土", english: "Five-colored earth", close: "Several colors at once." },
  { id: "nen-ni", name: "Nen Ni", chinese: "嫩泥", english: "Tender clay" },
  { id: "qing-hui-ni", name: "Qing Hui Ni", chinese: "青灰泥", english: "Blue-grey clay", feel: "Small hard points." },
  { id: "zi-qie-ni", name: "Zi Qie Ni", chinese: "紫茄泥", english: "Eggplant clay", close: "Smooth and violet." },
];

/** The wheel, clockwise from the top. Some clays fire to several colors and stand in several places.
 * `photo`: Adrian's own photograph of the fired piece at the museum in Yixing. The rest are drawn. */
export const YIXING_WHEEL: { clay: string; color: string; photo?: true }[] = [
  { clay: "mo-lu-ni", color: "Mo Lü Ni", photo: true },
  { clay: "zhi-ma-duan", color: "Zhi Ma Duan" },
  { clay: "ben-shan-lu-ni", color: "Ben Shan Lü Ni" },
  { clay: "li-pi-ni", color: "Li Pi Ni", photo: true },
  { clay: "duan-ni", color: "Duan Ni", photo: true },
  { clay: "duan-ni", color: "Honey duanni" },
  { clay: "hong-ni", color: "Small red clay" },
  { clay: "zhu-ni", color: "Zhu Ni", photo: true },
  { clay: "jiang-po-ni", color: "Jiang Po Ni" },
  { clay: "zhu-ni", color: "Zhu Ni" },
  { clay: "jiang-po-ni", color: "Jiang Po Ni", photo: true },
  { clay: "hong-ni", color: "Hong Ni", photo: true },
  { clay: "da-hong-pao", color: "Da Hong Pao" },
  { clay: "hong-pi-long", color: "Hong Pi Long", photo: true },
  { clay: "xiao-mei-yao-zhu-ni", color: "Xiao Mei Yao Zhu Ni", photo: true },
  { clay: "zi-ni", color: "Zi Ni", photo: true },
  { clay: "qing-shui-ni", color: "Qing Shui Ni" },
  { clay: "di-cao-qing", color: "Di Cao Qing", photo: true },
  { clay: "zi-qie-ni", color: "Zi Qie Ni" },
  { clay: "pin-zi", color: "Pin Zi" },
  { clay: "tiao-sha", color: "Tiao Sha" },
  { clay: "hei-xing-tu", color: "Hei Xing Tu" },
  { clay: "wu-se-tu", color: "Wu Se Tu", photo: true },
  { clay: "duan-ni", color: "Old duanni" },
  { clay: "tian-qing-ni", color: "Tian Qing Ni", photo: true },
  { clay: "qing-hui-ni", color: "Qing Hui Ni", photo: true },
  { clay: "hei-ni", color: "Hei Ni" },
  { clay: "shi-huang", color: "Shi Huang", photo: true },
  { clay: "wu-hui", color: "Wu Hui" },
  { clay: "mo-lu-ni", color: "Cobalt blue-green" },
  { clay: "mo-lu-ni", color: "Republic green" },
  { clay: "duan-ni", color: "Qing duan" },
];

/** One picture holding the wheel's slices in this order, drawn by scripts/yixing-wheel/draw.py. */
export const YIXING_WHEEL_PICTURE = '/photos/wisdom/yixing-wheel.webp';

const key = (value: string) => matchKey(value.replace(/^yixing\s+/i, '').split('·')[0]);
const byName = new Map(YIXING_CLAYS.flatMap(clay =>
  [clay.name, clay.chinese, clay.stockName, ...(clay.also ?? [])].filter((name): name is string => Boolean(name)).map(name => [key(name), clay] as const)));
const byId = new Map(YIXING_CLAYS.map(clay => [clay.id, clay]));

export const yixingClayById = (id: string | null | undefined) => (id ? byId.get(id) : undefined);
export const yixingClayNamed = (name: string) => byName.get(key(name));
