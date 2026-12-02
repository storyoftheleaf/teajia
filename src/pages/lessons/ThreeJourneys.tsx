/**
 * Three Journeys (/read/lessons?v=journeys), a lesson on Read's Lessons
 * shelf: three guided tastings, step by step. Owner-only until Adrian flips
 * 'journeys' in lessonsLive.ts.
 *
 * Gongfu only. What each tea is, how it is brewed and what people notice in
 * it are the Wisdom Base's own approved passages, quoted by claim id
 * (wisdomPassage.tsx); the steps only put them in an order to taste.
 *
 * This replaces the three journeys that were sample copy in
 * src/data/curatedCollections.ts (their brewing numbers disagreed with the
 * Wisdom Base). The same three subjects are kept: a first session, the range
 * of oolong, and pu'er with time.
 *
 * For Adrian: each step names a kind of tea, not one of the shop's teas. If
 * you want a step to point at a tea you stock, say which, and it can open
 * that tea's shop page the way Six Foundations does.
 */
import React from 'react';
import { ChapterHead } from '../read/immersive';
import { LessonPage, LessonPhoto, LessonStep, Prose, ProseLink } from './lessonFrame';
import { WisdomLink, WisdomPassage } from './wisdomPassage';

/** Every Wisdom passage this lesson quotes. Exported for the lesson test. */
export const JOURNEY_CLAIMS = [
  'tieguanyin:brewing', 'tieguanyin:common-impressions',
  'oolong:families', 'oolong:oxidation-and-roast',
  'taiwan-oolong:high-mountain', 'taiwan-oolong:common-impressions',
  'dancong:common-impressions', 'yancha:common-impressions',
  'shou:age-young', 'shou:common-impressions',
  'sheng:age-young', 'sheng:common-impressions',
  'sheng:ageing', 'sheng:notice-aged',
] as const;

const more = [
  { to: '/read/ritual', kicker: 'The Ritual', title: 'Seven Steeps', blurb: 'The same leaves, brewed seven ways.' },
  { to: '/read/tasting', kicker: 'Tasting', title: 'The Vocabulary of Taste', blurb: 'A turning wheel of everything a cup can say.' },
  { to: '/read/rock-remembers', kicker: 'Conversation', title: 'The Rock Remembers', blurb: 'A Wuyi rock-tea roaster on fire, patience & lineage.' },
];

const ThreeJourneys: React.FC = () => (
  <LessonPage
    slug="lesson-journeys"
    title="Three Journeys"
    description="Three guided gongfu tastings, step by step: a first session, the four families of oolong, and pu'er with time."
    cover={{
      kicker: 'Lessons · Practise',
      title: 'Three',
      italic: 'journeys',
      lede: 'Three guided tastings, step by step. Each one puts teas in an order that teaches your palate something.',
      drawing: 'cups',
      photo: '/photos/lessons/soon-journeys.webp',
      photoY: 0.36,
    }}
    more={more}
  >
    <div style={{ height: 'clamp(3.5rem,8vw,6rem)' }} />
    <Prose lead>
      <p>The quickest way to learn a tea is to taste it beside another one, or to taste the same leaf change from round to round. These three journeys do both.</p>
    </Prose>
    <Prose>
      <p>Take them slowly. Each one is a session or a few, and they are better shared. Every tea in them is brewed gongfu, with the numbers from its own page in the Wisdom Base, and <ProseLink to="/read/lessons?v=brewing">Brewing by Tea Type</ProseLink> has them all in one place.</p>
    </Prose>

    {/* ── Journey one ─────────────────────────────────────────────────── */}
    <ChapterHead part={1} title="A first session" id="first-session" />
    <Prose>
      <p>One tea, one gaiwan, and as many rounds as the leaf will give. <WisdomLink pageId="tieguanyin">Tieguanyin</WisdomLink> is a good first tea for this: its rolled leaf opens slowly, so every round tastes a little different from the last.</p>
    </Prose>
    <LessonStep n={1} title="Warm everything">
      <p>Pour boiling water through the gaiwan and into the cups, then empty them.</p>
    </LessonStep>
    <LessonStep n={2} title="Weigh the leaf">
      <p>About 7 grams in a gaiwan of 110 to 120 ml. It looks like too much. It is not.</p>
    </LessonStep>
    <LessonStep n={3} title="Rinse, and pour it away">
      <p>Water at or near the boil, poured on and straight off again. You do not drink it; it wakes the leaf.</p>
    </LessonStep>
    <LessonStep n={4} title="The first rounds">
      <p>Fill, wait 10 to 20 seconds, and pour every drop out into the cups. Drain the gaiwan completely each time, or the leaf keeps stewing and the next cup turns bitter.</p>
    </LessonStep>
    <LessonStep n={5} title="Lengthen, and count">
      <p>Add 5 to 10 seconds each round. Smell the lid, taste, and notice what has moved since the last cup. A good Tieguanyin still has aroma in its seventh.</p>
    </LessonStep>
    <LessonStep n={6} title="Know when to stop">
      <p>When the cup is pale and quiet, the leaf has given you what it had. Stopping there, while it is still sweet, is part of the session.</p>
    </LessonStep>
    <WisdomPassage claimId="tieguanyin:brewing" heading="Brewing Tieguanyin" />
    <WisdomPassage claimId="tieguanyin:common-impressions" heading="In the cup" compact />
    <LessonPhoto slot="journey-first" drawing="gaiwan" alt="A gaiwan with rolled leaf opening" />

    {/* ── Journey two ─────────────────────────────────────────────────── */}
    <ChapterHead part={2} title="Across oolong" id="oolong" />
    <Prose>
      <p>Oolong covers a wide range: some sit close to green tea and some close to red. Four families make most of it, and tasting one from each, from the lightest to the most roasted, shows you the whole range.</p>
    </Prose>
    <WisdomPassage claimId="oolong:families" heading="The four families" />
    <LessonStep n={1} title={<WisdomLink pageId="taiwan-oolong">Taiwan high mountain oolong</WisdomLink>}>
      <p>Start at the light end: lightly oxidised, rolled into balls, barely roasted. Give the first steep a little longer so the balls can open.</p>
    </LessonStep>
    <WisdomPassage claimId="taiwan-oolong:high-mountain" heading="High mountain tea" compact />
    <WisdomPassage claimId="taiwan-oolong:common-impressions" heading="In the cup" compact />
    <LessonStep n={2} title={<WisdomLink pageId="tieguanyin">Tieguanyin</WisdomLink>}>
      <p>Also ball-rolled, and in its light style also lightly oxidised. Taste it against the first and look for the orchid.</p>
    </LessonStep>
    <WisdomPassage claimId="tieguanyin:common-impressions" heading="In the cup" compact />
    <LessonStep n={3} title={<WisdomLink pageId="dancong">Phoenix Dancong</WisdomLink>}>
      <p>Strip-rolled, and named for its aroma, which comes from the bush itself. Pour almost as soon as the gaiwan is full.</p>
    </LessonStep>
    <WisdomPassage claimId="dancong:common-impressions" heading="In the cup" compact />
    <LessonStep n={4} title={<WisdomLink pageId="yancha">Wuyi rock tea</WisdomLink>}>
      <p>End with the roast. Wuyi tea is usually the most oxidised and most roasted of the four. Water at a full boil, plenty of leaf, and short first steeps.</p>
    </LessonStep>
    <WisdomPassage claimId="yancha:common-impressions" heading="In the cup" compact />
    <Prose>
      <p style={{ marginTop: '2rem' }}>Roast and oxidation are two separate choices, which is why a lightly oxidised tea can still be roasted hard.</p>
    </Prose>
    <WisdomPassage claimId="oolong:oxidation-and-roast" heading="Oxidation and roast" compact />

    {/* ── Journey three ───────────────────────────────────────────────── */}
    <ChapterHead part={3} title="Pu'er and time" id="puer" />
    <Prose>
      <p>Pu'er is the tea where time is an ingredient. Ripe pu'er is piled to reach in weeks the dark, mellow cup that raw pu'er takes years to find. Taste the two branches young, then taste raw pu'er with age on it, and you will know what the years do.</p>
    </Prose>
    <LessonStep n={1} title={<WisdomLink pageId="shou">Ripe pu'er</WisdomLink>}>
      <p>Begin with the forgiving one. Water at a full boil, a rinse or two until the wet leaf smells clean, and quick first steeps.</p>
    </LessonStep>
    <WisdomPassage claimId="shou:common-impressions" heading="In the cup" compact />
    <WisdomPassage claimId="shou:age-young" heading="When it is young" compact />
    <LessonStep n={2} title={<WisdomLink pageId="sheng">Young raw pu'er</WisdomLink>}>
      <p>Now the other branch, a few years old at most. Water a little off the boil, and watch the third to fifth steeps, where pressed leaf comes apart and the cup can get stronger.</p>
    </LessonStep>
    <WisdomPassage claimId="sheng:age-young" heading="When it is young" compact />
    <WisdomPassage claimId="sheng:common-impressions" heading="In the cup" compact />
    <LessonStep n={3} title={<WisdomLink pageId="sheng">Raw pu'er with age</WisdomLink>}>
      <p>Last, the same kind of tea after years in storage. A full boil, the pot warmed right through, and patience: it often opens up after the first few cups. Taste it with the young one in mind.</p>
    </LessonStep>
    <WisdomPassage claimId="sheng:ageing" heading="What the years do" compact />
    <WisdomPassage claimId="sheng:notice-aged" heading="In the cup" compact />
    <LessonPhoto slot="journey-puer" drawing="pot" alt="A small clay pot for aged pu'er" />
  </LessonPage>
);

export default ThreeJourneys;
