/**
 * Brewing by Tea Type (/read/lessons?v=brewing), a lesson on Read's Lessons
 * shelf. Owner-only until Adrian flips 'brew-by-type' in lessonsLive.ts.
 *
 * Gongfu only: a gaiwan or a small clay pot, plenty of leaf, short pours, many
 * rounds. No large pot, no Western cup. Every brewing passage is the Wisdom
 * Base's own approved text, quoted by claim id (wisdomPassage.tsx), so the
 * numbers here are the numbers on each tea's Wisdom page and change with it.
 * The lesson's own words only frame them and say what they share, and every
 * line of that framing is drawn from those same passages.
 *
 * For Adrian: yellow tea is left out until the Wisdom Base has a yellow tea
 * page with a brewing section; the index dek was changed to match.
 */
import React from 'react';
import { ChapterHead } from '../read/immersive';
import { Kicker, LessonPage, LessonPhoto, Prose } from './lessonFrame';
import { WisdomLink, WisdomPassage } from './wisdomPassage';

/** Every passage this lesson quotes, in reading order. Exported for the lesson test. */
export const BREWING_CLAIMS = [
  'green:brewing',
  'white:brewing',
  'oolong:brewing',
  'taiwan-oolong:brewing',
  'tieguanyin:brewing',
  'dancong:brewing',
  'yancha:brewing',
  'red:brewing',
  'dark:brewing',
  'liu-bao:brewing',
  'dark:brewing-pressed',
  'sheng:brewing',
  'shou:brewing',
  'sheng:brewing-pressed',
] as const;

const more = [
  { to: '/read/ritual', kicker: 'The Ritual', title: 'Seven Steeps', blurb: 'The same leaves, brewed seven ways.' },
  { to: '/read/field-study', kicker: 'Field Study', title: 'The Water Before the Leaf', blurb: 'The overlooked half of every cup.' },
  { to: '/read/tasting', kicker: 'Tasting', title: 'The Vocabulary of Taste', blurb: 'A turning wheel of everything a cup can say.' },
];

const BrewingByType: React.FC = () => (
  <LessonPage
    slug="lesson-brewing"
    title="Brewing by Tea Type"
    description="How to brew each kind of tea gongfu: a gaiwan or small clay pot, plenty of leaf, short pours and many rounds, from green tea to aged pu'er."
    cover={{
      kicker: 'Lessons · Practise',
      title: 'Brewing',
      italic: 'by tea type',
      lede: 'One small pot, plenty of leaf, short pours. What changes from tea to tea is the heat of the water and how long you wait.',
      drawing: 'gaiwan',
      photo: '/photos/lessons/soon-brew.webp',
      photoY: 0.6,
    }}
    more={more}
  >
    <div style={{ height: 'clamp(3.5rem,8vw,6rem)' }} />
    <Prose lead>
      <p>Every tea in this lesson is brewed gongfu. That means a gaiwan or a small clay pot, more leaf than you expect, water poured on and off again in seconds, and the same leaf brewed round after round until it has nothing left to give.</p>
    </Prose>
    <Prose>
      <p>The numbers below come straight from each tea's page in the <WisdomLink pageId="oolong">Wisdom Base</WisdomLink>. Treat them as where to begin. Your leaf, your water and your pot will move them a little, and the cup tells you which way.</p>
    </Prose>

    <ChapterHead part={1} title="What every tea shares" id="shared" />
    <Prose>
      <p>Weigh the leaf. Most of these teas take about 5 to 7 grams to 100 ml, and green tea a little less. White tea is light and bulky, so a spoon will mislead you there more than anywhere.</p>
      <p>Warm everything first. For oolong, dark tea and pu'er, give the leaf a quick rinse and pour it away: it wakes the leaf, and for dark tea and pu'er it carries off dust and storage smell. Red tea needs no rinse, or only a quick one.</p>
      <p>Start short and lengthen. The first pours are counted in seconds, and you add a few seconds each round as the leaf opens and tires.</p>
      <p>When a cup turns harsh or bitter, pour sooner before you touch the heat. With green tea, cooling the water helps too. And drain the pot completely each time, or the leaf keeps stewing in what is left and the next cup turns bitter.</p>
    </Prose>
    <LessonPhoto slot="shared-pour" drawing="cups" alt="Tea poured into small cups" />

    <ChapterHead part={2} title="Green and white" id="green-white" />
    <Prose>
      <p>These are the two teas that most often want water below the boil. Green tea's leaf has been heated to keep it green, and hotter water scalds it. White tea's leaf has only been withered and dried, and the more delicate it is, the cooler the water.</p>
    </Prose>
    <WisdomPassage claimId="green:brewing" heading="Green tea" />
    <WisdomPassage claimId="white:brewing" heading="White tea" />

    <ChapterHead part={3} title="Oolong" id="oolong" />
    <Prose>
      <p>Oolong is where gongfu brewing feels most at home. The leaf is rolled tight, so it needs water at or near the boil to open, and a good one gives you many rounds. The four families each have their own habits, and their pages say so.</p>
    </Prose>
    <WisdomPassage claimId="oolong:brewing" heading="Oolong" />
    <Kicker id="oolong-families">The four families</Kicker>
    <WisdomPassage claimId="taiwan-oolong:brewing" heading="Taiwan oolong" compact />
    <WisdomPassage claimId="tieguanyin:brewing" heading="Tieguanyin" compact />
    <WisdomPassage claimId="dancong:brewing" heading="Phoenix Dancong" compact />
    <WisdomPassage claimId="yancha:brewing" heading="Wuyi rock tea" compact />

    <ChapterHead part={4} title="Red" id="red" />
    <Prose>
      <p>Red tea is what English calls black tea. It brews well gongfu with quick pours, and left too long it turns bitter and drying.</p>
    </Prose>
    <WisdomPassage claimId="red:brewing" heading="Red tea" />

    <ChapterHead part={5} title="Dark tea and pu'er" id="dark-puer" />
    <Prose>
      <p>Dark tea and ripe pu'er take water at a full boil, and young raw pu'er a little off it. A clay pot that holds the heat helps all of them. Many come pressed into cakes, bricks or baskets, so the first thing to learn is how to take the leaf off without crumbling it.</p>
    </Prose>
    <WisdomPassage claimId="dark:brewing" heading="Dark tea" />
    <WisdomPassage claimId="liu-bao:brewing" heading="Liu Bao" compact />
    <WisdomPassage claimId="dark:brewing-pressed" heading="Breaking a pressed dark tea" compact />
    <WisdomPassage claimId="sheng:brewing" heading="Raw pu'er" />
    <WisdomPassage claimId="shou:brewing" heading="Ripe pu'er" compact />
    <WisdomPassage claimId="sheng:brewing-pressed" heading="Breaking a pressed cake" compact />
    <LessonPhoto slot="pressed-cake" drawing="leaf" alt="Leaf eased off a pressed cake with a pick" />

    <ChapterHead part={6} title="Aged teas" id="aged" />
    <Prose>
      <p>Every aged tea in the Wisdom Base takes water at a full boil, and most of them do best in a clay pot that holds the heat. Here is what each one adds to that.</p>
      <p>Aged white tea and white cakes take boiling water and a quick rinse; keep the first pours short and lengthen them as the pressed leaf opens (<WisdomLink pageId="white">White tea</WisdomLink>).</p>
      <p>Aged oolong, whether it is <WisdomLink pageId="yancha">Wuyi rock tea</WisdomLink>, <WisdomLink pageId="tieguanyin">Tieguanyin</WisdomLink> or <WisdomLink pageId="taiwan-oolong">Taiwan oolong</WisdomLink>, takes a full boil, in a clay pot that holds the heat.</p>
      <p>Aged raw pu'er wants the pot warmed right through, a rinse or two, and a little patience: it often opens up after the first few cups (<WisdomLink pageId="sheng">Raw pu'er</WisdomLink>). Aged ripe pu'er wants the full boil kept up all session, since steady heat brings out its aged aroma (<WisdomLink pageId="shou">Ripe pu'er</WisdomLink>).</p>
      <p>Old Liu Bao can take a second rinse of up to 10 seconds, and a well-stored one gives fifteen or twenty infusions (<WisdomLink pageId="liu-bao">Liu Bao</WisdomLink>).</p>
    </Prose>
  </LessonPage>
);

export default BrewingByType;
