import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { Icons } from './components/Icons';
import { VideoEmbed } from './components/shared/VideoEmbed';
import { tableDoor } from './components/navSections';
import EditablePhoto from './pages/read/EditablePhoto';
import StoryEditorBar from './pages/read/StoryEditorBar';
import { StoryEditProvider, useLiveStoryEdit } from './pages/read/storyEdit';
import { CURATOR } from './lib/curator';

/** One of the page's photographs, droppable and framed in the shared editor while Adrian edits the page. */
const AboutPhoto: React.FC<{ name: string; y: number }> = ({ name, y }) => (
  <EditablePhoto slot={name} alt="" fill placeholderBg="var(--tea-elevated)" defaultPhoto={{ url: `/photos/about/${name}.webp`, y }} />
);

/** Adrian's own page on Teajia, and his studio for his own work. */
const ADRIAN_PAGE = CURATOR.href;
const ADRIAN_STUDIO = 'https://adrianrasmussen.com';

/** Adrian's own films on YouTube. */
const ADRIAN_FILMS = [
  { id: 'HR_BSDiCcqU', title: 'What tea teaches us about being human', line: 'A stained tea table, a teapot from a Yixing master, and why imperfection is the point.' },
  { id: 'kcvLGj0TDgM', title: 'My first tea memory', line: "Waking up at six to the smell of his father's morning puerh." },
] as const;

export default function AboutPage() {
  return <StoryEditProvider slug="about"><AboutContent /><StoryEditorBar corner /></StoryEditProvider>;
}

function AboutContent() {
  // While Adrian edits the photos, his card is a plain box, so a tap on the photo edits it instead of leaving.
  const editingPhotos = useLiveStoryEdit();
  const Card = editingPhotos ? 'div' : Link;
  /** What people do here, each a real page on the site (Adrian, 2026-11-30: "the function of it"). */
  const ways = [
    { title: 'Learn deeper', line: 'Stories, lessons, and every tea, place and word explained.', to: '/read' },
    { title: 'Sit down together', line: 'What happened at the tables, and the sessions coming up.', to: tableDoor() },
    { title: 'Find a space', line: 'Places to sit with tea, and a corner of your own.', to: '/tea-houses' },
    { title: 'Find a tea', line: 'Teas and teaware, found by hand and shared from the shelf.', to: '/shop' },
  ];
  return (
    <div className="animate-[fadeIn_0.6s_ease-out] max-w-3xl mx-auto px-4 md:px-6 pt-12 pb-24 pb-nav-gap-lg">
      <Helmet>
        <title>About · Teajia</title>
        <meta name="description" content="A space for people who love tea to learn deeper, share what they find, and stay connected wherever they are." />
      </Helmet>
      <header className="mb-12 md:mb-16 text-center">
        <p className="label-caps mb-3">About Teajia</p>
        <h1 className="h1 mb-4">Connected over tea, wherever you are.</h1>
        <p className="subtitle">A space for people who love tea to learn deeper and share what they find.</p>
      </header>

      <div className="relative aspect-[3/2] md:aspect-[16/7] bg-tea-elevated rounded-xl mb-12 md:mb-16 overflow-hidden border border-tea-border">
        <AboutPhoto name="hero" y={0.6} />
      </div>

      <section className="mb-16 md:mb-20 space-y-6">
        <p className="body-prose">
          Teajia is a space to support people on their journey with tea, and to keep them connected wherever they are on the planet: in China, in the United States, or travelling between.
        </p>
        <p className="body-light">
          People come together here around the love for tea. They spend time learning deeper, and they share the gifts they find along the way: a tea, a story, a table they sat at, a place worth sitting in.
        </p>
      </section>

      <section aria-label="What people do here" className="mb-16 md:mb-20 grid grid-cols-1 md:grid-cols-2 gap-4">
        {ways.map((way) => (
          <Link key={way.title} to={way.to} className="group block bg-tea-surface border border-tea-border rounded-xl p-5 hover:border-tea-gold focus-visible:outline-tea-gold">
            <h2 className="h3 mb-2 text-tea-text group-hover:text-tea-gold">{way.title}</h2>
            <p className="body-light">{way.line}</p>
          </Link>
        ))}
      </section>

      <div className="mb-16 md:mb-20 grid grid-cols-2 gap-3 md:gap-4">
        <div className="relative aspect-[4/3] bg-tea-elevated rounded-xl overflow-hidden border border-tea-border">
          <AboutPhoto name="pair-sourcing" y={0.62} />
        </div>
        <div className="relative aspect-[4/3] bg-tea-elevated rounded-xl overflow-hidden border border-tea-border">
          <AboutPhoto name="pair-session" y={0.55} />
        </div>
      </div>

      {/* Adrian, and the way to his own page and his space (2026-11-30: "You can have me and the connection to my space in here"). */}
      <section className="mb-16 md:mb-20 border-t border-tea-border pt-12 md:pt-16">
        <p className="label-caps mb-3">Who keeps it</p>
        <div className="flex flex-col md:flex-row gap-8 md:gap-12">
          <Card
            to={ADRIAN_PAGE}
            className="relative isolate w-full md:w-[240px] aspect-[3/2] md:aspect-[4/5] overflow-hidden bg-tea-elevated rounded-xl border border-tea-border shrink-0 flex flex-col justify-end p-6 hover:border-tea-gold focus-visible:outline-tea-gold"
            aria-label="Adrian Rasmussen"
          >
            <span className={editingPhotos ? "absolute inset-0 z-10" : "absolute inset-0 -z-20"}><AboutPhoto name="founder" y={0.45} /></span>
            <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-transparent via-transparent to-tea-bg" aria-hidden="true" />
            <p className="font-display text-ui-28 leading-tight text-tea-text">Adrian</p>
            <p className="font-display text-ui-20 leading-tight text-tea-text-sec">Rasmussen</p>
          </Card>
          <div className="flex flex-col justify-center space-y-4">
            <p className="body-prose">Adrian keeps this space, between Bali and California.</p>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <Link to={ADRIAN_PAGE} className="link-text inline-flex items-center gap-2 py-2.5 hover:text-tea-gold-lt transition-colors">
                His page
              </Link>
              <Link to="/tea-houses" className="link-text inline-flex items-center gap-2 py-2.5 hover:text-tea-gold-lt transition-colors">
                His tea space
              </Link>
              <a href={ADRIAN_STUDIO} target="_blank" rel="noopener noreferrer" className="link-text inline-flex items-center gap-2 py-2.5 hover:text-tea-gold-lt transition-colors">
                His studio
                <Icons.ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
          {ADRIAN_FILMS.map((film) => (
            <figure key={film.id}>
              <VideoEmbed videoId={film.id} title={film.title} className="w-full rounded-xl border border-tea-border" />
              <figcaption className="mt-3">
                <p className="h3">{film.title}</p>
                <p className="body-light mt-1">{film.line}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* The AI connection. The explainer page had no link from anywhere. */}
      <section className="mb-16 md:mb-20 border-t border-tea-border pt-8">
        <p className="body-light mb-4">
          A shop that runs on Teajia can connect an AI assistant to its own stock, sales and customers, and work them from a conversation.
        </p>
        <Link
          to="/mcp"
          className="link-text inline-flex items-center gap-2 py-2.5 -my-2.5 hover:text-tea-gold-lt transition-colors"
        >
          Connect an assistant
        </Link>
      </section>
    </div>
  );
}
