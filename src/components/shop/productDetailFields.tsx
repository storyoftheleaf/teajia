import { getTeaColor } from '../../designTokens';
import type { InventoryItem } from '../../types';
import { mediaUrl } from '../../lib/mediaUrl';
import { shopLeafPhoto } from '../../lib/photoPlaces';
import type { ShareCard } from '../shared/CardShare';
import { plantPageHref } from '../../lib/plantFacts';
import { pieceWeightWords } from '../../lib/oldPressedTea';
import { stockClayReading, yixingTeapotClay, type YixingTeapotClay } from '../../wisdom/teawareClay';
import { resolveLineage, resolveRecord } from '../../wisdom/productIdentity';
import { reviewedLotProse } from '../../wisdom/reference/namedTeaLots';
import { passageAnchorId } from '../../wisdom/reference/listingPassages';
import type { ListingPassage } from '../../wisdom/reference/claims';
import { findProductOriginReference } from '../../wisdom/reference/catalogue';
import type { TeaReferenceCatalogue } from '../../wisdom/reference/types';
import { countryForRegion, regionAncestors, regionElevationPresentation } from '../../wisdom/regions';
import { namePagesFor, teaPlacement, typesOfClass, type PlacementPage } from '../../wisdom/reference/teaPlacement';
import { matchCultivar } from '../../wisdom/cultivars';
import { ladderOfNeed } from '../../wisdom/reference/ladders';
import { GENERATED_TEA_REFERENCE_PAGES } from '../../wisdom/reference/wisdomData';
import { nameWordKind } from '../../wisdom/reference/nameWordKind';
import { normalizeTeaForm, normalizeTeaType, TEA_TYPES } from '../../wisdom/vocabulary';
import type { Fact } from '../wisdom/FactGrid';
import { recordFacts } from '../wisdom/TeaReference';

/**
 * A tea of its own kind (Ya Bao) is named as that kind, never by the shelf it sits on
 * ("White"): teaPlacement.ts. Undefined for every other tea.
 */
export function ownKindLabel(item: Pick<InventoryItem, 'category' | 'name' | 'variant' | 'chineseName' | 'type'>): string | undefined {
  if (item.category !== 'tea') return undefined;
  return teaPlacement([item.variant || item.name, item.chineseName], normalizeTeaType(item.type) ?? undefined).ownClass?.label;
}

export function productIdentity(item: InventoryItem) {
  const ownKind = ownKindLabel(item);
  return {
    item,
    productName: item.variant || item.name,
    givenName: item.variant !== item.name ? item.name : '',
    teaType: item.type,
    typeLabel: item.category === 'ware' ? item.type : ownKind,
    /** True when the shelf type is not what the tea is, so nothing says "Other white" of it. */
    ownKind: Boolean(ownKind),
    chineseCharacters: (item.chineseName ?? '').replace(/[0-9A-Za-z\s]/g, ''),
    typeColor: getTeaColor(item.type),
  };
}

/** The card a tea or a piece of teaware is shared with: its leaf photo (never the
 *  cup when a leaf shot exists, Adrian 2026-12-20), and its framed name as the page opens. */
export function productShareCard(item: InventoryItem): ShareCard {
  const { chineseCharacters, typeLabel, teaType } = productIdentity(item);
  const kind = typeLabel || teaType || undefined;
  const subtitle = [chineseCharacters, kind, item.year].filter(Boolean).join(' · ');
  const photo = shopLeafPhoto(item.image, item.additionalImages) ?? item.image;
  return {
    title: item.name,
    subtitle: subtitle || undefined,
    image: mediaUrl(photo) || undefined,
    kicker: 'Teajia · Shop',
    slug: item.slug || item.id,
    plate: {
      kind,
      pinyin: item.variant && item.variant !== item.name ? item.variant : undefined,
      chinese: chineseCharacters || undefined,
      year: item.year || undefined,
    },
  };
}

export function productGallery(item: InventoryItem, surface: 'card' | 'page') {
  const images = [item.image, ...(item.additionalImages ?? [])].filter(Boolean);
  const ware = item.category === 'ware';
  return {
    itemName: item.name,
    allImages: surface === 'card' ? images.slice(0, 3) : ware ? images.slice(0, 4) : images,
    squarePage: !ware,
    featured: surface === 'page' && ware,
  };
}

export function teaRegionFields(item: InventoryItem) {
  const region = item.category === 'tea' ? resolveLineage(item).region : null;
  const scoped = regionElevationPresentation(region);
  const elevation = scoped && {
    ...scoped,
    label: region?.elevation?.scope === 'tea_growing' ? 'Elevation' : scoped.label,
  };
  return { region, elevation };
}

export function teaFacts(item: InventoryItem, catalogue: TeaReferenceCatalogue | null,
  { region }: ReturnType<typeof teaRegionFields>, store: string | null,
  wisdom?: { passages: readonly ListingPassage[]; grade?: string; namedTeaId?: string; search: string }): Fact[] {
  const linkFor = (field: ListingPassage['gridField']) => {
    const passage = wisdom?.passages.find(entry => entry.gridField === field);
    return passage ? (wisdom?.search ?? '') + '#' + passageAnchorId(passage.claim.claimId) : undefined;
  };
  const typeLink = linkFor('type');
  const gradeLink = linkFor('grade');
  const recordedType = normalizeTeaType(item.type);
  const typeReference = recordedType && catalogue?.types.find(type => normalizeTeaType(type.id) === recordedType);
  const family = typeReference && catalogue?.families.find(entry => entry.id === typeReference.familyId);
  const named = wisdom?.namedTeaId && catalogue?.pages.find(page => page.kind === 'named_tea' && page.id === wisdom.namedTeaId);
  const regionName = region?.province || region?.name;
  const reference = findProductOriginReference(catalogue, item.id, item.origin);
  // Where the tea sits, from its name (teaPlacement.ts): Ya Bao is its own kind, whatever shelf it is on.
  const names = [item.variant || item.name, item.chineseName];
  const placement = teaPlacement(names, recordedType ?? undefined);
  const own = placement.ownClass;
  const kindPage = teaKindPage(item);
  // Every word in the name with a Wisdom page (a grade, a picking word, a named tea) gets its row and link.
  const nameWords = namePagesFor(names, GENERATED_TEA_REFERENCE_PAGES)
    .filter(page => page.kind === 'leaf_grade' && page.id !== own?.id && page.id !== wisdom?.grade);
  const wordRoute = (page: { id: string }) => `/wisdom/grade/${encodeURIComponent(page.id)}`;
  return [
    { label: 'Vintage', value: known(item.year) },
    ...(own ? [{ label: 'Kind', value: own.label, to: wordRoute(own) }]
      : family && !placement.conflict ? [{ label: 'Tea family', value: family.name, to: '/wisdom/family/' + encodeURIComponent(family.id) }] : []),
    // Type goes when it only repeats the family, as Oolong under Oolong (wulong) (Adrian, 2026-12-11).
    ...(!own && !(family && !placement.conflict && sameName(family.name, known(item.type)))
      ? [{ label: 'Type', value: known(item.type), to: typeLink }] : []),
    // A kind the name gives below the record's type: "Dancong" on an Oolong is Phoenix Dancong.
    ...(!own && kindPage && !placement.conflict ? [{ label: 'Kind', value: kindNameBeside(kindPage, teaPlace(item)), to: '/wisdom/type/' + encodeURIComponent(kindPage.id) }] : []),
    ...(gradeLink && wisdom?.grade ? [{
      label: 'Grade', value: wisdom.grade.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' '), to: gradeLink,
    }] : []),
    ...nameWords.map(page => ({ label: 'In the name', value: page.label, to: wordRoute(page) })),
    reference ? {
      label: 'Region', value: reference.name, to: `/wisdom/region/${reference.id}`,
      state: { fromProduct: { id: item.id, slug: item.slug, name: item.variant || item.name, store, originId: reference.id } },
    } : { label: 'Region', value: regionName && regionName !== item.origin ? regionName : '' },
    { label: 'Location', value: known(item.origin), to: linkFor('location') },
    // Each word of the cultivar line opens its own Wisdom record when there is one.
    ...cultivarFacts(item),
    { label: 'Form', value: known(item.form) },
    { label: 'Piece', value: pieceLabel(item) },
    // Who made it (a known maker from the Wisdom base's own list, as the pop-up card shows;
    // Adrian 2026-12-16 picked 4C), the mark and the style, each opening its Wisdom page.
    ...recordFacts(resolveRecord(item)).filter(fact => fact.label !== 'Given name'),
    ...(named ? [{ label: 'Named tea', value: named.label, to: '/wisdom/named/' + encodeURIComponent(named.id) }] : []),
  ];
}

/** "Jilong Kan, Zhi Lan Xiang aroma type": one fact per word, linked where Wisdom holds it. */
function cultivarFacts(item: InventoryItem): Fact[] {
  const words = nameWords(item);
  if (!words.some(word => word.cultivar)) return [{ label: 'Leaf cultivar', value: known(item.cultivar ?? '') }];
  return words.map(word => ({ label: word.role === 'aroma type' ? 'Aroma type' : 'Leaf cultivar', value: word.cultivar?.name ?? word.name,
    to: word.cultivar ? '/wisdom/cultivar/' + encodeURIComponent(word.cultivar.id) : undefined }));
}

/** "Oolong (wulong)" and "Oolong" name the same thing. */
function sameName(family: string, type: string) {
  const plain = (text: string) => text.replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase();
  return Boolean(type) && plain(family) === plain(type);
}

/** "150 g cake": the weight of one piece, when the tea is pressed or packed in pieces. */
function pieceLabel(item: InventoryItem): string {
  const grams = item.pieceWeightG;
  if (typeof grams !== 'number' || !Number.isFinite(grams) || grams <= 0) return '';
  const form = normalizeTeaForm(item.form);
  const noun = form && form !== 'Loose' && form !== 'Rolled' ? form.toLowerCase() : 'piece';
  return `${pieceWeightWords(item, grams)} ${noun}`;
}

function known(value: string | undefined) {
  const text = typeof value === 'string' ? value.trim() : '';
  return /^(unknown|not recorded|n\/a)$/i.test(text) ? '' : text;
}

export function teawareFacts(item: InventoryItem): Fact[] {
  const details = item.teawareDetails;
  const age = known(details?.age_estimate) || known(item.year);
  const basis = known(details?.dating_basis);
  const capacity = item.capacityMl;
  return [
    { label: 'Form', value: known(item.form) },
    { label: 'Capacity', value: typeof capacity === 'number' && Number.isFinite(capacity) && capacity > 0 ? `Approx. ${capacity} ml` : '' },
    { label: 'Condition', value: known(details?.condition) },
    { label: 'Material', value: known(item.material) },
    { label: 'Clay type', value: known(details?.clay_type) },
    { label: 'Construction', value: known(details?.construction) },
    { label: 'Maker', value: known(details?.maker) },
    { label: 'Mark', value: known(details?.mark) },
    { label: 'Date', value: age, content: age && basis ? <>{age}<small className="block text-tea-text-sec">{basis}</small></> : undefined },
    { label: 'Made in', value: known(item.origin) },
    { label: 'Use history', value: known(details?.use_history) },
    { label: 'Acquired in', value: known(details?.acquired_in) },
    { label: 'Acquired from', value: known(details?.acquired_from) },
    { label: 'Acquired when', value: known(details?.acquired_when) },
  ];
}

interface ReadingSection {
  label: string;
  paragraphs?: string[];
  links?: { name: string; href?: string }[];
}

export interface ProductReading {
  label: string;
  teaser?: string;
  introduction?: string;
  clay?: ReadingSection;
  /** A Yixing teapot's clay, drawn as the wheel (YixingClayPanel) in place of the clay section. */
  yixing?: YixingTeapotClay;
  sections: ReadingSection[];
}

function passage(label: string, ...text: (string | undefined)[]): ReadingSection {
  return { label, paragraphs: text.map(s => s?.trim() || '').filter(Boolean) };
}

// Move a short authored opening intact. Long or formatted prose stays in the reading.
function listingOpening(item: InventoryItem, fallback: string, teaser = '') {
  const description = known(item.description);
  const [first, ...rest] = description.split(/\n\s*\n/);
  const matchesPlaque = (text: string) => [item.name, item.variant, item.chineseName, item.type]
    .some(label => label?.trim().toLowerCase() === text.replace(/[.!。]$/, '').trim().toLowerCase());
  const opening = teaser && !matchesPlaque(teaser) ? teaser
    : first && first.length <= 200 && !first.includes('\n') && !first.startsWith('#') && !matchesPlaque(first) ? first : fallback;
  return {
    introduction: opening || undefined,
    remaining: first === opening || matchesPlaque(first) ? rest.join('\n\n').trim() : description,
  };
}

/**
 * The box line on a tea's page (Adrian, 2026-12-15): the most defining fact
 * first (the tree it was picked from), then wider: the kind, the family and
 * where it grew, and last the scent its aroma type names, a descriptor. Built from the records, never the description, so it does
 * not repeat About this tea or carry a claim only the lot paragraph can make.
 * A name word with no Wisdom record is left unexplained here and shows up on
 * the research list (needs.mjs) instead of being guessed.
 */
export function teaIntroduction(item: InventoryItem) {
  const form = normalizeTeaForm(item.form);
  const pieces: Record<string, string> = { Cake: 'cake', Brick: 'brick', Tuo: 'tuo', Ball: 'ball' };
  const place = teaPlace(item);
  const kind = teaKindPage(item);
  const { strain, aroma } = plantWords(item);
  // A scent the name gives with its own Wisdom page (蔘香, ginseng aroma) closes the line like an aroma type.
  const nameScent = aroma ? undefined : namePages(item).find(isScentPage);
  // Without a place, a scent or a plant fact the line would only repeat the Format row ("A tea cake."), so it is left out.
  if (!place && !aroma && !nameScent && !strain && !plantClause(item)) return '';
  const bare = (text: string) => text.replace(/\s*\(.*?\)/g, '').trim();
  const kindName = kind ? (place ? kindNameBeside(kind, place) : kind.label.replace(/\s*\(.*?\)/g, '').trim()) : known(item.type);
  const pages = GENERATED_TEA_REFERENCE_PAGES as readonly PlacementPage[];
  const type = normalizeTeaType(item.type);
  const typePage = kind ?? pages.find(page => page.kind === 'tea_type' && type && page.id === type.toLowerCase());
  const familyLabel = typePage?.parentId && pages.find(page => page.id === typePage.parentId)?.label;
  const plain = (text: string) => bare(text).toLowerCase().replace(/[’']/g, '');
  // "an oolong", "a pu’er", "a red tea": the family in a few words, when the kind's name does not say it.
  const family = familyLabel && (/^(oolong|pu.?er)$/i.test(bare(familyLabel)) ? bare(familyLabel).toLowerCase() : `${bare(familyLabel).toLowerCase().replace(/\s+tea$/, '')} tea`);
  const noun = form ? pieces[form] : undefined;
  // "Shou, a pu’er cake", "Phoenix Dancong, an oolong", "Sheng Puer, a tea cake".
  const said = family && familyLabel && !plain(kindName).includes(plain(familyLabel)) ? [family, noun].filter(Boolean).join(' ')
    : noun ? (noun === 'tuo' ? 'tuo' : `tea ${noun}`) : '';
  const article = (words: string) => (/^[aeiou]/i.test(words) ? 'an' : 'a');
  const from = place ? ` from ${place}` : '';
  const opening = kindName ? `${kindName}${said ? `, ${article(said)} ${said}` : ''}${from}`
    : `${noun ? `A ${noun === 'tuo' ? 'tuo' : `tea ${noun}`}` : place ? 'This tea comes' : 'A tea'}${from}`;
  // The most defining fact first, then wider (Adrian, 2026-12-15): the tree,
  // its strain and aroma type, then the kind, the family and the place.
  // The aroma type is a descriptor of the scent, not a rung (Adrian, 2026-12-15):
  // the scent comes from the strain, the slope and the making, so it closes the line.
  // Some Wisdom labels already name the scent ("Ginseng aroma"), others just the note ("Sticky rice").
  const note = aroma || nameScent?.label.toLowerCase();
  const scent = note ? `, with ${article(note)} ${note}${SCENT_SUFFIX.test(note) ? '' : ' scent'}` : '';
  if (item.plantKind === 'mother_tree' && strain) {
    // The tree's age is the figure beside the year, so the line never says it twice.
    return `Picked from the ${strain} mother tree itself: ${opening}${scent}.`;
  }
  const plant = plantClause(item);
  const lead = plant ? `${plant[0].toUpperCase()}${plant.slice(1)}: ${opening}` : opening;
  // With no place to close the opening, the scent closes it: "Shou Puer, with a Shen Xiang (ginseng) scent."
  if (nameScent) return [`${lead}${scent}.`, nameWordsSentence(strain, '')].filter(Boolean).join(' ');
  if (!place && aroma) return [`${lead}${scent}.`, nameWordsSentence(strain, '')].filter(Boolean).join(' ');
  return [`${lead}.`, nameWordsSentence(strain, aroma)].filter(Boolean).join(' ');
}

/** A word the place already says is not said twice: Phoenix Dancong from Phoenix Mountain reads "Dancong". */
function kindNameBeside(kind: PlacementPage, place: string) {
  const placeWords = new Set(place.toLowerCase().split(/[^a-z’']+/));
  const words = kind.label.replace(/\s*\(.*?\)/g, '').trim().split(' ');
  while (words.length > 1 && placeWords.has(words[0].toLowerCase())) words.shift();
  return words.join(' ');
}

/** The Wisdom type page the tea's own names place it under: "Dancong" in the name is Phoenix Dancong. */
function teaKindPage(item: InventoryItem): PlacementPage | undefined {
  const pages = GENERATED_TEA_REFERENCE_PAGES as readonly PlacementPage[];
  const type = normalizeTeaType(item.type);
  // Sheng and Shou are record types themselves: the record already says them.
  const belowType = (page: PlacementPage) => normalizeTeaType(page.id)?.toLowerCase() !== page.id;
  const names = [item.variant, item.name, item.chineseName, item.type].map(name => name ?? '').join(' ').toLowerCase();
  return pages.find(page => page.kind === 'tea_type' && page.parentId && belowType(page)
    && (!type || typesOfClass(page.parentId, pages).includes(type))
    && [page.id.replace(/-/g, ' '), page.nativeName].some(word => word && new RegExp(`(^|[^a-z])${word.toLowerCase()}($|[^a-z])`).test(names)));
}

/** "Phoenix Mountain in Chaozhou": the origin without its country. */
function teaPlace(item: InventoryItem) {
  const parts = known(item.origin).split(',').map(part => part.trim()).filter(Boolean);
  if (parts.length > 1 && countryForRegion(parts[parts.length - 1])?.toLowerCase() === parts[parts.length - 1].toLowerCase()) parts.pop();
  if (parts.length < 2) return parts[0] ?? '';
  const joiner = /^(in|on|at|near|along|by|between|above|below|outside|within)\s/i.test(parts[1]) ? ' ' : ' in ';
  return parts[0] + joiner + parts.slice(1).join(', ');
}

/**
 * The plant's names on the cultivar line, each with its meaning: the strain
 * ("Jilong Kan (chicken coop)") and the aroma type it belongs to ("Zhi Lan
 * Xiang (orchid fragrance)"). Only words the Wisdom Base holds.
 */
function plantWords(item: InventoryItem) {
  const said = nameWords(item).filter(word => word.cultivar);
  const named = (word?: typeof said[number]) => word
    ? `${word.cultivar!.name}${word.cultivar!.meaning ? ` (${word.cultivar!.meaning.toLowerCase()})` : ''}` : '';
  return { strain: named(said.find(word => word.role !== 'aroma type')), aroma: named(said.find(word => word.role === 'aroma type')) };
}

/** "Its strain is Jilong Kan (chicken coop), with a Zhi Lan Xiang (orchid fragrance) scent." */
function nameWordsSentence(strain: string, aroma: string) {
  if (strain) return `Its strain is ${strain}${aroma ? `, with a ${aroma} scent` : ''}.`;
  return aroma ? `It has a ${aroma} scent.` : '';
}

/** The cultivar line split into its words: "Zhi Lan Xiang aroma type" is Zhi Lan Xiang, an aroma type. */
export function nameWords(item: Pick<InventoryItem, 'cultivar'>) {
  return known(item.cultivar ?? '').split(/,(?![^(]*\))/).map(part => part.replace(/\s*[(（][^)）]*[)）]/g, '').trim()).filter(Boolean)
    .map(part => {
      const role = part.match(/\s+(aroma type|cultivar|strain|line)$/i)?.[1].toLowerCase() ?? 'cultivar';
      const name = part.replace(/\s+(aroma type|cultivar|strain|line)$/i, '').trim();
      return { name, role, cultivar: matchCultivar(name) };
    });
}

/**
 * The plant, said plainly as fact: we trust the grower (Adrian, 2026-12-15).
 * Its age is the box's second figure (plantFigure), so the line leaves it out.
 */
function plantClause(item: Pick<InventoryItem, 'plantKind'>) {
  switch (item.plantKind) {
    case 'mother_tree': return 'picked from a mother tree';
    case 'single_bush': return 'picked from a single old bush';
    case 'old_tree': return 'picked from old trees (gushu)';
    case 'wild': return 'harvested from wild trees';
    default: return '';
  }
}

/** The words the line uses for the plant, which link to its Wisdom page (plantClause). */
const PLANT_LINE_WORDS: Record<string, string> = {
  mother_tree: 'mother tree', single_bush: 'single old bush', old_tree: 'old trees', wild: 'wild trees',
};

/** A figure in the box: big value, small words under it, and the Wisdom page it opens. */
export interface TeaFigure { value: string; label: string; to?: string; words?: string; rung: FigureRung }

/**
 * The second figure beside the year: what makes this tea special, picked from a
 * fixed ladder (Adrian, 2026-12-16: "Is there a taxonomy for the highest to the
 * lowest of what's important... so you know how to pull from it?"). The first
 * rung the records hold wins. Rarest first: one named plant, then old or wild
 * trees, then the aroma the name itself gives (ginseng, orchid), then the
 * strain, then a grade word, then a pressed piece. Loose leaf is never a figure.
 * The ladder in words: docs/TEA_LADDERS.md, "The second figure".
 */
export const FIGURE_RUNGS = ['one plant', 'old trees', 'aroma', 'strain', 'grade', 'piece'] as const;
export type FigureRung = typeof FIGURE_RUNGS[number];

export function definingFigure(item: Pick<InventoryItem, 'plantKind' | 'plantAgeYears' | 'cultivar' | 'name' | 'variant' | 'chineseName' | 'form' | 'pieceWeightG'> & Partial<Pick<InventoryItem, 'id'>>): TeaFigure | undefined {
  return plantFigure(item) ?? aromaFigure(item) ?? strainFigure(item) ?? gradeFigure(item) ?? pieceFigure(item);
}

/** The name-word pages (grades, picking words, scents) a tea's own names carry. */
function namePages(item: Pick<InventoryItem, 'name' | 'variant' | 'chineseName'>) {
  return namePagesFor([item.variant || item.name, item.chineseName], GENERATED_TEA_REFERENCE_PAGES)
    .filter(page => page.kind === 'leaf_grade');
}
const isScentPage = (page: { id: string }) => ladderOfNeed({ kind: 'grade', pageId: page.id }) === 'flavor';
const SCENT_SUFFIX = /\s+(aroma|scent|fragrance)$/i;

/** "Both the figure and the plant's words in the line open the plant's own Wisdom page" (Adrian, 2026-12-16). */
export function plantFigure(item: Pick<InventoryItem, 'plantKind' | 'plantAgeYears'>): TeaFigure | undefined {
  const age = item.plantAgeYears ? String(item.plantAgeYears) : '';
  const page = { to: plantPageHref(item.plantKind), words: item.plantKind ? PLANT_LINE_WORDS[item.plantKind] : undefined };
  switch (item.plantKind) {
    case 'mother_tree': return { ...(age ? { value: age, label: 'year mother tree' } : { value: 'Mother', label: 'tree' }), ...page, rung: 'one plant' };
    case 'single_bush': return { ...(age ? { value: age, label: 'year single bush' } : { value: 'Single', label: 'bush' }), ...page, rung: 'one plant' };
    case 'old_tree': return { ...(age ? { value: age, label: 'year old trees' } : { value: 'Gushu', label: 'old trees' }), ...page, rung: 'old trees' };
    case 'wild': return { value: 'Wild', label: 'trees', ...page, rung: 'old trees' };
    default: return undefined;
  }
}

/** "Ginseng / aroma": the scent the name gives (蔘香 has its own Wisdom page), else the
 *  aroma type on the record's cultivar line, in English when Wisdom gives its meaning. */
function aromaFigure(item: Pick<InventoryItem, 'cultivar' | 'name' | 'variant' | 'chineseName'>): TeaFigure | undefined {
  const scent = namePages(item).find(isScentPage);
  if (scent) return { value: scent.label.replace(SCENT_SUFFIX, ''), label: 'aroma', to: `/wisdom/grade/${encodeURIComponent(scent.id)}`, rung: 'aroma' };
  const word = nameWords(item).find(entry => entry.role === 'aroma type');
  if (!word) return undefined;
  const meaning = word.cultivar?.meaning?.replace(/\s*\b(aroma|fragrance|scent)\b\s*/gi, ' ').trim();
  const value = meaning ? meaning.split(' ').map(part => part[0].toUpperCase() + part.slice(1)).join(' ') : word.cultivar?.name ?? word.name;
  return { value, label: 'aroma', to: word.cultivar ? `/wisdom/cultivar/${encodeURIComponent(word.cultivar.id)}` : undefined, rung: 'aroma' };
}

/** "Jilong Kan / line": a named strain or cultivar Wisdom holds. */
function strainFigure(item: Pick<InventoryItem, 'cultivar'>): TeaFigure | undefined {
  const word = nameWords(item).find(entry => entry.role !== 'aroma type' && entry.cultivar);
  if (!word?.cultivar) return undefined;
  return { value: word.cultivar.name, label: word.role === 'line' || word.role === 'strain' ? word.role : 'cultivar',
    to: `/wisdom/cultivar/${encodeURIComponent(word.cultivar.id)}`, rung: 'strain' };
}

/** "Gong Ting / grade", "Jasmine tea / kind of tea": a grade, tea or picking word in the name with its own Wisdom page. */
function gradeFigure(item: Pick<InventoryItem, 'name' | 'variant' | 'chineseName'>): TeaFigure | undefined {
  const page = namePages(item).find(entry => !isScentPage(entry) && ladderOfNeed({ kind: 'grade', pageId: entry.id }) !== 'plant');
  if (!page) return undefined;
  const kind = nameWordKind(page.id);
  return { value: page.label, label: kind === 'Leaf grade' ? 'grade' : kind.toLowerCase(), to: `/wisdom/grade/${encodeURIComponent(page.id)}`, rung: 'grade' };
}

/** "357 g / cake": a pressed piece ("about 240 g / brick" for a really old one). Loose leaf is never the figure (Adrian, 2026-12-16: "No one cares that it's loose leaf"). */
function pieceFigure(item: Pick<InventoryItem, 'form' | 'pieceWeightG'> & Partial<Pick<InventoryItem, 'id'>>): TeaFigure | undefined {
  const form = normalizeTeaForm(item.form);
  if (!form || form === 'Loose' || form === 'Rolled') return undefined;
  const grams = typeof item.pieceWeightG === 'number' && item.pieceWeightG > 0 ? pieceWeightWords({ id: item.id ?? '' }, item.pieceWeightG) : '';
  return grams ? { value: grams, label: form.toLowerCase(), rung: 'piece' } : { value: form, label: 'pressed', rung: 'piece' };
}

/** The places above a tea's region, nearest first, without the country: "Menghai · Yunnan". */
export function teaArea(item: InventoryItem, regionName: string): string {
  const { region } = teaRegionFields(item);
  const same = (left: string, right: string) => left.toLowerCase() === right.toLowerCase();
  const chain = [region, ...regionAncestors(region).reverse()]
    .filter((place): place is NonNullable<typeof place> => Boolean(place) && place?.level !== 'country')
    .map(place => place.name)
    // A flat record names only its province ("Bulang Mountain", Yunnan).
    .concat(region?.province ? [region.province] : [])
    .filter(name => !same(name, regionName));
  // The origin can name a nearer place the region record does not hold:
  // "Phoenix Mountain, Chaozhou, China" gives Chaozhou above Guangdong.
  const country = region?.country ?? '';
  const written = known(item.origin).split(',').map(part => part.trim())
    .filter(part => part && !same(part, regionName) && !same(part, country) && !chain.some(name => same(name, part)));
  return [...new Set([...written, ...chain])].slice(0, 2).join(' · ');
}

export function teaReading(item: InventoryItem, surface: 'card' | 'page'): ProductReading {
  const text = reviewedLotProse(item.id, 'processingNotes', item.processingNotes) ?? '';
  const page = surface === 'page';
  // The free-text delimiter carries no evidence or approval. The standalone page
  // gets its closing style reference from the reviewed Wisdom projection.
  const processing = page ? text.split(/(?:^|\n)\s*## Style aroma reference\s*\n/i, 1)[0] : text;
  const teaser = item.tasting?.teaser?.trim();
  // The box line is built from the records (teaIntroduction); the description,
  // lot paragraph first, stays whole in About this tea (Adrian, 2026-12-15).
  const ownWords = page && item.tastingSource === 'owner' ? teaser : undefined;
  return {
    label: 'About this tea',
    introduction: page ? teaIntroduction(item) || undefined : undefined,
    teaser: page ? undefined : teaser,
    sections: [
      passage('Introduction', ownWords, item.description),
      passage('Lore', reviewedLotProse(item.id, 'lore', item.lore)),
      passage('Terroir', reviewedLotProse(item.id, 'terroir', item.terroir)),
      passage('Processing', processing),
      // Mood and Experience are not shown: every one on file came in with the
      // first inventory sheet, written for the catalogue, not Adrian's tasting
      // (Adrian, 2026-12-07). His own tasting shows at the top of the page.
    ],
  };
}

export function teawareReading(item: InventoryItem, store: string | null): ProductReading {
  const details = item.teawareDetails;
  const teaNames = Array.isArray(details?.recommended_tea_types) ? details.recommended_tea_types : [details?.recommended_tea_type];
  const links = [...new Set(teaNames.map(known).filter(Boolean))].map(name => {
    const type = normalizeTeaType(name) ?? TEA_TYPES.find(t => name.toLowerCase().split(/[^a-z]+/).includes(t.toLowerCase()));
    if (!type) return { name };
    const params = new URLSearchParams({ type });
    if (store) params.set('store', store);
    return { name, href: `/shop?${params}` };
  });
  // If the plaque already gives the capacity, keep the remaining known facts in the grid.
  const capacity = item.capacityMl;
  const names = [item.name, item.variant].join(' ').toLowerCase().replace(/\s+/g, '');
  const fallback = typeof capacity === 'number' && Number.isFinite(capacity) && capacity > 0 && !names.includes(`${capacity}ml`)
    ? `This piece holds approximately ${capacity} ml.` : '';
  const opening = listingOpening(item, fallback);
  const clay = stockClayReading(item);
  const yixing = yixingTeapotClay(item);
  return {
    label: 'About this piece',
    ...(clay && { clay }),
    ...(yixing && { yixing }),
    introduction: opening.introduction,
    sections: [
      passage('About this piece', ...new Set([opening.remaining, ...[item.lore, item.processingNotes, item.experience].map(known)
        .filter(text => text !== opening.introduction && text !== known(item.description))])),
      ...(!clay && !yixing ? [passage('Clay', known(details?.clay_history))] : []),
      passage('Form and history', known(details?.form_history)),
      passage('Provenance', known(details?.provenance)),
      passage('At the tea table', known(details?.brewing_notes)),
      passage('Pouring', known(details?.pour_notes)),
      { label: 'Suggested teas', links },
    ],
  };
}
