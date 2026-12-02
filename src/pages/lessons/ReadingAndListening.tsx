/**
 * Reading and Listening (/read/lessons?v=reading), a lesson on Read's Lessons
 * shelf: books, writers and voices worth an evening. Owner-only until Adrian
 * flips 'reading' in lessonsLive.ts.
 *
 * Nothing here is invented. The reading is the writing the Wisdom Base itself
 * leans on: each source is read from the Wisdom registry by its id, with its
 * real title, writer and address, and the Wisdom pages that cite it. The
 * voices are Teajia's own conversations in Read, shown through Read's publish
 * gate, so a visitor never sees a conversation that is not published.
 *
 * This replaces src/data/readingListening.ts, whose books and podcasts were
 * sample entries nobody had chosen.
 *
 * For Adrian: two parts wait for you. Your own shelf (the books you would hand
 * someone at the start) and anything to listen to (a podcast, a recording, the
 * films). Each has a frame here, drawn as a line drawing, ready for a photo;
 * the words come once you name the titles.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { C, F, S, ChapterHead, visibleMoreLinks, type MoreLink } from '../read/immersive';
import { isArticleVisible, useIsReadOwner, useReadPublishState } from '../read/publishGate';
import { LessonPage, LessonPhoto, Prose, ProseLink } from './lessonFrame';
import { wisdomSource } from './wisdomPassage';

/** The writing the Wisdom Base cites, in the groups the lesson reads them in. Exported for the lesson test. */
export const READING_GROUPS: { title: string; line: string; sources: string[] }[] = [
  {
    title: 'Where pu’er grows',
    line: 'TeaDB’s walk through Yunnan’s pu’er regions, one area at a time.',
    sources: ['teadb-yunnan-overview', 'teadb-menghai-county', 'teadb-greater-yiwu', 'teadb-lincang'],
  },
  {
    title: 'Raw and ripe',
    line: 'The two branches of pu’er, raw and ripe, and what young raw pu’er is.',
    sources: ['teaguardian-raw-cooked-puer', 'marshaln-young-puer-2013', 'white2tea-ripe-puer'],
  },
  {
    title: 'History and the trade',
    line: 'Where these teas came from, who carried them, and who drew the boxes they came in.',
    sources: ['ctma-puer-history-2021', 'guangxi-archives-liubao', 'ma-zhefeng-mahei-road', 'puer-magazine-jixing-design'],
  },
];

/** Teajia's own conversations, through Read's publish gate. */
const VOICES: MoreLink[] = [
  { to: '/read/porcelain-and-tea', kicker: 'Conversation', title: 'Porcelain and Tea', blurb: 'Old tea ware, lacquer, and a restorer at the foot of the Wuyi Mountains.' },
  { to: '/read/rock-remembers', kicker: 'Conversation', title: 'The Rock Remembers', blurb: 'A Wuyi rock-tea roaster on fire, patience & lineage.' },
  { to: '/read/earth-water-fire', kicker: 'Conversation', title: 'Earth, Water, Fire', blurb: 'A Jingdezhen potter on the vessels that hold the tea.' },
];

const more: MoreLink[] = [
  { to: '/read/history', kicker: 'History', title: 'Ten Thousand Mornings', blurb: 'Five thousand years of tea, along one line.' },
  { to: '/read/atlas', kicker: 'Geography', title: 'A Map of Mountains', blurb: 'An atlas of where the great teas are born.' },
];

const ROW: React.CSSProperties = { padding: '1rem 0', borderBottom: '1px solid rgb(var(--tj-read-gold-rgb) / 0.12)' };
const META: React.CSSProperties = { fontFamily: F.ui, fontSize: 'var(--fs-ui-11)', letterSpacing: '0.16em', textTransform: 'uppercase', color: C.dim };

const SourceRow: React.FC<{ sourceId: string }> = ({ sourceId }) => {
  const found = wisdomSource(sourceId);
  if (!found) return null;
  const { source, citedOn } = found;
  const by = [source.author, source.publisher].filter(Boolean).join(', ');
  return (
    <li style={ROW} data-source={sourceId}>
      <a href={source.url} target="_blank" rel="noopener noreferrer" className="tj-explore-link" style={{ fontFamily: F.display, fontSize: 'var(--fs-ui-22)', lineHeight: 1.2, color: C.ink, textDecoration: 'none' }}>
        {source.title}
      </a>
      <div style={{ ...META, marginTop: '0.35rem' }}>{by}</div>
      {citedOn.length > 0 && (
        <div style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: 'var(--fs-ui-14)', color: C.taupe, marginTop: '0.35rem' }}>
          {'Read for '}
          {citedOn.map((page, i) => (
            <React.Fragment key={page.href}>
              {i > 0 && (i === citedOn.length - 1 ? ' and ' : ', ')}
              <Link to={page.href} className="tj-explore-link" style={{ color: C.gold, textDecoration: 'none' }}>{page.label}</Link>
            </React.Fragment>
          ))}
          {' in the Wisdom Base'}
        </div>
      )}
    </li>
  );
};

const Voices: React.FC = () => {
  const isOwner = useIsReadOwner();
  const { states } = useReadPublishState();
  const visible = visibleMoreLinks(VOICES, isOwner, states);
  if (visible.length === 0) return null;
  return (
    <ul data-reveal style={{ maxWidth: 640, margin: '0 auto', padding: '0 1.5rem', listStyle: 'none' }}>
      {visible.map(voice => {
        const draft = !isArticleVisible(voice.to, false, states);
        return (
          <li key={voice.to} style={{ ...ROW, opacity: draft ? 0.5 : 1 }}>
            <Link to={voice.to} className="tj-explore-link" style={{ fontFamily: F.display, fontSize: 'var(--fs-ui-22)', lineHeight: 1.2, color: C.ink, textDecoration: 'none' }}>{voice.title}</Link>
            <div style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: S.aside, color: C.taupe, marginTop: '0.25rem' }}>{voice.blurb}</div>
            {draft && <div style={{ ...META, color: C.gold, marginTop: '0.35rem' }}>Draft</div>}
          </li>
        );
      })}
    </ul>
  );
};

const ReadingAndListening: React.FC = () => (
  <LessonPage
    slug="lesson-reading"
    title="Reading and Listening"
    description="Books, writers and voices worth an evening: the writing the Wisdom Base reads, and Teajia's own conversations."
    cover={{
      kicker: 'Lessons · Go further',
      title: 'Reading',
      italic: 'and listening',
      lede: 'Books and voices worth your evenings, for the hours between sessions.',
      drawing: 'book',
    }}
    more={more}
  >
    <div style={{ height: 'clamp(3.5rem,8vw,6rem)' }} />
    <Prose lead>
      <p>The best way to learn tea is at a table, with a pot and someone who knows it. The next best is reading the people who have spent years at one.</p>
    </Prose>
    <Prose>
      <p>Everything on this list is something the <ProseLink to="/wisdom">Wisdom Base</ProseLink> itself reads. Next to each one are the pages it helped write, so you can read the source and then see what we made of it.</p>
    </Prose>

    <ChapterHead part={1} title="Reading" id="reading" />
    {READING_GROUPS.map(group => (
      <section key={group.title} data-reveal style={{ maxWidth: 640, margin: 'clamp(2rem,5vw,3rem) auto 0', padding: '0 1.5rem' }}>
        <h3 style={{ fontFamily: F.ui, fontWeight: 500, fontSize: 'var(--fs-ui-12)', letterSpacing: '0.22em', textTransform: 'uppercase', color: C.gold, margin: 0 }}>{group.title}</h3>
        <p style={{ fontFamily: F.body, fontStyle: 'italic', fontSize: S.aside, lineHeight: 1.5, color: C.taupe, margin: '0.5rem 0 0.25rem' }}>{group.line}</p>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {group.sources.map(id => <SourceRow key={id} sourceId={id} />)}
        </ul>
      </section>
    ))}
    <div style={{ marginTop: 'clamp(2.5rem,6vw,4rem)' }}>
      <LessonPhoto slot="shelf" drawing="book" alt="Books on the shelf" />
    </div>

    <ChapterHead part={2} title="Voices" id="voices" />
    <Prose>
      <p>Teajia's conversations, with the people who make tea and the things it is poured from, in their own words.</p>
    </Prose>
    <Voices />

    <ChapterHead part={3} title="Listening" id="listening" />
    <LessonPhoto slot="listening" drawing="cups" alt="Listening at the tea table" />
  </LessonPage>
);

export default ReadingAndListening;
