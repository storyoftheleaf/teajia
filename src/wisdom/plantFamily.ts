/**
 * The family tree of the tea plants: which home each plant belongs to, and
 * which plants it came from. The ties and homes are written in
 * data/tea-wisdom-source/plant-families.json; the plants themselves come from
 * the records, so a new plant takes its place in its home as soon as it exists,
 * and joins a line when a tie is written for it.
 *
 * Nothing is guessed: a tie carries how it is known (`kind`), a parent with no
 * page of its own is kept and marked, and a plant with no tie stands alone.
 */
import file from '../../data/tea-wisdom-source/plant-families.json';
import type { Cultivar } from './types';

export type TieHow = 'cross' | 'seedling' | 'picked' | 'cutting' | 'dna' | 'said';
export interface PlantTie { child: string; parent: string; kind: TieHow; role?: 'mother' | 'father' }
export interface PlantHome { id: string; name: string; short: string; native: string; country?: string; regions?: string[]; plants?: string[] }
/** One plant of the tree. `held` is false for a parent on record that has no page to open. */
export interface FamilyPlant { id: string; name: string; native: string; meaning: string; home: string; year?: number; held: boolean }

export const HOMES = file.homes as PlantHome[];
export const TIES = file.ties as PlantTie[];
export const tieKey = (tie: PlantTie) => `${tie.child}|${tie.parent}`;

/** The home a plant belongs to: named outright, else by its country, else by the place in its record. */
export function homeOf(plant: Pick<Cultivar, 'id' | 'originCountry' | 'originRegion'>): string | null {
  const home = HOMES.find(each => each.plants?.includes(plant.id))
    ?? HOMES.find(each => each.country && each.country === plant.originCountry)
    ?? HOMES.find(each => each.regions?.some(word => plant.originRegion?.includes(word)));
  return home?.id ?? null;
}

export interface PlantFamily {
  plants: Map<string, FamilyPlant>;
  ties: PlantTie[];
  parents: (id: string) => PlantTie[];
  children: (id: string) => PlantTie[];
  /** How many generations stand before a plant. */
  generation: (id: string) => number;
  /** A parent with no page, no parent of its own and one child: it is drawn beside that child. */
  isBeside: (id: string) => boolean;
  /** The home a plant is drawn in, which for a parent beside its child is the child's. */
  drawnIn: (id: string) => string;
}

export function buildFamily(cultivars: readonly Cultivar[]): PlantFamily {
  const plants = new Map<string, FamilyPlant>();
  for (const each of cultivars) {
    const home = homeOf(each);
    if (home) plants.set(each.id, { id: each.id, name: each.name, native: each.chineseName ?? '', meaning: each.meaning ?? '', home, year: each.developedYear, held: true });
  }
  for (const each of file.parentsWithNoPage as Array<{ id: string; name: string; home: string; native?: string }>) {
    plants.set(each.id, { id: each.id, name: each.name, native: each.native ?? '', meaning: '', home: each.home, held: false });
  }
  // A plant the owner has hidden takes its ties out of the tree with it.
  const ties = TIES.filter(tie => plants.has(tie.child) && plants.has(tie.parent));
  const up = new Map<string, PlantTie[]>();
  const down = new Map<string, PlantTie[]>();
  for (const tie of ties) {
    up.set(tie.child, [...(up.get(tie.child) ?? []), tie]);
    down.set(tie.parent, [...(down.get(tie.parent) ?? []), tie]);
  }
  const parents = (id: string) => up.get(id) ?? [];
  const children = (id: string) => down.get(id) ?? [];
  for (const [id, plant] of plants) if (!plant.held && !parents(id).length && !children(id).length) plants.delete(id);

  const depth = new Map<string, number>();
  const generation = (id: string): number => {
    const known = depth.get(id);
    if (known != null) return known;
    const own = parents(id).length ? 1 + Math.max(...parents(id).map(tie => generation(tie.parent))) : 0;
    depth.set(id, own);
    return own;
  };
  const isBeside = (id: string) => !plants.get(id)!.held && !parents(id).length && children(id).length === 1;
  const drawnIn = (id: string) => plants.get(isBeside(id) ? children(id)[0].child : id)!.home;
  return { plants, ties, parents, children, generation, isBeside, drawnIn };
}

const average = (numbers: number[]) => numbers.reduce((sum, each) => sum + each, 0) / numbers.length;

export interface HomeLayout {
  /** Each plant's place in the running order; a parent sits at the middle of its children. */
  slot: Map<string, number>;
  /** Where each line begins, in order. */
  tops: string[];
  /** Plants with no known relative. */
  alone: string[];
  /** The children drawn under a plant (a plant with two parents here is drawn under one of them). */
  under: (id: string) => string[];
  drawnUnder: (id: string) => string | undefined;
  size: number;
}

/** One home set out as a tree, ordered so that lines between branches cross as little as possible. */
export function layoutHome(family: PlantFamily, home: string): HomeLayout {
  const { plants, parents, children, isBeside } = family;
  const here = (id: string) => !isBeside(id) && plants.get(id)!.home === home;
  const members = [...plants.keys()].filter(here);
  const parentOf = new Map<string, string>();
  const kids = new Map<string, string[]>(members.map(id => [id, []]));
  for (const id of members) {
    const ties = parents(id).filter(tie => here(tie.parent));
    const chosen = ties.find(tie => tie.role !== 'father') ?? ties[0];
    if (!chosen) continue;
    parentOf.set(id, chosen.parent);
    kids.get(chosen.parent)!.push(id);
  }
  const tied = (id: string) => parents(id).length > 0 || children(id).length > 0;
  const branch = (id: string): string[] => [id, ...kids.get(id)!.flatMap(branch)];
  const tops = members.filter(id => !parentOf.has(id) && tied(id)).sort((a, b) => branch(b).length - branch(a).length);
  const alone = members.filter(id => !tied(id));
  const besideOf = (id: string) => parents(id).filter(tie => isBeside(tie.parent)).map(tie => tie.parent);
  const topOf = (id: string): string => (parentOf.has(id) ? topOf(parentOf.get(id)!) : id);

  // A small line that crosses into a bigger one stands right after it.
  const outside = (inside: Set<string>, skip?: string) => [...inside].flatMap(id => [
    ...parents(id).map(tie => tie.parent), ...children(id).map(tie => tie.child),
  ]).filter(id => here(id) && !inside.has(id) && id !== skip);
  for (const top of [...tops]) {
    const own = branch(top);
    const partner = own.length > 3 ? undefined : outside(new Set(own)).map(topOf)[0];
    if (!partner || partner === top || branch(partner).length < own.length) continue;
    tops.splice(tops.indexOf(top), 1);
    tops.splice(tops.indexOf(partner) + 1, 0, top);
  }

  let slot = new Map<string, number>();
  let next = 0;
  const place = (id: string, first: boolean) => {
    const beside = besideOf(id);
    const before = beside.length > 1 || (beside.length === 1 && first);
    if (before) slot.set(beside[0], next++);
    const own = kids.get(id)!;
    if (!own.length) slot.set(id, next++);
    else {
      own.forEach((kid, index) => place(kid, index < (own.length - 1) / 2));
      slot.set(id, (slot.get(own[0])! + slot.get(own[own.length - 1])!) / 2);
    }
    const after = beside.length > 1 ? beside[1] : before ? undefined : beside[0];
    if (after) slot.set(after, next++);
  };
  const assign = () => { slot = new Map(); next = 0; tops.forEach(top => place(top, false)); };
  for (let pass = 0; pass < 6; pass += 1) {
    assign();
    const pull = (id: string, under: string) => {
      const inside = branch(id);
      const slots = inside.map(each => slot.get(each)!);
      const middle = (Math.min(...slots) + Math.max(...slots)) / 2;
      const away = outside(new Set(inside), under).map(each => slot.get(each)!);
      return away.length ? average(away) + (average(away) > middle ? 1000 : -1000) : middle;
    };
    for (const id of members) {
      const pulls = new Map(kids.get(id)!.map(kid => [kid, pull(kid, id)]));
      kids.get(id)!.sort((a, b) => pulls.get(a)! - pulls.get(b)!);
    }
  }
  assign();
  let end = next ? next + 0.7 : 0;
  alone.forEach(id => { slot.set(id, end); end += 1; });
  return { slot, tops, alone, under: id => kids.get(id) ?? [], drawnUnder: id => parentOf.get(id), size: Math.max(end, next) };
}

/** Everything a plant came from and everything that came from it, with the ties between. */
export interface Line { id: string; plants: Set<string>; ties: Set<string>; besides: Set<string>; besideTies: Set<string> }

export function lineOf(family: PlantFamily, id: string): Line {
  const walk = (from: string, step: (id: string) => string[]) => {
    const found = new Set<string>();
    const visit = (at: string) => step(at).forEach(next => { if (!found.has(next)) { found.add(next); visit(next); } });
    visit(from);
    return found;
  };
  const before = walk(id, at => family.parents(at).map(tie => tie.parent));
  const after = walk(id, at => family.children(at).map(tie => tie.child));
  const line: Line = { id, plants: new Set([id, ...before, ...after]), ties: new Set(), besides: new Set(), besideTies: new Set() };
  for (const tie of family.ties) {
    const older = tie.child === id || before.has(tie.child);
    const younger = after.has(tie.child) && (tie.parent === id || after.has(tie.parent));
    if (older || younger) line.ties.add(tieKey(tie));
    else if (after.has(tie.child)) { line.besideTies.add(tieKey(tie)); line.besides.add(tie.parent); }
  }
  return line;
}

/** The plants with the most children, the most first. */
export const greatParents = (family: PlantFamily, least = 3) =>
  [...family.plants.keys()].filter(id => family.children(id).length >= least)
    .sort((a, b) => family.children(b).length - family.children(a).length || family.plants.get(a)!.name.localeCompare(family.plants.get(b)!.name));
