/**
 * What /wisdom/yixing-clay needs to help a person look at a pot: which clays a
 * color and a touch point to, the five to learn first, and the pairs people mix
 * up. Written by hand from the "Look for" and "Mistaken for" lines in
 * data/tea-wisdom-source/yixing-clay-stories.json, which carry the sources.
 *
 * Color and touch never prove a clay. Nothing here is read by a teapot's page.
 */
import { YIXING_WHEEL } from './yixingClays';

const DIR = '/photos/wisdom/yixing-clays';

/** A drawn close-up of each clay's fired surface, by its place on the wheel (scripts/yixing-wheel/surfaces.py). */
const place = (clay: string, color?: string) => YIXING_WHEEL.findIndex(slice => slice.clay === clay && (!color || slice.color === color));
export const claySurface = (clay: string, color?: string) => {
  const index = place(clay, color);
  return index < 0 ? undefined : `${DIR}/${index}.webp`;
};

/** Adrian's photographs from the China Yixing Ceramics Museum, May 2025, made public on his word (2026-12-29). */
export interface MuseumClay {
  id: number; chinese: string; english: string; from: string;
  /** What its fired pieces show, where one look at them would raise a question. */
  note?: string;
  /** Has a closer picture of the pieces in the color people know it by. */
  close?: true;
}
const HILL = 'Yellow Dragon Hill';
const MUSEUM: Record<string, MuseumClay[]> = {
  'zi-ni': [
    { id: 14, chinese: '紫泥', english: 'Purple clay', from: `${HILL}, Taixi mine` },
    { id: 10, chinese: '红棕紫泥', english: 'Red-brown purple clay', from: `${HILL}, Taixi mine` },
    { id: 11, chinese: '皮青', english: 'Pi qing, a purple clay', from: `${HILL}, Taixi mine` },
    { id: 13, chinese: '嫩紫泥', english: 'Soft purple clay', from: `${HILL}, Taixi mine` },
  ],
  'di-cao-qing': [{ id: 8, chinese: '底槽青', english: 'Purple clay from the bottom of the seam', from: HILL }],
  'hong-ni': [
    { id: 4, chinese: '红泥', english: 'Red clay', from: 'Hufu mine' },
    { id: 21, chinese: '大红泥', english: 'Hard red clay', from: HILL },
  ],
  'hong-pi-long': [{ id: 19, chinese: '红皮龙', english: 'Red-skinned dragon', from: HILL }],
  'zhu-ni': [{ id: 20, chinese: '赵庄朱泥', english: 'Zhuni from Zhaozhuang', from: 'The soft-clay mine at Zhaozhuang' }],
  'xiao-mei-yao-zhu-ni': [{ id: 17, chinese: '小煤窑朱泥', english: 'Zhuni from the little coal mine', from: 'Hongwei village' }],
  'duan-ni': [
    { id: 30, chinese: '团泥', english: 'Duanni', from: `${HILL}, Taixi mine` },
    { id: 27, chinese: '团泥', english: 'Duanni', from: 'Baoshan mine' },
    { id: 31, chinese: '团泥', english: 'Duanni', from: `${HILL}, No. 4 mine` },
    { id: 28, chinese: '团泥', english: 'Duanni', from: `${HILL}, Taixi mine` },
    { id: 32, chinese: '团泥', english: 'Duanni', from: 'The Great Pool' },
    { id: 1, chinese: '绿泥', english: 'Green kind', from: 'Tuanshan mine' },
    { id: 6, chinese: '青灰', english: 'Blue-grey kind', from: HILL },
    { id: 7, chinese: '定窑白', english: 'Ding kiln white', from: 'Green Dragon Hill' },
  ],
  'ben-shan-lu-ni': [
    { id: 9, chinese: '本山绿泥', english: 'Green clay from the home hill', from: HILL, note: 'The same label covers pieces in cream, orange, grey and dark brown.', close: true },
    { id: 23, chinese: '绿泥', english: 'Green clay', from: 'Baoshan mine' },
    { id: 24, chinese: '绿泥', english: 'Green clay', from: `${HILL}, Taixi mine` },
  ],
  'jiang-po-ni': [{ id: 16, chinese: '降坡红泥', english: 'Red clay from the lowered slope', from: 'Baoshan mine' }],
  'hei-ni': [{ id: 2, chinese: '乌泥', english: 'The museum’s black clay, which fires brown', from: 'Tuanshan mine' }],
  'tian-qing-ni': [{ id: 15, chinese: '天青泥', english: 'Tianqing', from: 'The Great Pool' }],
  'li-pi-ni': [{ id: 22, chinese: '梨皮泥', english: 'Pear skin clay', from: 'The Great Pool' }],
  'shi-huang': [{ id: 5, chinese: '石黄', english: 'Stone yellow', from: HILL }],
  'mo-lu-ni': [
    { id: 26, chinese: '墨绿泥', english: 'Dark green clay', from: 'Baoshan mine' },
    { id: 25, chinese: '墨绿泥', english: 'Dark green clay', from: `${HILL}, Taixi mine` },
  ],
  'wu-se-tu': [{ id: 3, chinese: '五彩', english: 'Many-colored', from: 'Hufu mine' }],
  'qing-hui-ni': [{ id: 12, chinese: '青灰紫泥', english: 'Blue-grey purple clay', from: 'The Great Pool' }],
};
export const museumClays = (clay: string): MuseumClay[] => MUSEUM[clay] ?? [];
/** The pictures keep their names when they are made again, so this moves on and a returning reader sees the new ones. */
const MUSEUM_CUT = '?v=2';
export const museumRock = (id: number) => `${DIR}/museum/${id}-rock.webp${MUSEUM_CUT}`;
export const museumFired = (id: number) => `${DIR}/museum/${id}-fired.webp${MUSEUM_CUT}`;
/** The fired picture for a small card. */
export const museumCard = (piece: MuseumClay) => (piece.close ? `${DIR}/museum/${piece.id}-close.webp${MUSEUM_CUT}` : museumFired(piece.id));

// ─── What could my pot be? ───────────────────────────────────────────────────

export const POT_COLORS = [
  { id: 'yellow', name: 'Yellow', picture: claySurface('duan-ni') },
  { id: 'red', name: 'Red', picture: claySurface('zhu-ni') },
  { id: 'purple', name: 'Purple', picture: claySurface('zi-ni') },
  { id: 'brown', name: 'Brown', picture: claySurface('tiao-sha') },
  { id: 'black', name: 'Black', picture: claySurface('wu-hui') },
  { id: 'green', name: 'Green', picture: claySurface('mo-lu-ni', 'Republic green') },
] as const;
export const POT_FEELS = [
  { id: 'smooth', name: 'Smooth and tight', picture: claySurface('hong-ni', 'Small red clay') },
  { id: 'sand', name: 'Fine sand', picture: `${DIR}/${YIXING_WHEEL.map(slice => slice.clay).lastIndexOf('jiang-po-ni')}.webp` },
  { id: 'rough', name: 'Rough grains', picture: claySurface('duan-ni', 'Old duanni') },
] as const;
export type PotColor = (typeof POT_COLORS)[number]['id'];
export type PotFeel = (typeof POT_FEELS)[number]['id'];
export type Nearness = 'Closest' | 'Close' | 'Less likely';

interface Clue { looks: string; check: string; surface?: string }
const CLUES: Record<string, Clue> = {
  'zhu-ni': { looks: 'Orange-red, tight and silky.', check: 'Tap the lid. People listen for a high, clear ring, though a ring can be faked.' },
  'hong-ni': { looks: 'Bright red with some orange, from the same family as Zhu Ni.', check: 'Feel for grain. It is often a little sandier than Zhu Ni.' },
  'da-hong-pao': { looks: 'A deep, calm red. It may not be one clay at all.', check: 'Look hard at the color. A hard, flat red can mean iron powder was mixed in.' },
  'jiang-po-ni': { looks: 'Orange-red, with small yellow and gold grains all through it.', check: 'Look for the yellow grains. A plain red without them is more likely Hong Ni.' },
  'hong-pi-long': { looks: 'A sandy red-brown with some life in it.', check: 'Feel the skin. It is coarser and more open than Hong Ni.' },
  'tiao-sha': { looks: 'Any clay with fired grains mixed back in.', check: 'Run a finger over it. The grains sit in the wall as if they grew there.' },
  'zi-ni': { looks: 'Dry, fine-grained purple-brown. The everyday Yixing clay.', check: 'Turn it in the light. The tiny glints are mica, and they are natural.' },
  'di-cao-qing': { looks: 'Purple, puckered like the skin of a pear.', check: 'Look inside the lid, where the potter smooths it least. The color alone tells you nothing.' },
  'qing-shui-ni': { looks: 'A plain, even red-purple with nothing sparkling in it.', check: 'Your eye can’t settle this one. The name promises one rock with nothing added.' },
  'pin-zi': { looks: 'Dark, even purple with fine black dots.', check: 'Look for the dots. They come from manganese, stirred in at the factory.' },
  'zi-qie-ni': { looks: 'A clean violet, where most purple clay leans brown.', check: 'Look for black dots. If it has them, it is closer to Pin Zi.' },
  'tian-qing-ni': { looks: 'A dark liver brown, close to black.', check: 'Ask how old it is. New pots carry this name, and nobody can show where their clay came from.' },
  'hei-xing-tu': { looks: 'Brown, with fine black points close together.', check: 'Ask when it was made. Pin Zi, the factory’s blend, has carried this name since the 1980s.' },
  'wu-se-tu': { looks: 'Grains of several colors at once, on a coarse surface.', check: 'Look at how the colors are spread. In the natural rock they are uneven.' },
  'hei-ni': { looks: 'Flat, even black. Nearly always manganese mixed into purple clay.', check: 'Look for grey and blue moving in the black. That points to Wu Hui, blackened in the fire.' },
  'wu-hui': { looks: 'Soft, uneven black, with grey and blue in it.', check: 'Hold a magnet to it. A magnet sticks to this one.' },
  'qing-hui-ni': { looks: 'Dark purple-grey, with hard grains set close together.', check: 'Feel the grains. Collectors call it shark skin.' },
  'duan-ni': { looks: 'Soft, grainy yellow that shifts a little from place to place.', check: 'Look for one flat yellow all over. That points to dye.' },
  'ben-shan-lu-ni': { looks: 'Cream to soft goose yellow, fine and quiet.', check: 'Don’t trust the name alone. Yellow Duan Ni is often sold as this.' },
  'zhi-ma-duan': { looks: 'Pale, with many small dark grains standing out sharply.', check: 'Look at the spots. Large, plain purple ones mean two clays were stirred together.' },
  'mo-lu-ni': { looks: 'A dark green rock that fires pale yellow.', check: 'Ask what the name means here. Most pots called this are green, and that is a different thing.' },
  'dou-bi-ni': { looks: 'A quiet blue-green that seems to come from inside the clay.', check: 'Look for a bright green. Those pots have been colored.' },
};
/** Some clays fire to several colors, so what to look for changes with the color of the pot. */
const CLUES_BY_COLOR: Partial<Record<PotColor, Record<string, Clue>>> = {
  green: {
    'mo-lu-ni': { looks: 'Dark green pots from between the wars carry this name. Their green came from cobalt.', check: 'Touch it. An old one feels dry, and a fake can feel oily and too smooth.', surface: 'Republic green' },
    'duan-ni': { looks: 'One kind, called qing duan, is blue-grey.', check: 'Look for a quiet grey in the green. A strong green has usually been colored.', surface: 'Qing duan' },
  },
};

const FOUND: Record<PotColor, Record<PotFeel, [string, Nearness][]>> = {
  yellow: {
    smooth: [['ben-shan-lu-ni', 'Closest'], ['duan-ni', 'Close'], ['mo-lu-ni', 'Less likely']],
    sand: [['duan-ni', 'Closest'], ['zhi-ma-duan', 'Close'], ['ben-shan-lu-ni', 'Less likely']],
    rough: [['duan-ni', 'Closest'], ['tiao-sha', 'Close'], ['zhi-ma-duan', 'Less likely']],
  },
  red: {
    smooth: [['zhu-ni', 'Closest'], ['hong-ni', 'Close'], ['da-hong-pao', 'Less likely']],
    sand: [['hong-ni', 'Closest'], ['jiang-po-ni', 'Close'], ['hong-pi-long', 'Less likely']],
    rough: [['tiao-sha', 'Closest'], ['hong-pi-long', 'Close'], ['jiang-po-ni', 'Less likely']],
  },
  purple: {
    smooth: [['qing-shui-ni', 'Closest'], ['pin-zi', 'Close'], ['zi-qie-ni', 'Less likely']],
    sand: [['zi-ni', 'Closest'], ['di-cao-qing', 'Close'], ['qing-shui-ni', 'Less likely']],
    rough: [['tiao-sha', 'Closest'], ['zi-ni', 'Close'], ['qing-hui-ni', 'Less likely']],
  },
  brown: {
    smooth: [['pin-zi', 'Close'], ['zi-ni', 'Close'], ['tian-qing-ni', 'Less likely']],
    sand: [['zi-ni', 'Closest'], ['hong-pi-long', 'Close'], ['hei-xing-tu', 'Less likely']],
    rough: [['tiao-sha', 'Closest'], ['hong-pi-long', 'Close'], ['wu-se-tu', 'Less likely']],
  },
  black: {
    smooth: [['hei-ni', 'Closest'], ['wu-hui', 'Close'], ['tian-qing-ni', 'Less likely']],
    sand: [['hei-ni', 'Close'], ['wu-hui', 'Close'], ['tian-qing-ni', 'Less likely']],
    rough: [['tiao-sha', 'Close'], ['hei-ni', 'Less likely'], ['qing-hui-ni', 'Less likely']],
  },
  green: {
    smooth: [['mo-lu-ni', 'Close'], ['duan-ni', 'Less likely'], ['dou-bi-ni', 'Less likely']],
    sand: [['mo-lu-ni', 'Close'], ['duan-ni', 'Close'], ['dou-bi-ni', 'Less likely']],
    rough: [['duan-ni', 'Close'], ['dou-bi-ni', 'Less likely']],
  },
};

export interface FoundClay { clay: string; nearness?: Nearness; looks: string; check: string; picture?: string }
/** Up to three clays, nearest first. With a color and no touch yet they carry no nearness. */
export function couldBe(color: string, feel: string): FoundClay[] {
  const row = POT_COLORS.some(entry => entry.id === color) ? FOUND[color as PotColor] : undefined;
  if (!row) return [];
  const list: [string, Nearness | undefined][] = (POT_FEELS.some(entry => entry.id === feel) ? row[feel as PotFeel] : undefined)
    ?? [...new Set([0, 1, 2].flatMap(rank => [row.sand, row.smooth, row.rough].flatMap(near => near[rank]?.[0] ?? [])))].slice(0, 3).map(clay => [clay, undefined]);
  return list.map(([clay, nearness]) => {
    const { surface, ...clue } = CLUES_BY_COLOR[color as PotColor]?.[clay] ?? CLUES[clay];
    // The museum's own fired piece where it shows the color asked for; its black rock fires brown.
    const [piece] = surface || clay === 'hei-ni' ? [] : museumClays(clay);
    return { clay, nearness, ...clue, picture: piece ? museumCard(piece) : claySurface(clay, surface) };
  });
}

// ─── Start with these five ───────────────────────────────────────────────────

export const FIRST_FIVE = [
  { clay: 'zi-ni', color: 'Purple', words: 'Fine sand you can see and feel. People use it for dark and roasted tea.' },
  { clay: 'hong-ni', color: 'Red', words: 'Bright, with a little orange in it. Light Tie Guan Yin came first in it in one study.' },
  { clay: 'zhu-ni', color: 'Vermilion', words: 'Yellow in the ground, red from the fire. Tight and silky.' },
  { clay: 'duan-ni', color: 'Yellow', words: 'Pale and grainy. People pour green and white tea in it.' },
  { clay: 'ben-shan-lu-ni', color: 'Green in the rock', words: 'It usually fires cream or pale yellow. There is almost no iron in it to turn it red.' },
];

// ─── Two side by side ────────────────────────────────────────────────────────

export interface ClayPair { a: string; b: string; title: string; look: string; rows: [string, string, string][] }
export const CLAY_PAIRS: ClayPair[] = [
  { a: 'zhu-ni', b: 'hong-ni', title: 'Two reds', look: 'The grain. Hong Ni is often a little sandier.', rows: [
    ['In the ground', 'A yellow lump', 'A brick red or rusty yellow rock'],
    ['After the fire', 'Orange-red to vermilion', 'Bright red with a little orange'],
    ['Up close', 'Tight and silky, few grains', 'Smooth to the eye, often a little sandier'],
    ['Size of pot', 'Mostly small', 'Can be bigger'],
    ['With tea', 'By tradition, Dancong and rock tea', 'Light Tie Guan Yin, which came first in one study'],
  ] },
  { a: 'zi-ni', b: 'di-cao-qing', title: 'Two purples', look: 'The skin inside the lid. Di Cao Qing is puckered like a pear.', rows: [
    ['In the ground', 'A purple-brown rock', 'The same rock from the bottom of the seam, with round green spots'],
    ['After the fire', 'Purple-brown', 'Usually further toward purple, with pale specks. The museum’s piece is red-brown'],
    ['Up close', 'Dry and fine-grained, with tiny glints', 'Puckered, like the skin of a pear'],
    ['Iron in it', '5 to 9 parts in 100', '10 to 12 parts in 100'],
    ['The name', 'The everyday word for Yixing clay', 'Put on almost any clean purple, because it fetches more'],
  ] },
  { a: 'duan-ni', b: 'ben-shan-lu-ni', title: 'Two yellows', look: 'How even it is. Duan Ni shifts from place to place and shows darker grains.', rows: [
    ['In the ground', 'Green and purple clay grown together', 'A pale grey-green rock'],
    ['After the fire', 'Cream, honey, then bronze as the heat goes up', 'Cream to soft goose yellow'],
    ['Up close', 'Soft and grainy', 'Fine and quiet'],
    ['The name', 'The museum uses it for rocks from chalk white to nearly black', 'Often put on yellow Duan Ni'],
  ] },
  { a: 'hei-ni', b: 'wu-hui', title: 'Two blacks', look: 'Hold a magnet to it. It sticks to Wu Hui.', rows: [
    ['What makes it black', 'Manganese, nearly always mixed in by hand', 'A second fire without air'],
    ['Up close', 'Flat and even', 'Uneven, with grey and blue in it'],
    ['Broken open', 'Black all the way through', 'It can still be red inside'],
  ] },
  { a: 'hong-pi-long', b: 'hong-ni', title: 'Red-brown and red', look: 'The skin. Hong Pi Long is coarser and more open.', rows: [
    ['In the ground', 'A purple-brown rock', 'A brick red or rusty yellow rock'],
    ['After the fire', 'Orange-red, brick, then dark brown-red as it gets hotter', 'Bright red with a little orange'],
    ['Up close', 'Sandy and open', 'Smooth and dense'],
    ['What people call it', 'Most clay writers count it as purple', 'Red clay'],
  ] },
  { a: 'pin-zi', b: 'zi-qie-ni', title: 'Dark purple and violet', look: 'Black dots. Pin Zi has them and Zi Qie Ni doesn’t.', rows: [
    ['Where it comes from', 'Blended at the factory, with manganese', 'Nobody has shown'],
    ['After the fire', 'Dark, even purple', 'A clean violet'],
    ['Up close', 'Smooth, with tiny black dots', 'Smooth, without dots'],
  ] },
  { a: 'tian-qing-ni', b: 'qing-hui-ni', title: 'Two from the flooded pit', look: 'Hard grains you can feel. They point to Qing Hui Ni, though many think the two are one clay.', rows: [
    ['In the ground', 'A dark purple rock', 'A dark grey-purple rock from the same pit'],
    ['After the fire', 'Dark liver, close to black', 'Deep brown-grey'],
    ['The name', 'What scholars wrote, by one account', 'What potters said, by the same account'],
  ] },
];
export const pairKey = (pair: ClayPair) => `${pair.a}~${pair.b}`;
/** The pairs a clay stands in, for its own page. */
export const pairsWith = (clay: string) => CLAY_PAIRS.filter(pair => pair.a === clay || pair.b === clay);
