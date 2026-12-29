import type { TeaDiscoveryProfile } from './types';
import type { ObservedPalate } from './evolution';
import { wisdomPageHref } from '../../wisdom/reference/pageHref';
import { YIXING_CLAY_PATH } from '../../wisdom/yixingClays';

/* ───────────────────────────────────────────────────────────────────────────
   Recommendations, turn the profile into a few tailored next steps with a
   plain "why this" line. v1 routes to the section surfaces (/wisdom, /shop,
   journal) with personalized framing matched to level + flavor + brewing;
   per-article and per-product deep links can slot in later behind the same
   shape (see docs/TEA_DISCOVERY.md Phase 2).
   ─────────────────────────────────────────────────────────────────────────── */

export interface Recommendation {
  kind: 'learn' | 'shop' | 'practice';
  title: string;
  rationale: string;
  to: string;
}

/** The shop's own types for each family, so "Teas to try" opens only those teas. */
const FLAVOR_TYPES: Record<string, string> = {
  light: 'Green,White',
  roasted: 'Oolong',
  deep: 'Shou Puer,Sheng Puer,Shou,Sheng,Dark',
};

/** The Wisdom page that explains the family they lean toward: a lesson they have not already come from. */
const FLAVOR_LESSON: Record<string, { title: string; to: string }> = {
  light: { title: 'What green tea is', to: wisdomPageHref('green', 'tea_family')! },
  roasted: { title: 'What oolong is', to: wisdomPageHref('oolong', 'tea_family')! },
  deep: { title: 'What pu’er is', to: wisdomPageHref('puer', 'tea_family')! },
};

const FLAVOR_FAMILY: Record<string, string> = {
  light: 'green & white teas',
  roasted: 'roasted oolongs',
  deep: 'puerh & dark teas',
  unsure: 'a flight across styles',
};

export function recommend(profile: TeaDiscoveryProfile, observed?: ObservedPalate): Recommendation[] {
  const recs: Recommendation[] = [];
  const statedFlavor = (profile.answers.flavor as string) || 'unsure';
  const brew = (profile.answers.brew as string) || '';

  // Once there's real signal, lead with what they actually drink, not what they
  // first guessed, this is the evolution loop reaching the recommendations.
  const fromBehavior = !!(observed?.hasEnoughSignal && observed.flavorLean);
  const flavor = fromBehavior ? (observed!.flavorLean as string) : statedFlavor;

  // 1. Learn, matched to where they are in the practice.
  if (profile.level === 'curious') {
    recs.push({
      kind: 'learn',
      title: FLAVOR_LESSON[flavor]?.title ?? 'The kinds of tea',
      rationale: FLAVOR_LESSON[flavor] ? 'How it is made, and the teas that belong to it.' : 'Seven families, and the teas that belong to each.',
      to: FLAVOR_LESSON[flavor]?.to ?? '/wisdom/types',
    });
  } else if (profile.level === 'practicing') {
    recs.push({
      kind: 'learn',
      title: 'Flavor & origins',
      rationale: 'You already brew at home. Go deeper into why terroir and processing taste the way they do.',
      to: '/wisdom/regions',
    });
  } else {
    recs.push({
      kind: 'learn',
      title: 'The clay of your teapot',
      rationale: 'The Yixing clays: their colors, where they were dug and how they were fired.',
      to: YIXING_CLAY_PATH,
    });
  }

  // 2. Shop, matched to their flavor leaning (observed if we have it, else stated).
  const family = FLAVOR_FAMILY[flavor] ?? FLAVOR_FAMILY.unsure;
  recs.push({
    kind: 'shop',
    title: `Teas to try: ${family}`,
    rationale: fromBehavior
      ? 'Based on what you’ve been drinking lately.'
      : flavor === 'unsure'
        ? 'Not sure yet? Start broad and let your palate decide.'
        : `Because you’re drawn to ${family}.`,
    to: FLAVOR_TYPES[flavor] ? `/shop?${new URLSearchParams({ type: FLAVOR_TYPES[flavor] })}` : '/shop',
  });

  // 3. Practice, ties into the deepening loop; framed by how they brew today.
  recs.push({
    kind: 'practice',
    title: 'Begin a tasting journal',
    rationale: brew === 'teabag' || brew === 'bowl'
      ? 'A simple way to start noticing what’s really in the cup.'
      : 'Keep a record as your palate sharpens. Your profile deepens from it.',
    to: '/account/journal',
  });

  return recs;
}
