/**
 * Six Foundations (/read/lessons?v=course), a lesson on Read's Lessons shelf:
 * leaf, water, origin, ceremony, vessel, culture, one short read each.
 * Owner-only until Adrian flips 'foundations' in lessonsLive.ts.
 *
 * What a tea is, where it grows and how it is brewed is never written here:
 * each part quotes the Wisdom Base's own approved passage by claim id
 * (wisdomPassage.tsx) and links to the page it came from. The lesson's words
 * only frame those passages, and every fact in the framing is drawn from them
 * or from Porcelain and Tea, whose words are Yan Jinwen's and Adrian's own.
 *
 * Each foundation keeps the id of the curriculum module it replaces (m1 to m6
 * in LEARN_CURRICULUM), so the teas Adrian links to a module in Manage,
 * Content Links, still appear at the end of that foundation.
 *
 * For Adrian: water has no page of its own in the Wisdom Base yet. Which water
 * you brew with (spring, filtered, how hard) is the part this lesson cannot
 * say until that page exists; for now Part two speaks only of heat, which the
 * brewing passages do cover.
 */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { C, F, ChapterHead } from '../read/immersive';
import { useProductReferences } from '../../components/reader/ProductReferences';
import { api } from '../../lib/api';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { LessonPage, LessonPhoto, LessonQuote, Prose, ProseLink, type DrawingKind } from './lessonFrame';
import { WisdomLink, WisdomPassage } from './wisdomPassage';

// ── The teas Adrian links to a foundation (Manage, Content Links, by module
// id). Each opens the shop's own page for that tea. Nothing renders until a
// tea is linked. ──────────────────────────────────────────────────────────────
const FoundationTeas: React.FC<{ moduleId: string }> = ({ moduleId }) => {
  const navigate = useNavigate();
  const teas = useProductReferences({ sourceId: moduleId, queryKey: 'module-products', fetcher: api.publicXref.modules }).slice(0, 3);
  if (teas.length === 0) return null;
  return (
    <div data-reveal style={{ maxWidth: 640, margin: 'clamp(1.5rem,4vw,2.5rem) auto 0', padding: '0 1.5rem' }}>
      <div style={{ fontFamily: F.ui, fontSize: 'var(--fs-ui-11)', fontWeight: 500, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.dim, marginBottom: '0.5rem' }}>
        Pour it yourself
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.25rem' }}>
        {teas.map(tea => (
          <button
            key={tea.id}
            type="button"
            onClick={() => navigate(buildPublicProductHref({ id: tea.id, slug: tea.slug }))}
            className="tj-explore-link tap-target"
            style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: 'none', border: 'none', cursor: 'pointer', fontFamily: F.display, fontSize: 'var(--fs-ui-20)', color: C.ink, textAlign: 'left' }}
          >
            {tea.image && <img src={tea.image} alt="" style={{ width: 36, aspectRatio: '1/1', objectFit: 'cover', borderRadius: 3, opacity: 0.85 }} />}
            {tea.name}
          </button>
        ))}
      </div>
    </div>
  );
};

/** The six parts, in order: their module id, title and the frame's drawing. Exported for the lesson test. */
export const FOUNDATIONS: { moduleId: string; id: string; title: string; drawing: DrawingKind }[] = [
  { moduleId: 'm1', id: 'leaf', title: 'The leaf', drawing: 'leaf' },
  { moduleId: 'm2', id: 'water', title: 'Water', drawing: 'water' },
  { moduleId: 'm3', id: 'origin', title: 'Origin', drawing: 'mountains' },
  { moduleId: 'm4', id: 'ceremony', title: 'Ceremony', drawing: 'cups' },
  { moduleId: 'm5', id: 'vessel', title: 'The vessel', drawing: 'gaiwan' },
  { moduleId: 'm6', id: 'culture', title: 'Culture', drawing: 'table' },
];

/** Every Wisdom passage this lesson quotes. Exported for the lesson test. */
export const FOUNDATION_CLAIMS = [
  'green:definition', 'white:definition', 'oolong:definition', 'red:definition', 'dark:definition', 'shou:definition',
  'fujian:why-diverse', 'yunnan:reading-labels',
  'guangdong:drinking-culture',
  'yancha:brewing',
  'dark:why', 'sichuan-dark:butter-tea',
] as const;

const more = [
  { to: '/read/leaf-to-liquor', kicker: 'The Craft of Tea', title: 'From Leaf to Liquor', blurb: 'How a single leaf becomes the six colours of tea.' },
  { to: '/read/atlas', kicker: 'Geography', title: 'A Map of Mountains', blurb: 'An atlas of where the great teas are born.' },
  { to: '/read/porcelain-and-tea', kicker: 'Conversation', title: 'Porcelain and Tea', blurb: 'Old tea ware, lacquer, and a restorer at the foot of the Wuyi Mountains.' },
  { to: '/read/history', kicker: 'History', title: 'Ten Thousand Mornings', blurb: 'Five thousand years of tea, along one line.' },
];

const part = (id: string) => {
  const index = FOUNDATIONS.findIndex(f => f.id === id);
  return { n: index + 1, ...FOUNDATIONS[index] };
};

const Foundation: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => {
  const f = part(id);
  return (
    <>
      <ChapterHead part={f.n} title={f.title} id={f.id} />
      {children}
      <div style={{ marginTop: 'clamp(1.5rem,4vw,2.5rem)' }}>
        <LessonPhoto slot={`foundation-${f.id}`} drawing={f.drawing} alt={f.title} />
      </div>
      <FoundationTeas moduleId={f.moduleId} />
    </>
  );
};

const SixFoundations: React.FC = () => (
  <LessonPage
    slug="lesson-foundations"
    title="Six Foundations"
    description="Six short reads for the start of a tea practice: the leaf, water, origin, ceremony, the vessel and culture."
    cover={{
      kicker: 'Lessons · Begin',
      title: 'Six',
      italic: 'foundations',
      lede: 'Leaf, water, origin, ceremony, vessel, culture. Six short reads, and each one opens a door into the Wisdom Base.',
      drawing: 'leaf',
    }}
    more={more}
  >
    <div style={{ height: 'clamp(3.5rem,8vw,6rem)' }} />
    <Prose lead>
      <p>You do not need all of this to enjoy a cup. But each of these six changes what is in it, and once you know them you start to taste them.</p>
    </Prose>
    <Prose>
      <p>Read them in order the first time. Each one is short, and each ends where the Wisdom Base picks up, so you can go as deep as you like and come back.</p>
    </Prose>

    <Foundation id="leaf">
      <Prose>
        <p>Every tea here starts as a fresh leaf. What makes it green, white, oolong, red or dark is what is done to it after picking: heated straight away, only withered and dried, let oxidise part of the way or all of it, or left to change in warmth and moisture after it is made.</p>
        <p>The names are confusing at first. Red tea is the one English calls black tea, and dark tea is the one Chinese calls hei cha, black tea. The Wisdom Base uses the Chinese names, so red tea is red tea there.</p>
      </Prose>
      <WisdomPassage claimId="green:definition" heading="Green" compact />
      <WisdomPassage claimId="white:definition" heading="White" compact />
      <WisdomPassage claimId="oolong:definition" heading="Oolong" compact />
      <WisdomPassage claimId="red:definition" heading="Red" compact />
      <WisdomPassage claimId="dark:definition" heading="Dark" compact />
      <Prose>
        <p style={{ marginTop: '1.5rem' }}><WisdomLink pageId="puer">Pu'er</WisdomLink> has two branches. Raw pu'er skips the pile and is usually aged for years; ripe pu'er is piled first, so it is ready to drink soon after it is made.</p>
      </Prose>
      <WisdomPassage claimId="shou:definition" heading="Ripe pu'er" compact />
    </Foundation>

    <Foundation id="water">
      <Prose>
        <p>Water is most of what is in the cup, and its heat is where most cups are won or lost. Brewed too hot or too cool, the same leaf gives you a different cup.</p>
        <p>Green tea wants water well below the boil, about 80 to 85°C, because hotter water scalds the tender leaf and draws out bitterness. Dark tea wants a full boil, because its dense leaf gives up its flavour slowly. Brew Liu Bao with water that is not boiling and the cup comes out thin and tastes more of storage than of tea. With Liu Bao, keep the kettle on the heat between pours.</p>
        <p>Every tea's own heat is in <ProseLink to="/read/lessons?v=brewing">Brewing by Tea Type</ProseLink>.</p>
      </Prose>
    </Foundation>

    <Foundation id="origin">
      <Prose>
        <p>Where a tea grows matters, and the <ProseLink to="/wisdom/regions">Wisdom Base</ProseLink> gives the places it knows their own pages. But a place never tells you what kind of tea is in front of you. Fujian alone makes oolong, white, red and green tea, from different plants, by different hands.</p>
        <p>So read a place on a label as context, and read the tea itself for what it is.</p>
      </Prose>
      <WisdomPassage claimId="fujian:why-diverse" heading="Fujian" compact />
      <WisdomPassage claimId="yunnan:reading-labels" heading="Reading a place on a label" compact />
    </Foundation>

    <Foundation id="ceremony">
      <Prose>
        <p>Every lesson here brews gongfu: a small pot or a gaiwan, plenty of leaf, pours of a few seconds, and the same leaf brewed round after round. Nothing about it is complicated. It asks only that you stay with the tea while it changes.</p>
        <p>It is also a way of sitting together. The pot is filled, the cups are filled for everyone, and the next round is already coming. <ProseLink to="/read/ritual">Seven Steeps</ProseLink> follows one session from the rinse to the last pale cup, and <ProseLink to="/read/lessons?v=journeys">Three Journeys</ProseLink> walks you through your own.</p>
      </Prose>
      <WisdomPassage claimId="guangdong:drinking-culture" heading="Gongfu at home, in Guangdong" compact />
    </Foundation>

    <Foundation id="vessel">
      <Prose>
        <p>Two vessels do almost all the work. A white porcelain gaiwan shows you the tea honestly, and a small clay pot holds the heat for the teas that want it: dark tea, ripe pu'er, and oolong or pu'er with age on it. The cups are small and have no handle.</p>
        <p>Old tea ware has a life of its own. Yan Jinwen mends it with lacquer at the foot of the Wuyi Mountains, so cups and pots that could no longer be used come back to the table.</p>
      </Prose>
      <WisdomPassage claimId="yancha:brewing" heading="Porcelain and clay, for Wuyi rock tea" compact />
      <LessonQuote who="Yan Jinwen" from={{ to: '/read/porcelain-and-tea', title: 'Porcelain and Tea' }}>
        “It’s very meaningful that they can continue to be with us now, on our tea tables or in our lives.”
      </LessonQuote>
    </Foundation>

    <Foundation id="culture">
      <Prose>
        <p>Tea has always travelled. <WisdomLink pageId="dark">Dark tea</WisdomLink> was pressed into bricks to survive months on the road to Tibet and Mongolia. <WisdomLink pageId="liu-bao">Liu Bao</WisdomLink> went down the river to Wuzhou and out by sea to the tin mines of Malaya. In Guangzhou it is still the pot on the table at yum cha.</p>
        <p>Wherever it went, people sat down around it.</p>
      </Prose>
      <WisdomPassage claimId="dark:why" heading="Why dark tea was made" compact />
      <WisdomPassage claimId="sichuan-dark:butter-tea" heading="Butter tea, in Tibet" compact />
      <LessonQuote who="Yan Jinwen" from={{ to: '/read/porcelain-and-tea', title: 'Porcelain and Tea' }}>
        “Tea is like an invisible language. Just like us, from different countries, but we can sit together because of tea.”
      </LessonQuote>
    </Foundation>
  </LessonPage>
);

export default SixFoundations;
