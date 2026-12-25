/**
 * Phase 2 of https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/tea-wisdom-composed-entry.md: what the writer is given
 * for one tea, and the checks its draft must pass. Pure functions; the Mac
 * script (scripts/tea-wisdom-compose/compose.mjs) bundles this file, calls the
 * model and writes the drafts.
 *
 * The layer stack, most specific first: lot, maker, grade, place, age, type,
 * then what people often notice. A layer the tea lacks is left out,
 * never guessed. The name supplies one thing only: the grade and picking words
 * that have a grade page (Palace Grade is Gong Ting, Pre-Qingming), matched by teaMatching.ts.
 * Where the tea sits is decided by teaPlacement.ts: a family kit speaks only for a tea
 * its name agrees belongs there. A tea of its own (Ya Bao) takes no family's words; its
 * own page supplies what people notice. Brewing is never written into an entry
 * (Adrian, 2026-11-30): it stays on the Wisdom type pages.
 */
import type { PublicClaim } from '../reference/claims';
import { appliesTo } from '../reference/listingPassages';
import { listingFacts } from '../reference/listingFacts';
import { gradeIdsFor, kitPagesFor, teaNames, type WisdomPageRef } from '../reference/teaMatching';
import { noticeSubject } from '../reference/noticeHeading';
import { ABOUT_WORDS, wordCount } from '../reference/depths';
import { reviewedLotProse } from '../reference/namedTeaLots';
import { lotNameNotes, unknownNameWords } from '../reference/lotNames';
import { entrySegments, type ComposedEntry, type ComposedParagraph } from '../reference/composedEntry';
import { ageProblems } from '../../../shared/teaAge';
import { matchCultivar } from '../cultivars';
import { PLANT_KINDS, type FactSource, type PlantKind } from '../../lib/curateStructuredFields';
// Fills the Wisdom data before this screen draws (wisdomData.ts).
import '../reference/wisdomDataEager';

/** The public product fields the writer may see. Mirrors /api/products/public. */
export interface ComposeProduct {
  id: string;
  product_name: string;
  given_name?: string | null;
  chinese_name?: string | null;
  type?: string | null;
  form?: string | null;
  year?: number | string | null;
  origin_region?: string | null;
  origin_country?: string | null;
  /** The lot's own words in the shop (Adrian's or the seller's facts about this lot). */
  description?: string | null;
  lore?: string | null;
  terroir?: string | null;
  processing_notes?: string | null;
  /** The plant and the mountain, each with its source for our records (null reads as the seller's); the page never says it. */
  plant_kind?: string | null;
  plant_kind_source?: string | null;
  plant_age_years?: number | null;
  plant_age_source?: string | null;
  place_mountain?: string | null;
  place_mountain_source?: string | null;
}

/** A fact that makes a tea worth more: always told, plainly, as fact (docs/TEA_LADDERS.md). */
export interface ValuableFact {
  ladder: 'plant' | 'place';
  fact: string;
  source: FactSource;
  /** What the entry must contain for the fact to count as told. */
  mustSay: RegExp;
}

/** How a plant kind is told in an entry, and the words that show it was. */
const PLANT_KIND_TOLD: Record<PlantKind, { fact: string; mustSay: RegExp }> = {
  mother_tree: { fact: 'a mother tree, the plant a line of tea bushes was grown from', mustSay: /mother (tea )?(tree|bush)/i },
  single_bush: { fact: 'a single bush, picked and made on its own', mustSay: /single[- ](tea )?(bush|tree)|one bush/i },
  old_tree: { fact: 'old tea trees (gushu), not plantation bushes', mustSay: /old([- ]tea)?[- ](tree|bush)|gushu/i },
  wild: { fact: 'wild tea trees', mustSay: /\bwild\b/i },
  garden: { fact: 'garden bushes', mustSay: /\bgarden\b/i },
};

const sourceOf = (value?: string | null): FactSource => (value === 'checked' ? 'checked' : 'seller');

/** The tea's plant kind, plant age and mountain, as facts the entry must tell. */
export function valuableFacts(product: ComposeProduct, pages: readonly WisdomPageRef[]): ValuableFact[] {
  const facts: ValuableFact[] = [];
  const kind = PLANT_KINDS.find(entry => entry === product.plant_kind);
  if (kind) facts.push({ ladder: 'plant', ...PLANT_KIND_TOLD[kind], source: sourceOf(product.plant_kind_source) });
  const age = Number(product.plant_age_years);
  if (Number.isFinite(age) && age > 0) {
    facts.push({ ladder: 'plant', fact: `the plant is about ${age} years old`, source: sourceOf(product.plant_age_source), mustSay: new RegExp(`\\b${age}\\b`) });
  }
  const mountain = product.place_mountain && pages.find(page => page.id === product.place_mountain);
  if (mountain) {
    const word = mountain.label.split(/[\s(]/)[0];
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (escaped) facts.push({ ladder: 'place', fact: `grown on ${mountain.label}`, source: sourceOf(product.place_mountain_source), mustSay: new RegExp(`\\b${escaped}\\b`, 'i') });
  }
  return facts;
}

export type AgeBand = 'age-young' | 'age-settling' | 'age-aged';

export interface ComposeInputs {
  productId: string;
  record: {
    name: string;
    chineseName?: string;
    type?: string;
    form?: string;
    year?: string;
    ageYears?: number;
    origin?: string;
    /** Words in the name nobody could explain: the entry says nothing about them. */
    leftOutNameWords?: string[];
    /** What the lot's own name words mean, from Adrian or the tea's own label (also in notes). */
    nameNotes?: string[];
    /** The record's own prose. May hold unverified detail; the writer keeps only lot history. */
    notes: string[];
    /**
     * Plant kind, plant age and mountain: never left out, always said plainly as fact
     * ("a mother tree about 300 years old"). Adrian trusts the grower: no "grower's word".
     */
    valuable?: { fact: string; source: FactSource }[];
  };
  /** The same facts with the words the entry must contain; checked by entryProblems. */
  valuable: ValuableFact[];
  /** Claims the writer may use, by layer. */
  /** `named`: the sourced history of this exact tea, when its lot is a confirmed named tea. It leads. */
  layers: Partial<Record<'named' | 'strain' | 'grade' | 'place' | 'age' | 'type', PublicClaim[]>>;
  /**
   * The style line comes straight from the kit (or a tea's own page), worded once in
   * Wisdom and fitted only to the tea's age. The writer never rewords it.
   */
  fixed: { notice?: ComposedParagraph & { styleName: string }; claimIds: string[] };
  allowNotice: boolean;
  missing: string[];
}

/** Kit sections that are not story: they fill the age, brewing and notice slots. */
const AGE_KEYS = ['age-young', 'age-settling', 'age-aged'] as const;
const SLOT_KEYS = new Set<string>([...AGE_KEYS, 'ageing', 'brewing', 'brewing-pressed', 'brewing-simmer', 'common-impressions', 'notice-aged']);
/** A variety's own "what people notice" section: `notice-zhi-lan-xiang` on the Dancong page. */
const isVarietyNotice = (key: string) => key.startsWith('notice-') && key !== 'notice-aged';
/** "notice-zhi-lan-xiang" reads "Zhi Lan Xiang". */
const varietyLabel = (key: string) => key.slice('notice-'.length).split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
/**
 * The plain name a variety's notice is headed by on a tea's page. A newcomer cannot tell a variety
 * from a person's name (Adrian, 2026-12-15: "Some people might not know that is a strain"), so the
 * section's own heading wins ("What people often notice in orchid-scented Dancong"), and without one
 * the variety is followed by its kind ("Zhi Lan Xiang Dancong").
 */
const varietyNoticeName = (claim: PublicClaim, kind: string) =>
  noticeSubject(claim.label)
    ?? [varietyLabel(claim.sectionKey), kind].filter(Boolean).join(' ');
/** A tea's own page's sections that are not story: brewing never goes in an entry, the notice has its own slot. */
const OWN_PAGE_SLOTS = new Set<string>(['brewing', 'common-impressions']);

const PLACE_LEADS = new Set(['Taiwan', 'Yunnan', 'Fujian', 'Wuyi', 'Anxi', 'Phoenix', 'Guangdong', 'Anhua', 'Sichuan']);
const TYPE_WORDS = new Set(['Oolong', 'Green', 'White', 'Yellow', 'Red', 'Dark', 'Herbal']);

/** "Shou (ripe pu’er)" reads as "ripe pu’er"; "Dark tea (hei cha)" as "dark tea"; a proper name like "Liu Bao" stays. */
/** The steps About this tea is told in, in reading order (docs/TEA_LADDERS.md). */
export const STEP_LABELS = ['The tree', 'The strain', 'The grade', 'The place', 'The aroma', 'The making', 'The years'] as const;
export type StepLabel = typeof STEP_LABELS[number];

export function styleName(label: string): string {
  const inner = /\(([^)]+)\)/.exec(label)?.[1]?.trim();
  const outer = label.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  // A parenthesis is the English name only when it reads as one ("ripe pu’er"), not a romanisation ("hei cha").
  const name = inner && /pu[’']er/i.test(inner) ? inner : outer;
  // A bare type word ("Oolong") reads in lower case; a style's own name ("Liu Bao") keeps its capitals.
  const properName = !TYPE_WORDS.has(name) && name.split(/\s+/).every(word => /^[A-Z]/.test(word));
  // A style named for its place ("Taiwan oolong") keeps the place's capital.
  const placeLed = PLACE_LEADS.has(name.split(/\s+/)[0]);
  return properName || placeLed ? name : name.charAt(0).toLowerCase() + name.slice(1);
}

/** A year field as written ("1990", 2015, "1990s"); a decade reads as its middle. */
export function yearOf(value: ComposeProduct['year']): { label: string; year: number } | null {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value).trim();
  const decade = /^(\d{4})s$/.exec(text);
  if (decade) return { label: `the ${text}`, year: Number(decade[1]) + 5 };
  const year = /^(\d{4})$/.exec(text);
  return year ? { label: text, year: Number(year[1]) } : null;
}

export function ageBand(ageYears: number): AgeBand {
  if (ageYears < 5) return 'age-young';
  if (ageYears < 10) return 'age-settling';
  return 'age-aged';
}

const usable = (claim: PublicClaim) => claim.reviewState !== 'withdrawn' && claim.text.trim().length > 0;

export function composeInputs(
  product: ComposeProduct,
  claims: readonly PublicClaim[],
  options: { thisYear: number; noNotice?: readonly string[]; pages: readonly WisdomPageRef[] },
): ComposeInputs {
  const origin = [product.origin_region, product.origin_country].filter(Boolean).join(', ');
  // Every grade or picking word in the name that has a grade page fills the grade layer:
  // Palace Grade is Gong Ting, and Pre-Qingming and Tender-Bud each have their own page.
  const gradeIds = gradeIdsFor(teaNames(product), options.pages);
  const gradeId = gradeIds[0];
  const facts = listingFacts({ id: product.id, type: product.type, form: product.form, originRegion: origin, name: product.product_name, chineseName: product.chinese_name, grade: gradeId });
  const live = claims.filter(usable);
  const kinds = new Map(options.pages.map(page => [page.id, page]));
  const kitPages = kitPagesFor(facts, live, options.pages);
  const kitClaims = live.filter(claim => kitPages.some(page => page.id === claim.pageId) && appliesTo(claim.appliesWhen, facts));
  /** A slot's section from the most specific kit page that has it. */
  const onType = (key: string) => {
    for (const page of kitPages) {
      const claim = kitClaims.find(candidate => candidate.pageId === page.id && candidate.sectionKey === key);
      if (claim) return claim;
    }
    return undefined;
  };
  const mainKit = kitPages[0];
  const year = yearOf(product.year);
  const ageYears = year ? options.thisYear - year.year : undefined;
  const missing: string[] = [];

  const layers: ComposeInputs['layers'] = {};
  // A confirmed named tea (namedTeaLots.ts) brings its own sourced history, in its page's section order.
  const named = facts.namedTeaId
    ? live.filter(claim => claim.pageId === facts.namedTeaId && claim.axis === 'named_tea_history')
    : [];
  if (named.length) layers.named = named;
  // The plant its names carry (Fo Shou, Mi Lan Xiang) brings that plant's own sourced page. What people
  // notice in the plant stays on that page: the notice below comes from the tea's kind.
  const cultivar = matchCultivar(...teaNames(product))?.id;
  const strain = cultivar
    ? live.filter(claim => claim.axis === 'plant' && claim.sectionKey !== 'notice' && appliesTo(claim.appliesWhen, { ...facts, cultivar }))
    : [];
  if (strain.length) layers.strain = strain;
  const place = live.filter(claim => claim.axis === 'place' && appliesTo(claim.appliesWhen, facts));
  if (place.length) layers.place = place;
  else missing.push('A Wisdom entry for its place, or a more specific origin');
  const grade = gradeIds.flatMap(id => live.filter(claim => claim.axis === 'grade' && appliesTo(claim.appliesWhen, { ...facts, grade: id })))
    .filter(claim => !(claim.pageId === facts.ownClass && OWN_PAGE_SLOTS.has(claim.sectionKey)));
  if (grade.length) layers.grade = grade;
  if (ageYears !== undefined && mainKit) {
    const band = onType(ageBand(ageYears)) ?? onType('ageing');
    if (band) layers.age = [band];
  } else if (mainKit) missing.push('The year it was made: unlocks the age paragraph');
  // Story sections: every kit section that is not a slot, the specific page first, then the family's definition.
  // A family section that applies only because of a word in the name (wet piling) comes too, so that word is explained.
  // Each page's definition leads its own sections, whatever order the ledger keeps them in.
  const type = kitPages.flatMap((page, index) => kitClaims.filter(claim => (
    claim.pageId === page.id && !SLOT_KEYS.has(claim.sectionKey) && !isVarietyNotice(claim.sectionKey) && claim.axis !== 'sensory_observation'
    && (index === 0 || claim.sectionKey === 'definition' || claim.appliesWhen.process_in_name !== undefined)
  )).sort((left, right) => Number(right.sectionKey === 'definition') - Number(left.sectionKey === 'definition')));
  const ownPage = facts.ownClass ? kinds.get(facts.ownClass) : undefined;
  const conflictPage = facts.classConflict ? kinds.get(facts.classConflict) : undefined;
  if (type.length) layers.type = type;
  else if (conflictPage) missing.push(`The name says ${conflictPage.label}, which is not ${product.type ?? 'its recorded type'}: research which is right before writing`);
  else if (!facts.ownClass) missing.push(`A Wisdom kit for ${product.type ?? 'this type'}`);
  const allowNotice = !(options.noNotice ?? []).includes(product.id);
  const fixed: ComposeInputs['fixed'] = { claimIds: [] };
  // A kit with one general ageing section instead of bands (raw pu'er) still has an aged style line for an aged tea.
  const ageKey = layers.age?.[0]?.sectionKey;
  const aged = ageKey === 'age-aged' || (ageKey === 'ageing' && ageYears !== undefined && ageBand(ageYears) === 'age-aged');
  const agedNotice = aged ? onType('notice-aged') : undefined;
  // A tea of its own speaks only through its own page: what people notice in Ya Bao, never in white tea.
  const ownNotice = ownPage ? live.find(claim => claim.pageId === ownPage.id && claim.sectionKey === 'common-impressions') : undefined;
  if (ownPage && !ownNotice) missing.push(`What people notice in ${ownPage.label}, on its own Wisdom page`);
  // What people notice is said for the narrowest kind the tea is (Adrian, 2026-12-15: "ideally it's in
  // the specific variety, not all Dancong, because all of them are different"): a variety's own notice
  // (`notice-<variety>` on its type page, scoped like the variety's section) comes before the type's.
  const varietyNotice = kitPages.flatMap(page => kitClaims.filter(claim => claim.pageId === page.id && isVarietyNotice(claim.sectionKey)))[0];
  const noticeClaim = ownPage ? ownNotice : varietyNotice ?? agedNotice ?? onType('common-impressions');
  if (allowNotice && noticeClaim) {
    const name = ownPage && noticeClaim === ownNotice ? ownPage.label
      : noticeClaim === varietyNotice ? varietyNoticeName(noticeClaim, styleName(kinds.get(noticeClaim.pageId)?.label ?? mainKit?.label ?? ''))
      : styleName(kinds.get(noticeClaim.pageId)?.label ?? mainKit?.label ?? '');
    fixed.notice = { layer: 'notice', styleName: noticeClaim === agedNotice ? `aged ${name}` : name, text: noticeClaim.text };
    fixed.claimIds.push(noticeClaim.claimId);
  }
  const valuable = valuableFacts(product, options.pages);
  if (!valuable.some(fact => fact.ladder === 'plant')) missing.push('The plant it came from (mother tree, single bush, old tree, wild or garden) and its age');
  if (!valuable.some(fact => fact.ladder === 'place')) missing.push('The mountain or area it grew on, picked from Wisdom');
  missing.push('A voice note from you on this lot', 'Photos');

  return {
    productId: product.id,
    record: {
      name: product.product_name,
      ...(product.chinese_name ? { chineseName: product.chinese_name } : {}),
      ...(product.type ? { type: product.type } : {}),
      ...(product.form ? { form: product.form } : {}),
      ...(year ? { year: year.label } : {}),
      ...(ageYears !== undefined ? { ageYears } : {}),
      ...(origin ? { origin } : {}),
      ...(unknownNameWords(product.id).length ? { leftOutNameWords: unknownNameWords(product.id) } : {}),
      ...(lotNameNotes(product.id).length ? { nameNotes: lotNameNotes(product.id) } : {}),
      // Reviewed lot prose only: on a named tea, prose the review superseded is replaced or dropped, never fed in.
      // The description is the lot's own facts (Adrian, 2026-12-03: a tea's page carries what is
      // specific to it, and the type knowledge comes from Wisdom), so the entry keeps them.
      notes: [
        product.description,
        reviewedLotProse(product.id, 'lore', product.lore),
        reviewedLotProse(product.id, 'terroir', product.terroir),
        reviewedLotProse(product.id, 'processingNotes', product.processing_notes),
        ...lotNameNotes(product.id),
      ].map(text => text?.trim()).filter((text): text is string => Boolean(text)),
      ...(valuable.length ? { valuable: valuable.map(({ fact, source }) => ({ fact, source })) } : {}),
    },
    valuable,
    layers,
    fixed,
    allowNotice,
    missing,
  };
}

/** Words that belong to the tasting field or the notice, never to the story paragraphs. */
const TASTE = /\b(sweet\w*|smooth\w*|earthy|woody|fruit\w*|floral|honey\w*|camphor|mineral\w*|malt\w*|bitter\w*|creamy|cream|velvet\w*|silky|thick|astringen\w*|aroma\w*|notes?|flavou?rs?|tastes?)\b/i;
const SUPERLATIVE = /\b(best|finest|world-class|extraordinary|amazing|premium|prized|prizes|sought-after|transcends?|exceptional|rare)\b/i;

export interface EntryProblem { where: string; problem: string }

/** Attribution that doubts a fact (Adrian, 2026-12-15: "Never say stuff like grower's word"). */
const HEDGE = /([,(]\s*(the )?(grower|seller)['’]s word|\b(on|by|from|per) the (grower|seller)['’]s word|\b(the (seller|grower|vendor) (says|puts|tells|claims)|we['’]re told|said to be|reportedly|allegedly|according to the (seller|grower|vendor))\b)/i;
/** Keeping tips are not the page's to give (Adrian, 2026-12-15). */
const KEEPING = /\b(store|keep) (it|this tea|the tea|them) (away|sealed|airtight|in (a|an|the) (sealed|airtight|jar|tin|cool|dry|dark|fridge))\b/i;

/**
 * Mechanical checks on a draft. A draft with any problem is not saved as ready;
 * the second, model-run pass checks the sentences against the inputs.
 */
export function entryProblems(entry: ComposedEntry, inputs: ComposeInputs): EntryProblem[] {
  const problems: EntryProblem[] = [];
  const allowed = new Set(Object.values(inputs.layers).flat().map(claim => claim!.claimId));
  const sourceText = [
    ...Object.values(inputs.layers).flat().map(claim => claim!.text),
    inputs.fixed.notice?.text ?? '',
    ...inputs.record.notes,
    inputs.record.name, inputs.record.year ?? '', inputs.record.origin ?? '', String(inputs.record.ageYears ?? ''),
    ...inputs.valuable.map(fact => fact.fact),
  ].join(' ');
  const numbers = new Set(sourceText.match(/\d+/g) ?? []);
  const parts = [
    // The aroma paragraph names the tea's aroma, which is a flavour too (Adrian, 2026-12-16), so taste words belong there.
    ...entry.paragraphs.map((paragraph, index) => ({ where: `paragraph ${index + 1}`, text: paragraph.text, story: paragraph.label !== 'The aroma' })),
    ...(entry.notice ? [{ where: 'notice', text: entry.notice.text, story: false }] : []),
  ];
  // One short labelled paragraph per step (tree, strain, grade, place, scent, making, years).
  if (entry.paragraphs.length < 1 || entry.paragraphs.length > STEP_LABELS.length) problems.push({ where: 'entry', problem: `${entry.paragraphs.length} story paragraphs; write one per step, at most ${STEP_LABELS.length}` });
  entry.paragraphs.forEach((paragraph, index) => {
    if (entry.paragraphs.length > 1 && !STEP_LABELS.includes(paragraph.label as StepLabel)) problems.push({ where: `paragraph ${index + 1}`, problem: `label "${paragraph.label ?? ''}" is not one of ${STEP_LABELS.join(', ')}` });
  });
  const order = entry.paragraphs.map(paragraph => STEP_LABELS.indexOf(paragraph.label as StepLabel)).filter(at => at >= 0);
  if (order.some((at, index) => index > 0 && at <= order[index - 1])) problems.push({ where: 'entry', problem: `steps out of order; keep ${STEP_LABELS.join(', ')}` });
  if (entry.notice && !inputs.allowNotice) problems.push({ where: 'notice', problem: 'this listing carries no taste copy' });
  if (entry.notice && !inputs.fixed.notice) problems.push({ where: 'notice', problem: 'no notice claim was supplied' });
  if ('brewing' in entry) problems.push({ where: 'brewing', problem: 'entries carry no brewing; it stays on the Wisdom type pages' });
  if (entry.notice && /\b(it|its|this (brick|cake|tea|lot|tuo|leaf))\b/i.test(entry.notice.text)) {
    problems.push({ where: 'notice', problem: 'the notice speaks of this lot ("it", "this"); describe the style instead' });
  }
  for (const part of parts) {
    const plain = entrySegments(part.text).map(segment => segment.text).join('');
    for (const segment of entrySegments(part.text)) {
      if (segment.claimId && !allowed.has(segment.claimId)) problems.push({ where: part.where, problem: `links ${segment.claimId}, which was not supplied` });
    }
    if (part.story) for (const problem of ageProblems(part.text, inputs.record.year?.replace(/^the /, ''))) problems.push({ where: part.where, problem });
    if (/[—–]/.test(plain)) problems.push({ where: part.where, problem: 'uses a dash; the house style has none' });
    const superlative = SUPERLATIVE.exec(plain);
    if (superlative) problems.push({ where: part.where, problem: `superlative "${superlative[0]}"` });
    if (part.story) {
      const taste = TASTE.exec(plain);
      if (taste) problems.push({ where: part.where, problem: `taste word "${taste[0]}" belongs in the notice` });
    }
    for (const number of plain.match(/\d+/g) ?? []) {
      if (!numbers.has(number)) problems.push({ where: part.where, problem: `the number ${number} is in no input` });
    }
  }
  const story = entry.paragraphs.map(paragraph => entrySegments(paragraph.text).map(segment => segment.text).join('')).join(' ');
  // The schema (docs/TEA_LADDERS.md): facts said plainly, never as someone's word;
  // no keeping tips; the page stays within its span (a thin one is filled by whys, not padding).
  const whole = [story, entry.notice ? entrySegments(entry.notice.text).map(segment => segment.text).join('') : ''].join(' ');
  const hedge = HEDGE.exec(whole);
  if (hedge) problems.push({ where: 'entry', problem: `"${hedge[0].replace(/^[,(]\s*/, '')}": say it plainly, Adrian trusts the grower` });
  const keeping = KEEPING.exec(whole);
  if (keeping) problems.push({ where: 'entry', problem: `"${keeping[0]}": no keeping or storage tips` });
  const words = wordCount(whole);
  if (words > ABOUT_WORDS.ceiling) problems.push({ where: 'entry', problem: `${words} words; About this tea stays within ${ABOUT_WORDS.floor} to ${ABOUT_WORDS.ceiling}` });
  for (const fact of inputs.valuable) {
    if (!fact.mustSay.test(story)) problems.push({ where: 'entry', problem: `leaves out "${fact.fact}"; mother tree, old tree, plant age and mountain are always told` });
  }
  return problems;
}
