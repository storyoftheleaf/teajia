// The six ladders a tea stands on, narrow to broad (docs/TEA_LADDERS.md, section 1).
//
// Pure. It takes the Wisdom Base check for a tea (wisdomNeeds) and the tea's own
// facts (the plant, the mountain, the year) and puts each on its ladder, so a
// screen can show what the tea stands on and which rungs are still to write.
// The tea's own facts are rungs too: valuable facts are never dropped, and a
// fact's source is kept for our records, never said on the page (Adrian, 2026-12-15).
import type { WisdomNeed, WisdomNeedKind, WisdomNeedState } from './wisdomNeeds';
import { PLANT_KIND_PAGE } from '../../lib/plantFacts';

export type LadderId = 'plant' | 'place' | 'making' | 'time' | 'flavor' | 'story';

export const LADDERS: readonly { id: LadderId; label: string }[] = [
  { id: 'plant', label: 'Plant' },
  { id: 'place', label: 'Place' },
  { id: 'making', label: 'Picking and making' },
  { id: 'time', label: 'Age' },
  { id: 'flavor', label: 'Flavor' },
  { id: 'story', label: 'Story' },
];

/** `fact`: the tea's own fact (its record), not a Wisdom page. */
export type RungState = WisdomNeedState | 'fact';

export interface Rung {
  label: string;
  state: RungState;
  /** The Wisdom page that writes this rung up, when one is written or drafted. */
  pageId?: string;
  /** For a fact: its source, for our records only; never said on the page. */
  source?: 'seller' | 'checked' | null;
}

export interface TeaLadder {
  id: LadderId;
  label: string;
  /** Narrow to broad. */
  rungs: Rung[];
}

export interface TeaLadderFacts {
  /** The plant in words ("Mother tree"), with its source. */
  plant?: { label: string; source?: 'seller' | 'checked' | null } | null;
  /** Name words the plant fact already explains (mu, shu for a mother tree), from `PLANT_NAME_WORDS`. */
  plantWords?: readonly string[];
  /** The tree's age in years. */
  plantAgeYears?: number | null;
  plantAgeSource?: 'seller' | 'checked' | null;
  /** The mountain or area page label the tea is from. */
  mountain?: { label: string; pageId?: string; source?: 'seller' | 'checked' | null } | null;
  /** The lot's year. */
  year?: number | string | null;
}

/** The words a tea's name uses for each plant kind, so the plant fact covers them. */
export const PLANT_NAME_WORDS: Record<string, readonly string[]> = {
  mother_tree: ['mu', 'shu', 'mother', 'tree', '母', '樹', '树', '母樹', '母树'],
  single_bush: ['dan', 'cong', 'single', 'bush'],
  old_tree: ['gu', 'shu', 'gushu', 'old', 'tree', '古', '古树', '古樹'],
  wild: ['ye', 'sheng', 'yesheng', 'wild', '野生'],
  garden: ['garden'],
};

/** Which ladder a Wisdom need sits on. A grade page can be a plant (every plant kind's page) or a note (sticky rice). */
const GRADE_LADDER: Record<string, LadderId> = {
  ...Object.fromEntries(Object.values(PLANT_KIND_PAGE).map(page => [page, 'plant' as const])), 'sticky-rice': 'flavor', 'shen-xiang': 'flavor',
};
const NEED_LADDER: Record<Exclude<WisdomNeedKind, 'name'>, LadderId> = {
  style: 'making', place: 'place', grade: 'making', process: 'making', producer: 'story', named: 'story',
};
/** Within a ladder, narrow first: a process before the grade before the kind; a named tea before its maker. */
const NEED_DEPTH: Record<WisdomNeedKind, number> = { process: 0, named: 0, grade: 1, producer: 1, place: 1, style: 2, name: 0 };

/** The ladder a need belongs on; a word in the name nothing explains yet has none until it is researched. */
export function ladderOfNeed(need: Pick<WisdomNeed, 'kind' | 'pageId'>): LadderId | null {
  if (need.kind === 'name') return null;
  if (need.kind === 'grade' && need.pageId && GRADE_LADDER[need.pageId]) return GRADE_LADDER[need.pageId];
  return NEED_LADDER[need.kind];
}

export interface TeaLadders {
  /** Only ladders the tea stands on, in the six's order. */
  ladders: TeaLadder[];
  /** Words in the name nothing explains yet: to research, then they find their ladder. */
  unplaced: Rung[];
  written: number;
  toWrite: number;
}

/** Put a tea's Wisdom needs and its own facts on the six ladders. */
export function teaLadders(needs: readonly WisdomNeed[], facts: TeaLadderFacts = {}): TeaLadders {
  const rungs = new Map<LadderId, { rung: Rung; depth: number }[]>();
  const add = (ladder: LadderId, rung: Rung, depth: number) => rungs.set(ladder, [...(rungs.get(ladder) ?? []), { rung, depth }]);

  if (facts.plant?.label) add('plant', { label: facts.plant.label, state: 'fact', source: facts.plant.source ?? null }, -2);
  if (facts.plantAgeYears) add('plant', { label: `${facts.plantAgeYears.toLocaleString()} years`, state: 'fact', source: facts.plantAgeSource ?? null }, -1);
  if (facts.mountain?.label) add('place', { label: facts.mountain.label, state: 'fact', pageId: facts.mountain.pageId, source: facts.mountain.source ?? null }, -1);
  if (facts.year != null && String(facts.year).trim()) add('time', { label: String(facts.year).trim(), state: 'fact' }, -1);

  const unplaced: Rung[] = [];
  const kept: WisdomNeed[] = [];
  const plantWords = new Set((facts.plantWords ?? []).map(word => word.toLowerCase()));
  for (const need of needs) {
    // A name word the plant fact already says (Mu Shu for a mother tree) is not a gap.
    if (need.kind === 'name' && plantWords.has(need.label.toLowerCase())) continue;
    kept.push(need);
    const rung: Rung = { label: need.label, state: need.state, ...(need.pageId ? { pageId: need.pageId } : {}) };
    const ladder = ladderOfNeed(need);
    if (!ladder) { unplaced.push(rung); continue; }
    // The mountain fact already names a written place page: do not say it twice.
    if (ladder === 'place' && facts.mountain?.pageId && need.pageId === facts.mountain.pageId) continue;
    add(ladder, rung, NEED_DEPTH[need.kind]);
  }

  const ladders = LADDERS.filter(ladder => rungs.has(ladder.id)).map(ladder => ({
    ...ladder,
    rungs: [...rungs.get(ladder.id)!].sort((left, right) => left.depth - right.depth).map(entry => entry.rung),
  }));
  return {
    ladders,
    unplaced,
    written: kept.filter(need => need.state === 'written').length,
    toWrite: kept.filter(need => need.state !== 'written').length,
  };
}
