/**
 * Draws a conversation piece from its spec (see spec.ts). Every interview on
 * /read uses this one component, so a fix here reaches all of them and a new
 * conversation is a new spec file, not a copy of an old article.
 *
 * The aim is a printed magazine story, not a web page and not a transcript: a
 * cover that gives the portrait the screen, Adrian's opening, parts that open
 * as spreads, the subject's words drawn out and held together by Adrian's own
 * telling, and Adrian's close where the piece is meant to end. A conversation
 * names its speakers in the margin; a story (form: 'story') does not: the
 * subject's words sit in quotation marks, which is how a reader of a story
 * knows who is speaking (Adrian, 2026-09-29: "a story, not an interview").
 */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { articleReturnLink, useArticleReturnLink } from '../articleReturnLink';
import {
  ImmersiveRoot, ImmersiveNav, MoreFooter, ChapterHead, partWord, revealFrom,
  useReveals, useReadingProgress, useImmersiveChrome, grainCss, ACCENTS,
  ReadShareContext, type ReadShare,
} from '../immersive';
import EditablePhoto from '../EditablePhoto';
import { StoryEditProvider, EditableText } from '../storyEdit';
import StoryEditorBar from '../StoryEditorBar';
import PublishControl from '../PublishControl';
import { Rich } from './RichText';
import {
  type Block, type ConversationSpec, type LineSize, type Part, type Shot,
  allBlocks, photoCount, readingMinutes, shareCardFor, turnStarts,
} from './spec';
import './conversation.css';
import { BylineName, ConversationByline } from './Byline';
import { GlossaryScope, TermStyle, storyTermLinker } from '../../../components/reader/GlossaryTerms';
import { VideoEmbed } from '../../../components/shared/VideoEmbed';

// ── Photographs ──────────────────────────────────────────────────────────────
const Photo: React.FC<{ spec: ConversationSpec; shot: Shot; aspect?: string; fill?: boolean }> = ({ spec, shot, aspect = '4/5', fill }) => (
  <EditablePhoto
    slot={shot.slot}
    alt={shot.alt}
    aspect={aspect}
    fill={fill}
    bare
    defaultPhoto={{ url: spec.images + shot.file, x: shot.x, y: shot.y }}
  />
);

// ── Films ────────────────────────────────────────────────────────────────────
/** The film a Watch button asked for, so that film starts where it sits in the story. */
const FilmCtx = createContext<{ playing: string | null; watch: (video: string) => void }>({ playing: null, watch: () => {} });

const prefersLessMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** One of their films, played in place, with a sentence of theirs from it underneath. */
const Film: React.FC<{ block: Extract<Block, { kind: 'film' }> }> = ({ block }) => {
  const { playing } = useContext(FilmCtx);
  return (
    <figure data-reveal="photo" className="tj-conv-figure tj-conv-film" id={`film-${block.video}`}>
      <VideoEmbed videoId={block.video} title={block.name} play={playing === block.video} />
      <figcaption className="tj-conv-caption tj-conv-film-caption">
        <Rich field={block.id} text={block.text} as="span" />
        <span className="tj-conv-film-name">{block.name}{block.length ? ` · ${block.length}` : ''}</span>
      </figcaption>
    </figure>
  );
};

// ── Speakers ─────────────────────────────────────────────────────────────────
type Speakers = { author: string; subject: string; starts: Set<string>; named: boolean };
const SpeakerCtx = createContext<Speakers>({ author: '', subject: '', starts: new Set(), named: true });

/** A speaker's name, hung in the margin on a wide screen and set above the turn on a phone. */
const Who: React.FC<{ name: string }> = ({ name }) => (
  <span className="tj-conv-who">{name}<span className="tj-sr-only">: </span></span>
);

// ── Blocks ───────────────────────────────────────────────────────────────────
/** Consecutive questions, answers and lines of Adrian's telling share one reading column. */
function groupRuns(blocks: Block[]): (Block | Block[])[] {
  const out: (Block | Block[])[] = [];
  blocks.forEach((b) => {
    const last = out[out.length - 1];
    if (b.kind === 'q' || b.kind === 'a' || b.kind === 'n') {
      if (Array.isArray(last)) last.push(b);
      else out.push([b]);
    } else out.push(b);
  });
  return out;
}

/** A sentence of his set large. */
const Line: React.FC<{ id: string; text: string; size: LineSize; follow?: { id: string; text: string } }> = ({ id, text, size, follow }) => {
  const { subject, starts } = useContext(SpeakerCtx);
  const line = (
  <div data-size={size}>
    <Rich field={id} text={text} className="tj-conv-line" />
    {follow && <Rich field={follow.id} text={follow.text} className="tj-conv-a tj-conv-follow" />}
  </div>
  );
  // A large line that opens his answer carries his name, like any turn.
  return starts.has(id) ? <div className="tj-conv-turn"><Who name={subject} />{line}</div> : line;
};

/** Words inside a column, a side or a glyph block. Each turn carries its speaker's name. */
const Words: React.FC<{ blocks: Block[] }> = ({ blocks }) => {
  const { author, subject, starts, named } = useContext(SpeakerCtx);
  return (
    <>
      {blocks.map((b, i) => {
        if (b.kind === 'q') {
          return (
            <div key={b.id} className="tj-conv-turn tj-conv-q">
              {named && <Who name={author} />}
              <Rich field={b.id} text={b.text} className="tj-conv-q-text" />
            </div>
          );
        }
        if (b.kind === 'a') {
          return starts.has(b.id)
            ? <div key={b.id} className="tj-conv-turn"><Who name={subject} /><Rich field={b.id} text={b.text} className="tj-conv-a" /></div>
            : <Rich key={b.id} field={b.id} text={b.text} className="tj-conv-a" />;
        }
        // Adrian telling the story: his own voice, set apart from the subject's words by tone, not by a name.
        if (b.kind === 'n') return <Rich key={b.id} field={b.id} text={b.text} className="tj-conv-told" />;
        if (b.kind === 'line') return <Line key={b.id} id={b.id} text={b.text} size={b.size} follow={b.follow} />;
        return <React.Fragment key={i} />;
      })}
    </>
  );
};

const BlockView: React.FC<{ spec: ConversationSpec; block: Block | Block[] }> = ({ spec, block }) => {
  if (Array.isArray(block)) {
    return <section data-reveal="text" className="tj-conv-col"><Words blocks={block} /></section>;
  }
  const b = block;
  switch (b.kind) {
    case 'line':
      return <div data-reveal="text" className="tj-conv-spine"><Line id={b.id} text={b.text} size={b.size} follow={b.follow} /></div>;
    case 'side':
      return (
        <section className="tj-conv-side" data-flip={b.flip ? '' : undefined} data-bleed={b.bleed ? '' : undefined}>
          <div data-reveal="text" className="tj-conv-side-words"><Words blocks={b.blocks} /></div>
          <div data-reveal="photo" className="tj-conv-side-photo"><Photo spec={spec} shot={b.shot} /></div>
        </section>
      );
    case 'photos':
      return (
        <figure data-reveal="photo" className="tj-conv-figure" data-narrow={b.narrow ? '' : undefined}>
          <div className="tj-conv-photos" data-stagger={b.stagger ? '' : undefined}>
            {b.shots.map((s) => <div key={s.slot}><Photo spec={spec} shot={s} aspect={b.aspect} /></div>)}
          </div>
          {b.caption && <Rich field={b.caption.id} text={b.caption.text} as="figcaption" className="tj-conv-caption" />}
        </figure>
      );
    case 'wide':
      return (
        <figure data-reveal="photo" className="tj-conv-figure" data-narrow={b.narrow ? '' : undefined} data-offset={b.offset}>
          <Photo spec={spec} shot={b.shot} aspect={b.aspect ?? '3/2'} />
        </figure>
      );
    case 'bleed':
      return <figure data-reveal="photo" className="tj-conv-bleed"><Photo spec={spec} shot={b.shot} fill /></figure>;
    case 'on-photo':
      return (
        <figure data-reveal="photo" className="tj-conv-onphoto">
          <div className="tj-conv-onphoto-frame" style={{ aspectRatio: b.aspect }}>
            <Photo spec={spec} shot={b.shot} fill />
            <Rich field={b.id} text={b.text} className="tj-conv-onphoto-words" style={{ color: b.ink, ['--tj-gold-lt' as string]: b.accent } as React.CSSProperties} />
          </div>
        </figure>
      );
    case 'film':
      return <Film block={b} />;
    case 'glyph':
      return (
        <section data-reveal="text" className="tj-conv-col">
          <div className="tj-conv-glyph">
            <div aria-hidden="true" className="tj-conv-glyph-mark">{b.glyph}</div>
            <div><Words blocks={b.blocks} /></div>
          </div>
        </section>
      );
    default:
      return null;
  }
};

// ── Part openings ────────────────────────────────────────────────────────────
/** A part opens as a spread: the photograph on one side, the part and its title on the other. */
const PartOpening: React.FC<{ spec: ConversationSpec; part: Part; n: number }> = ({ spec, part, n }) => {
  if (!part.opener) return <ChapterHead part={n} id={`part-${n}`} title={part.title} />;
  return (
    <section id={`part-${n}`} tabIndex={-1} className="tj-conv-spread" data-flip={n % 2 === 0 ? '' : undefined} aria-labelledby={`part-${n}-title`}>
      <div data-reveal="photo" className="tj-conv-spread-photo"><Photo spec={spec} shot={part.opener} fill /></div>
      <header data-reveal="text" className="tj-conv-spread-head">
        {spec.form !== 'story' && <span className="tj-conv-spread-part">Part {partWord(n)}</span>}
        <h2 id={`part-${n}-title`} className="tj-conv-spread-title">{part.title}</h2>
        <span aria-hidden="true" className="tj-conv-spread-rule" />
      </header>
    </section>
  );
};

// ── The part being read, for the top bar ─────────────────────────────────────
function useCurrentPart(count: number): number {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const heads = Array.from({ length: count }, (_, i) => document.getElementById(`part-${i + 1}`)).filter(Boolean) as HTMLElement[];
    const onScroll = () => {
      const line = window.innerHeight * 0.35;
      let n = 0;
      heads.forEach((h, i) => { if (h.getBoundingClientRect().top < line) n = i + 1; });
      setCurrent(n);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [count]);
  return current;
}

// ── Cover and byline ─────────────────────────────────────────────────────────
/** The hook in the story form, the dek otherwise: the words under the title on either cover. */
const CoverWords: React.FC<{ spec: ConversationSpec }> = ({ spec }) => (spec.form === 'story' && spec.hook
  ? <Rich field="hook" text={spec.hook} className="tj-conv-cover-hook" />
  : (
    <p className="tj-conv-dek">
      <EditableText field="dek-2" as="span" multiline>{spec.dek}</EditableText>
    </p>
  ));

/**
 * A story sent before its photographs: the cover typeset on the plain ground,
 * as the template-style Read covers are (Seven Steeps, The Long Way to the
 * Cup): the title, its bronze italic second line, a short rule under it, and
 * the hook. No placeholder plate, which would read as a photograph missing.
 */
const TypesetCover: React.FC<{ spec: ConversationSpec }> = ({ spec }) => (
  <header className="tj-conv-cover-typeset" data-testid="conv-cover-typeset">
    <h1 className="tj-conv-title">
      <EditableText field="title-1" as="span">{spec.title[0]}</EditableText>{' '}<br />
      <span className="tj-conv-title-2"><EditableText field="title-2" as="span">{spec.title[1]}</EditableText></span>
    </h1>
    <span aria-hidden="true" className="tj-conv-cover-rule" />
    <CoverWords spec={spec} />
  </header>
);

/** Watch, on the cover: takes the reader to the film in the story and plays it there. */
const CoverWatch: React.FC<{ spec: ConversationSpec }> = ({ spec }) => {
  const { watch } = useContext(FilmCtx);
  const film = spec.coverFilm!;
  return (
    <button type="button" className="tj-conv-cover-watch tap-target" onClick={() => watch(film.video)}>
      <span aria-hidden="true" className="tj-conv-cover-watch-mark">▶</span>
      {film.label}
    </button>
  );
};

const Cover: React.FC<{ spec: ConversationSpec }> = ({ spec }) => (!spec.portrait ? <TypesetCover spec={spec} /> : (
  <header className="tj-cover-dissolve tj-conv-cover">
    <div className="tj-cover-photo tj-conv-cover-photo" style={{ background: 'linear-gradient(155deg,var(--tj-read-empty-from) 0%,var(--tj-read-bg) 80%)' }}>
      <EditablePhoto
        slot={spec.portrait.slot}
        alt={spec.portrait.alt}
        fill
        eager
        defaultPhoto={{ url: spec.images + spec.portrait.file, x: spec.portrait.x, y: spec.portrait.y }}
        placeholder={<div aria-hidden="true" style={{ ...grainCss('0.8', 150), opacity: 0.08 }} />}
      />
    </div>
    <div className="tj-cover-text tj-conv-cover-text">
      <h1 className="tj-conv-title">
        <EditableText field="title-1" as="span">{spec.title[0]}</EditableText>{' '}<br />
        <span className="tj-conv-title-2"><EditableText field="title-2" as="span">{spec.title[1]}</EditableText></span>
      </h1>
      {spec.form === 'story' && spec.hook
        ? <Rich field="hook" text={spec.hook} className="tj-conv-cover-hook" />
        : (
          <p className="tj-conv-dek">
            <EditableText field="dek-2" as="span" multiline>{spec.dek}</EditableText>
          </p>
        )}
      {spec.coverFilm && <CoverWatch spec={spec} />}
    </div>
  </header>
));

/** The byline under the cover: the shared ledger every conversation piece carries. */
const Byline: React.FC<{ spec: ConversationSpec }> = ({ spec }) => {
  const home = spec.author.links.find((l) => l.href.startsWith('/'));
  return (
    <ConversationByline
      people={[{ name: spec.subject.name, nameCn: spec.subject.nameCn, href: spec.subject.href }]}
      by={{ name: spec.author.name, href: home?.href }}
      minutes={readingMinutes(spec)}
      photos={photoCount(spec)}
    />
  );
};

// ── Contents ─────────────────────────────────────────────────────────────────
const Contents: React.FC<{ spec: ConversationSpec }> = ({ spec }) => (
  <nav aria-label="In this conversation">
    <ol className="tj-conv-contents">
      {spec.parts.map((p, i) => (
        <li key={p.title}>
          <a
            href={`#part-${i + 1}`}
            onClick={(event) => {
              if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              const el = document.getElementById(`part-${i + 1}`);
              if (!el) return;
              event.preventDefault();
              revealFrom(el);
              el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
              if (event.detail === 0) el.focus({ preventScroll: true });
              const { magazineReturnLink: _previousExit, ...entry } = window.history.state ?? {};
              window.history.replaceState(entry, '', `#part-${i + 1}`);
            }}
          >
            <span className="tj-conv-contents-part">Part {partWord(i + 1)}</span>
            <span className="tj-conv-contents-title">{p.title}</span>
          </a>
        </li>
      ))}
    </ol>
  </nav>
);

// ── Page ─────────────────────────────────────────────────────────────────────
const ConversationArticle: React.FC<{ spec: ConversationSpec; privatePreview?: boolean }> = ({ spec, privatePreview = false }) => {
  const { key } = useLocation();
  const navigation = useNavigationType();
  const returnLink = useArticleReturnLink<HTMLElement>(undefined, { rememberOtherLinks: true });
  useImmersiveChrome(ACCENTS[0]);
  const rootRef = useReveals([]);
  const progress = useReadingProgress();
  const current = useCurrentPart(spec.parts.length);
  // The run of Adrian's telling that opens the piece joins his intro.
  const firstOther = spec.opening.findIndex((b) => b.kind !== 'n');
  const leadingTold = (firstOther === -1 ? spec.opening : spec.opening.slice(0, firstOther)) as Extract<Block, { kind: 'n' }>[];
  const openingRest = firstOther === -1 ? [] : spec.opening.slice(firstOther);
  // A story names nobody in the margin: quotation marks carry who is speaking.
  const speakers = useMemo<Speakers>(() => (spec.form === 'story'
    ? { ...spec.speakers, starts: new Set<string>(), named: false }
    : { ...spec.speakers, starts: turnStarts(spec), named: true }), [spec]);
  // What the Share button puts on its card: the piece's own title, the line it
  // names, said by its subject, over the object it names.
  const share = useMemo<ReadShare>(() => shareCardFor(spec), [spec]);
  const [playing, setPlaying] = useState<string | null>(null);
  const films = useMemo(() => ({
    playing,
    watch: (video: string) => {
      const el = document.getElementById(`film-${video}`);
      if (el) { revealFrom(el); el.scrollIntoView({ behavior: prefersLessMotion() ? 'auto' : 'smooth', block: 'center' }); }
      setPlaying(video);
    },
  }), [playing]);
  const fieldTermIds = useMemo(() => {
    if (spec.form !== 'story') return undefined;
    const linkText = storyTermLinker();
    const byField = new Map<string, ReadonlySet<string>>();
    const record = (field: string, text: string) => {
      const ids = new Set(linkText(text).flatMap((part) => (typeof part === 'string' ? [] : [part.termId])));
      if (ids.size) byField.set(field, ids);
    };

    if (spec.hook) record('hook', spec.hook);
    record('intro-2', spec.intro);
    allBlocks(spec).forEach((block) => {
      if (block.kind === 'q' || block.kind === 'a' || block.kind === 'n' || block.kind === 'line' || block.kind === 'on-photo' || block.kind === 'film') {
        record(block.id, block.text);
        if (block.kind === 'line' && block.follow) record(block.follow.id, block.follow.text);
      } else if (block.kind === 'photos' && block.caption) {
        record(block.caption.id, block.caption.text);
      }
    });
    record(spec.ending.saying.id, spec.ending.saying.text);
    if (spec.closing) record('closing', spec.closing);
    return byField;
  }, [spec]);

  // A fresh part address opens at its heading. Back from a linked tea or
  // contributor uses the reading position saved when leaving that entry.
  useEffect(() => {
    if (navigation === 'POP' && articleReturnLink(key)) return;
    const id = window.location.hash.slice(1);
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    const t = window.setTimeout(() => { revealFrom(el); el.scrollIntoView({ behavior: 'instant' }); }, 250);
    return () => window.clearTimeout(t);
  }, [key, navigation]);

  return (
    <StoryEditProvider slug={spec.slug} offline={privatePreview} requireDraftReview>
      <ReadShareContext.Provider value={share}>
      <SpeakerCtx.Provider value={speakers}>
      <FilmCtx.Provider value={films}>
        <ImmersiveRoot rootRef={rootRef} onClickCapture={returnLink.remember}>
          <Helmet><title>{spec.pageTitle}</title></Helmet>
          {/* Owner editing is switched off on these pieces (Adrian, 2026-09-30: "I won't
              use this"). The editor itself stays: to bring it back, import
              EditWord from ../StoryEditorBar and pass actions={<EditWord />}
              here. With no word in the bar, nothing can start editing, so the
              toolbar below never shows. */}
          <ImmersiveNav progress={progress} current={current ? spec.parts[current - 1].title : undefined}
            backTo={privatePreview ? null : undefined} share={!privatePreview} />

          <GlossaryScope fieldTermIds={fieldTermIds}>
          {spec.form === 'story' && <TermStyle />}
          <article ref={returnLink.root} className="tj-conv" data-form={spec.form ?? 'conversation'} style={{ position: 'relative', zIndex: 1 }}>
            <Cover spec={spec} />
            <Byline spec={spec} />

            <section data-reveal="text" className="tj-conv-col tj-conv-intro">
              {/* Keyed intro-2: a saved edit under "intro" held a line that was never Adrian's (2026-09-29). */}
              <Rich field="intro-2" as="p" multiline className="tj-conv-intro-text" text={spec.intro} />
              {/* Adrian's telling that opens the story continues his intro, so it sits
                  with it, before the contents, rather than alone after the list. */}
              {leadingTold.map((b) => <Rich key={b.id} field={b.id} text={b.text} className="tj-conv-told tj-conv-intro-told" />)}
              {spec.form !== 'story' && <Contents spec={spec} />}
            </section>

            {groupRuns(openingRest).map((b, i) => <BlockView key={`o${i}`} spec={spec} block={b} />)}

            {spec.parts.map((p, pi) => (
              <React.Fragment key={p.title}>
                <PartOpening spec={spec} part={p} n={pi + 1} />
                {groupRuns(p.blocks).map((b, i) => <BlockView key={`p${pi}-${i}`} spec={spec} block={b} />)}
              </React.Fragment>
            ))}

            {/* The close: the last exchange, his saying, the whole photograph, then
                Adrian's own close with the end mark, so the story ends on words. */}
            {groupRuns(spec.ending.blocks).map((b, i) => <BlockView key={`e${i}`} spec={spec} block={b} />)}
            <section data-reveal="text" className="tj-conv-saying">
              <Line id={spec.ending.saying.id} text={spec.ending.saying.text} size="l" />
              {!spec.closing && <span aria-hidden="true" lang="zh-Hans" className="tj-conv-endmark">家</span>}
            </section>
            {/* No closing photograph yet: the story ends on the saying and Adrian's close. */}
            {spec.ending.shot && (
              <figure data-reveal="photo" className="tj-conv-close">
                <Photo spec={spec} shot={spec.ending.shot} aspect={spec.ending.aspect} />
              </figure>
            )}
            {/* Adrian's own close, last, after the subject's saying and the photograph. */}
            {spec.closing && (
              <section data-reveal="text" className="tj-conv-col tj-conv-closing">
                <Rich field="closing" as="p" multiline className="tj-conv-intro-text" text={spec.closing} />
                <span aria-hidden="true" lang="zh-Hans" className="tj-conv-endmark">家</span>
              </section>
            )}
            {/* Publish / Unpublish for Teajia's editors, after the last words and
                before the credits. Nothing renders for a visitor. */}
            {!privatePreview && <PublishControl />}
            <footer className="tj-conv-credit">
              {spec.credit.map((line) => <p key={line}>{line}</p>)}
              {spec.shop && spec.shop.length > 0 && (
                <nav className="tj-conv-credit-links" aria-label="In the shop">
                  {spec.shop.map((l) => <Link key={l.to} to={l.to}>{l.label}</Link>)}
                </nav>
              )}
              {/* Who the piece is with and by, each under their own name: the
                  person it is with opens their page, the author's links sit
                  under the author's name (Adrian, 2026-12-16). */}
              {spec.subject.href && (
                <div className="tj-conv-credit-person" data-testid="credit-subject">
                  <span className="tj-conv-byline-name"><BylineName person={spec.subject} /></span>
                  <span className="tj-conv-credit-role">{spec.subject.role}</span>
                </div>
              )}
              <div className="tj-conv-credit-person" data-testid="credit-author">
                <span className="tj-conv-byline-name">{spec.author.name}</span>
                <span className="tj-conv-credit-links">
                  {spec.author.links.map((l) => (l.href.startsWith('/')
                    ? <Link key={l.href} to={l.href}>{l.label}</Link>
                    : <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>))}
                </span>
              </div>
            </footer>

            {!privatePreview && <MoreFooter links={spec.next} publishControl={false} />}
          </article>
          </GlossaryScope>
        </ImmersiveRoot>
      </FilmCtx.Provider>
      </SpeakerCtx.Provider>
      </ReadShareContext.Provider>
      {!privatePreview && <StoryEditorBar inBar />}
    </StoryEditProvider>
  );
};

export default ConversationArticle;
