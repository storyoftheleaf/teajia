/**
 * Adrian Rasmussen: Just Leaf and Water (title Adrian's, 2026-12-05).
 *
 * Built from two short films Andrei Topli made at Adrian's tea table
 * (Adrian, 2026-12-05: "an article about tea that I can use the transcripts
 * from my videos, talk a little bit about why this site was born and put some
 * of my pictures in it"):
 *
 *   - "Tea Story: What Tea teaches us about Being Human", youtu.be/HR_BSDiCcqU
 *   - "My First Tea Memory", youtu.be/kcvLGj0TDgM
 *
 * Every answer and large line is Adrian's, from the films' captions (kept on
 * his Mac at teajia-photos/films/transcripts), lightly trimmed of "uh" and
 * repeats. The telling lines (`n`), the intro and the close are Andrei's own
 * words from the films' descriptions. Nothing here was written for him.
 *
 * Films: both play inside the story, from YouTube, where their moment falls;
 * the cover's Watch button plays the longer one. The first film's caption is Adrian's, from the film; the second's is
 * Andrei's, from its description.
 *
 * Photographs: Adrian's own keepers (teajia-photos/site-pool), given the one
 * porcelain grade (scripts/photo-grade-porcelain.py). Proposed for his yes.
 */
import type { ConversationSpec, Shot } from '../spec';

const shots = {
  // The cover Adrian chose for this piece (2026-12-06), graded with the rest.
  portrait: { slot: 'cover', file: 'adrian-pouring-light.jpg', alt: 'Adrian pouring tea at a low wooden table, morning light on the wall behind him', x: 0.45, y: 0.65 },
  puerhCake: { slot: 'puerh-cake', file: 'puerh-cake.jpg', alt: 'An old pu’er cake on a tray, its paper wrapper opened beside it', y: 0.6 },
  darkCup: { slot: 'dark-cup', file: 'dark-cup.jpg', alt: 'A cup of dark tea on a saucer, on worn wood' },
  sharing: { slot: 'sharing', file: 'sharing.jpg', alt: 'A guest lifting a cup at the tea table' },
  candle: { slot: 'candle', file: 'candle.jpg', alt: 'A tea table by candlelight, a teapot in shadow' },
  cupInHands: { slot: 'cup-in-hands', file: 'cup-in-hands.jpg', alt: 'Two hands holding a small cup of tea' },
  stainedTable: { slot: 'stained-table', file: 'stained-table.jpg', alt: 'A blue and white cup on a stained, worn tea table' },
  yixingPot: { slot: 'yixing-pot', file: 'yixing-pot.jpg', alt: 'A Yixing clay teapot on a bamboo mat' },
  potShadow: { slot: 'pot-shadow', file: 'pot-shadow.jpg', alt: 'A teapot in silhouette, carved shadows rising behind it', y: 0.7 },
} satisfies Record<string, Shot>;

export const longWayToTheCup: ConversationSpec = {
  slug: 'essay',
  path: '/read/essay',
  images: '/read/essay/',
  source: 'Films - Adrian Rasmussen (HR_BSDiCcqU, kcvLGj0TDgM).md',
  pageTitle: 'Adrian Rasmussen · Just Leaf and Water · Teajia',
  title: ['Just Leaf', 'and Water'],
  dek: 'What tea teaches, from a father’s morning pu’er to a stained tea table.',
  // The cover's words are Adrian's own, given for the opening (2026-12-06).
  hook: 'Something so simple ==can be so much.==',
  subject: { name: 'Adrian Rasmussen', role: 'Tea curator', href: '/people/adrian-rasmussen' },
  speakers: { author: 'Andrei', subject: 'Adrian' },
  form: 'story',
  author: {
    name: 'Andrei Topli',
    links: [
      { label: 'Film: What tea teaches us', href: 'https://youtu.be/HR_BSDiCcqU' },
      { label: 'Film: My first tea memory', href: 'https://youtu.be/kcvLGj0TDgM' },
    ],
  },
  portrait: shots.portrait,
  coverFilm: { video: 'HR_BSDiCcqU', label: 'Watch the film' },
  intro: 'A lovely morning. As the sun rose, light spilled across the table, revealing the stains of tea on the wooden table. Years of pouring and living, each stain a different story. Adrian brewed a strong 1970s pu’er, and for the first few pours, we sat in silence.',
  opening: [],
  parts: [
    {
      title: 'The first cup',
      opener: shots.puerhCake,
      blocks: [
        { kind: 'a', id: 'p1-a1', text: 'When I was six years old, my dad would wake up every morning and brew the thickest cup of pu’er. Every morning I would wake up and smell this thick, rich pu’er. Those are some of my earliest childhood memories.' },
        { kind: 'a', id: 'p1-a2', text: 'But when I tried the tea, it was far too bitter for a six-year-old. It was this thick, rich, intense, deep, dark, over-brewed, over-steeped pu’er. Now, I love to make pu’er that way. But when I was six, it wasn’t my thing.' },
        { kind: 'film', id: 'p1-f1', video: 'kcvLGj0TDgM', name: 'My First Tea Memory', length: '1:13', text: '“From a very early age, I have these memories of this in my life.”' },
        { kind: 'n', id: 'p1-n1', text: 'Decades later, we shared a tea table with him and his father.' },
        {
          kind: 'side',
          shot: shots.darkCup,
          blocks: [
            { kind: 'a', id: 'p1-a3', text: 'Now I have the opportunity to open up and share a deeper tea journey with my father, where he’s getting to discover how to brew it, and the nuances of the tea.' },
          ],
        },
      ],
    },
    {
      title: 'A community of one',
      opener: shots.sharing,
      blocks: [
        { kind: 'film', id: 'p2-f1', video: 'HR_BSDiCcqU', name: 'What Tea Teaches Us', length: '3:44', text: 'Honest traces of time, and of the people that sat around this table.' },
        { kind: 'line', id: 'p2-l0', size: 'l', text: 'Tea is so much more than the ==physical leaf and water.==' },
        { kind: 'line', id: 'p2-l1', size: 'm', text: 'It’s actually the full ==community experience==, whether it’s a community of one, finding moments of silence, or your loved one, a group of friends, or a larger community.' },
        { kind: 'a', id: 'p2-a1', text: 'With tea, you really have time to sit and go deep, and connect to something that usually gets dominated by productivity and action.' },
        { kind: 'a', id: 'p2-a2', text: 'We find a way through action, through brewing, to commune with nature, and to take the time in our life to slow down. Get off the cell phone for a minute. Stop thinking about work, progress, our bank account, what we want to do in life. And we can start thinking about how we feel right now.' },
        {
          kind: 'side',
          shot: shots.cupInHands,
          flip: true,
          blocks: [
            { kind: 'a', id: 'p2-a3', text: 'What is true to this moment? How does this plant interact with my senses? What do I feel with my senses? How do I relate to imperfection?' },
          ],
        },
      ],
    },
    {
      title: 'Stains',
      opener: shots.stainedTable,
      blocks: [
        { kind: 'line', id: 'p3-l1', size: 'xl', text: 'I don’t really believe in ==perfection.==' },
        { kind: 'a', id: 'p3-a1', text: 'I feel like perfection is actually the complete embodied state of imperfection. So I love keeping my tea tables stained. I love using no coasters, so that when the tea spills on the table, it tells a story.' },
        { kind: 'line', id: 'p3-l2', size: 'l', text: 'You can almost read the stains of the splashes of water, and over the years you’ll see ==this painting emerge== from the life that happened.' },
        { kind: 'wide', shot: shots.candle, aspect: '4/5', narrow: true },
      ],
    },
    {
      title: 'Clouds and mountains',
      opener: shots.yixingPot,
      blocks: [
        { kind: 'a', id: 'p4-a1', text: 'This teapot was given to me by a Yixing master, an artist. Inside the lid, meeting the top, the clouds mirror the mountains. As above, so below, of sorts.' },
        { kind: 'a', id: 'p4-a2', text: 'In Chinese art they’re very, very understated. You could miss it if you didn’t really pay attention, if you were not present with it.' },
        { kind: 'a', id: 'p4-a3', text: 'Yixing is such a beautiful area and type of clay, because it’s literally raw ore, containing different minerals, which interact with the tea to do different things: smooth it, soften it, brighten it.' },
      ],
    },
  ],
  ending: {
    blocks: [
      { kind: 'a', id: 'e-a1', text: 'This is why Yixing is known as the best teapot. It actually interacts with the tea leaves. Instead of a glaze, a non-porous material, it’s fully porous.' },
    ],
    saying: { id: 'e-saying', text: '“The treasure is in the interaction, and ==how things interact together.==”' },
    shot: shots.potShadow,
    aspect: '3/4',
  },
  closing: 'Somewhere between the first and the last sip, we remembered: tea is not just a drink. It’s a ritual of return, to ourselves, to each other, to nature, to what’s already here. A ritual of slowing down and being present with life.',
  credit: [
    'Adrian’s words were spoken at his tea table, filmed by Andrei Topli, and lightly trimmed.',
  ],
  next: [
    { to: '/read/porcelain-and-tea', kicker: 'Conversation', title: 'Porcelain and Tea', blurb: 'Old tea ware, lacquer, and a restorer at the foot of the Wuyi Mountains.' },
    { to: '/read/lessons', kicker: 'Lessons', title: 'The practice', blurb: 'Discover your tea, then the practice, one step at a time.' },
  ],
  share: { line: 'p3-l2', photo: shots.stainedTable },
};
