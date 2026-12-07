import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { useStepParam } from '../hooks/useStepParam';
import { motion, useReducedMotion } from 'framer-motion';
import { LogoEmblem } from '../components/Logos/LogoEmblem';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { ROMAN_LOWER, START_WAYS, type StartWay } from './start/startWays';
import { BandImage, CoverBand, TeaSpaceRoot } from '../components/teaSpace/TeaSpaceBands';
import { useTeaSpaceRooms } from '../components/teaSpace/TeaSpaceRooms';
import { BAR_WORDS } from '../components/navSections';
import { OFFERINGS_PATH } from '../lib/routes';
import { mediaUrl } from '../lib/mediaUrl';
import { teaSpacePath } from './teaHouses/teaSpacePath';
import EditablePhoto from './read/EditablePhoto';
import StoryEditorBar from './read/StoryEditorBar';
import { StoryEditProvider, useLiveStoryEdit } from './read/storyEdit';

/** One slot per photo file, so a photo dropped on a cover changes it wherever the page shows it. */
const slotOf = (photo: string) => photo.replace(/^\//, '').replace(/\.[a-z]+$/, '');
/** "50% 30%" as the frame's focal point. */
const pointOf = (position?: string) => {
  const [x, y] = (position ?? '').match(/[\d.]+(?=%)/g)?.map(Number) ?? [];
  return { x: (x ?? 50) / 100, y: (y ?? 50) / 100 };
};

/**
 * Offerings, the section front at /offerings (Adrian, 2026-12-07: "offerings
 * to not just what people can hire, but it can also be how people can engage
 * with the site... the new to this start here type thing"). It is the Start
 * Here page he chose from a clickable sketch (2026-11-29), now a bar word:
 * his seven ways in, each a photograph. Choosing one opens its own space: the
 * card's picture grows into the cover, and under it sit the real pages that
 * way leads to. The open way lives in the address (?way=), so back and
 * forward walk between the gathering and a space. /start leads here.
 *
 * The front opens on the work: the cover photograph is a space Teajia set up
 * (Intaaya first, read from its tea space record), with its name leading to
 * the space's own page.
 */

/** A way's own address inside Offerings. */
const wayPath = (id: string) => `${OFFERINGS_PATH}?way=${id}`;
/** The cover when no work is shown. */
const FALLBACK_COVER = '/start/open-a-space-cover.webp';

const EASE = [0.2, 0.7, 0.1, 1] as const;
const KICKER = 'label-caps text-tea-gold';
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-2 focus-visible:ring-offset-tea-bg';

/** A way's photograph. Editable on the way's own cover; on the gathering's cards (links) it only shows. */
const Photo: React.FC<{ way: StartWay; className: string; imgClassName?: string; editable?: boolean }> = ({ way, className, imgClassName = '', editable = false }) => (
  <motion.span layoutId={`start-photo-${way.id}`} className={`block overflow-hidden bg-tea-surface ${className}`} transition={{ duration: 0.85, ease: EASE }}>
    <EditablePhoto slot={slotOf(way.photo)} alt={way.title} fill readOnly={!editable} placeholderBg="var(--tea-surface)"
      defaultPhoto={{ url: way.photo, ...pointOf(way.position) }} imgClassName={`saturate-[.85] ${imgClassName}`} />
  </motion.span>
);

const Gathering: React.FC<{ still: boolean }> = ({ still }) => {
  const { work, settled } = useTeaSpaceRooms();
  const shown = work.find(space => space.photos[0]);
  return (
  <>
  <CoverBand
    short
    kicker="Start here"
    title={BAR_WORDS.offerings}
    lede="Choose the way in that meets you where you are."
    media={shown
      ? <BandImage src={mediaUrl(shown.photos[0])} alt={`${shown.name}, a tea space set up by Teajia`} position="50% 40%" eager testId="offerings-cover" />
      : settled ? <BandImage src={FALLBACK_COVER} position="50% 45%" eager testId="offerings-cover" /> : <span />}
    credit={shown && (
      <Link to={teaSpacePath(shown.id)} data-testid="offerings-work">
        {[shown.name, shown.area].filter(Boolean).join(' · ')}
      </Link>
    )}
  />
  <div className="mx-auto flex max-w-[1180px] flex-col items-center px-5 pt-10 sm:px-10 lg:pt-14">
    <motion.div animate={still ? undefined : { rotate: 360 }} transition={{ duration: 80, ease: 'linear', repeat: Infinity }}>
      <LogoEmblem size={44} color="var(--tea-gold)" />
    </motion.div>
    <h2 className="type-door-title mt-5 text-center text-tea-text" style={{ textWrap: 'balance' }}>Where would you like to begin?</h2>

    <nav aria-label="Ways in" className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {START_WAYS.map((way, index) => (
        <motion.div
          key={way.id}
          // The first way, and a last one left alone on its row, take the full width.
          className={index === 0 || (index === START_WAYS.length - 1 && (START_WAYS.length - 1) % 3 === 1) ? 'sm:col-span-2 lg:col-span-3' : ''}
          initial={still ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: EASE, delay: 0.15 + index * 0.07 }}
        >
          <Link
            to={wayPath(way.id)}
            className={`group relative isolate block overflow-hidden rounded-md ${index === 0 ? 'h-56 lg:h-64' : 'h-56'} ${FOCUS}`}
          >
            <Photo way={way} className="absolute inset-0 -z-20" imgClassName="scale-[1.04] transition-transform duration-[1400ms] ease-out group-hover:scale-[1.12] motion-reduce:transform-none" />
            <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-tea-bg/10 via-tea-bg/60 to-tea-bg" />
            <span aria-hidden="true" className="pointer-events-none absolute inset-2 scale-[.97] rounded-md border border-tea-gold opacity-0 transition-all duration-500 group-hover:scale-100 group-hover:opacity-60 group-focus-visible:scale-100 group-focus-visible:opacity-60" />
            <span aria-hidden="true" className="absolute left-5 top-4 font-display text-ui-18 italic text-tea-gold-lt">{ROMAN_LOWER[index]}</span>
            <span className="absolute inset-0 flex flex-col justify-end p-5">
              <span className={`${TYPOGRAPHY_CLASSES.h2} block font-normal text-tea-text`}>{way.title}</span>
              <span className="type-door-words mt-1 block text-tea-text-sec">{way.line}</span>
              <span aria-hidden="true" className="label-caps mt-3 flex items-center gap-2 text-tea-gold-lt transition-all duration-500 after:h-px after:w-6 after:bg-current after:transition-all after:duration-500 group-hover:after:w-10 lg:translate-y-1.5 lg:opacity-0 lg:group-hover:translate-y-0 lg:group-hover:opacity-100 lg:group-focus-visible:translate-y-0 lg:group-focus-visible:opacity-100">Enter</span>
            </span>
          </Link>
        </motion.div>
      ))}
    </nav>
  </div>
  </>
  );
};

const Space: React.FC<{ way: StartWay; still: boolean }> = ({ way, still }) => {
  // While Adrian edits the photos, a row is a plain box, so a tap on its picture edits it instead of leaving.
  const editingPhotos = useLiveStoryEdit();
  const Row = editingPhotos ? 'div' : Link;
  const index = START_WAYS.indexOf(way);
  const next = START_WAYS[(index + 1) % START_WAYS.length];
  const rise = (step: number) => ({
    initial: still ? false as const : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, ease: EASE, delay: 0.45 + step * 0.09 },
  });
  return (
    <div>
      <section aria-labelledby="start-space-title" className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <Photo way={way} editable className="relative h-[52vh] min-h-[18rem] lg:order-2 lg:h-[86vh]" />
        <div className="flex flex-col justify-center px-6 py-8 sm:px-10 lg:px-16 lg:py-10">
          <motion.div {...rise(0)}>
            <Link to={OFFERINGS_PATH} className={`label-caps tap-target !justify-start inline-flex items-center gap-3 text-tea-text-sec transition-colors duration-300 before:h-px before:w-6 before:bg-current before:transition-all before:duration-500 hover:text-tea-gold hover:before:w-10 ${FOCUS}`}>All ways in</Link>
          </motion.div>
          <motion.p {...rise(1)} className={`${KICKER} mt-5`}>{BAR_WORDS.offerings} · {ROMAN_LOWER[index]}</motion.p>
          <motion.h1 {...rise(2)} id="start-space-title" className="type-door-title mt-3 text-tea-text" style={{ textWrap: 'balance' }}>{way.title}</motion.h1>
          <motion.p {...rise(3)} className={`${TYPOGRAPHY_CLASSES.body} mt-3 max-w-[46ch] text-tea-text-sec`}>{way.lede}</motion.p>
          <motion.div {...rise(4)} className="mt-6">
            <Link to={way.to} className="btn-secondary">{way.action}</Link>
          </motion.div>
        </div>
      </section>

      <nav aria-label={way.title} className="mx-auto max-w-[1180px] px-6 pb-10 pt-6 sm:px-10">
        {way.things.filter(thing => thing.open?.() ?? true).map((thing, step) => (
          <motion.div key={thing.title} {...rise(5 + step)}>
            <Row to={thing.to} className={`group grid grid-cols-[1.75rem_minmax(0,1fr)_6rem] items-center gap-x-3 border-b border-tea-border py-5 lg:grid-cols-[2.5rem_minmax(0,1fr)_9.5rem] lg:py-6 ${FOCUS}`}>
              <span aria-hidden="true" className="font-display text-ui-18 italic text-tea-gold">{ROMAN_LOWER[step]}</span>
              <span className="min-w-0">
                <span className="type-door-title block text-tea-text transition-colors duration-300 group-hover:text-tea-gold">{thing.title}</span>
                <span className="type-door-words mt-1 block break-words text-tea-text-sec">{thing.line}</span>
              </span>
              <span aria-hidden={editingPhotos ? undefined : true} className="relative block aspect-square w-full overflow-hidden bg-tea-surface lg:aspect-[4/3]">
                <EditablePhoto slot={slotOf(thing.photo)} alt={thing.title} fill compact placeholderBg="var(--tea-surface)" defaultPhoto={{ url: thing.photo }}
                  imgClassName="saturate-[.85] transition-transform duration-1000 ease-out group-hover:scale-110 motion-reduce:transform-none" />
              </span>
            </Row>
          </motion.div>
        ))}
      </nav>

      <div className="bg-tea-elevated">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-baseline justify-between gap-4 px-6 py-10 sm:px-10">
          <span className={KICKER}>Or another way in</span>
          <Link to={wayPath(next.id)} className={`type-door-title tap-target text-tea-text transition-colors duration-300 hover:text-tea-gold ${FOCUS}`}>{next.title}</Link>
        </div>
      </div>
    </div>
  );
};

export const StartHerePage: React.FC = () => {
  const [wayId] = useStepParam('way');
  const still = useReducedMotion() ?? false;
  const way = START_WAYS.find(candidate => candidate.id === wayId) ?? null;

  // A newly opened space starts at its cover, and the gathering at its top.
  React.useLayoutEffect(() => { window.scrollTo(0, 0); }, [way]);

  return (
    <StoryEditProvider slug="start">
    <TeaSpaceRoot testId="offerings-page" revealDeps={[way?.id]} padNav>
      <Helmet>
        <title>{way ? `${way.title} · ${BAR_WORDS.offerings} · Teajia` : `${BAR_WORDS.offerings} · Teajia`}</title>
        <meta name="description" content="Find your path into Teajia, whether you're new to tea, building a practice, or running a business." />
      </Helmet>
      {way ? <Space key={way.id} way={way} still={still} /> : <Gathering key="gathering" still={still} />}
    </TeaSpaceRoot>
    <StoryEditorBar corner />
    </StoryEditProvider>
  );
};

export default StartHerePage;
