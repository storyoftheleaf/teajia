import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { useStepParam } from '../hooks/useStepParam';
import { motion, useReducedMotion } from 'framer-motion';
import { LogoEmblem } from '../components/Logos/LogoEmblem';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { ROMAN_LOWER, START_WAYS, type StartWay } from './start/startWays';

/**
 * Start Here (Adrian chose this from a clickable sketch, 2026-11-29): his
 * seven ways in, each a photograph. Choosing one opens its own space: the
 * card's picture grows into the cover, and under it sit the real pages that
 * way leads to. The open way lives in the address (?way=), so back and
 * forward walk between the gathering and a space.
 */

const EASE = [0.2, 0.7, 0.1, 1] as const;
const KICKER = 'label-caps text-tea-gold';
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-2 focus-visible:ring-offset-tea-bg';
/** The page breaks out of the main column's gutter so photographs reach the window's edges. */
const BLEED = '-mx-4 md:-mx-6 lg:-mx-10';

const Photo: React.FC<{ way: StartWay; className: string; imgClassName?: string }> = ({ way, className, imgClassName = '' }) => (
  <motion.span layoutId={`start-photo-${way.id}`} className={`block overflow-hidden bg-tea-surface ${className}`} transition={{ duration: 0.85, ease: EASE }}>
    <img src={way.photo} alt="" className={`h-full w-full object-cover saturate-[.85] ${imgClassName}`} style={{ objectPosition: way.position }} />
  </motion.span>
);

const Gathering: React.FC<{ still: boolean }> = ({ still }) => (
  <div className="mx-auto flex max-w-[1080px] flex-col items-center px-5 pt-12 lg:pt-16">
    <motion.div animate={still ? undefined : { rotate: 360 }} transition={{ duration: 80, ease: 'linear', repeat: Infinity }}>
      <LogoEmblem size={52} color="var(--tea-gold)" />
    </motion.div>
    <p className={`${KICKER} mt-5`}>Start here</p>
    <h1 className="type-door-title mt-3 text-center text-tea-text" style={{ textWrap: 'balance' }}>Where would you like to begin?</h1>
    <p className={`${TYPOGRAPHY_CLASSES.subtitle} mt-3 max-w-[44ch] text-center text-tea-text-sec`}>Choose the way in that meets you where you are.</p>

    <nav aria-label="Ways in" className="mt-10 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
            to={`/start?way=${way.id}`}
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
);

const Space: React.FC<{ way: StartWay; still: boolean }> = ({ way, still }) => {
  const index = START_WAYS.indexOf(way);
  const next = START_WAYS[(index + 1) % START_WAYS.length];
  const rise = (step: number) => ({
    initial: still ? false as const : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, ease: EASE, delay: 0.45 + step * 0.09 },
  });
  return (
    <div className={BLEED}>
      <section aria-labelledby="start-space-title" className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <Photo way={way} className="h-[52vh] min-h-[18rem] lg:order-2 lg:h-[86vh]" />
        <div className="flex flex-col justify-center px-6 py-8 sm:px-10 lg:px-16 lg:py-10">
          <motion.div {...rise(0)}>
            <Link to="/start" className={`label-caps tap-target !justify-start inline-flex items-center gap-3 text-tea-text-sec transition-colors duration-300 before:h-px before:w-6 before:bg-current before:transition-all before:duration-500 hover:text-tea-gold hover:before:w-10 ${FOCUS}`}>All ways in</Link>
          </motion.div>
          <motion.p {...rise(1)} className={`${KICKER} mt-5`}>Start here · {ROMAN_LOWER[index]}</motion.p>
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
            <Link to={thing.to} className={`group grid grid-cols-[1.75rem_minmax(0,1fr)_6rem] items-center gap-x-3 border-b border-tea-border py-5 lg:grid-cols-[2.5rem_minmax(0,1fr)_9.5rem] lg:py-6 ${FOCUS}`}>
              <span aria-hidden="true" className="font-display text-ui-18 italic text-tea-gold">{ROMAN_LOWER[step]}</span>
              <span className="min-w-0">
                <span className="type-door-title block text-tea-text transition-colors duration-300 group-hover:text-tea-gold">{thing.title}</span>
                <span className="type-door-words mt-1 block break-words text-tea-text-sec">{thing.line}</span>
              </span>
              <span aria-hidden="true" className="block aspect-square w-full overflow-hidden bg-tea-surface lg:aspect-[4/3]">
                <img src={thing.photo} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover saturate-[.85] transition-transform duration-1000 ease-out group-hover:scale-110 motion-reduce:transform-none" />
              </span>
            </Link>
          </motion.div>
        ))}
      </nav>

      <div className="bg-tea-elevated">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-baseline justify-between gap-4 px-6 py-10 sm:px-10">
          <span className={KICKER}>Or another way in</span>
          <Link to={`/start?way=${next.id}`} className={`type-door-title tap-target text-tea-text transition-colors duration-300 hover:text-tea-gold ${FOCUS}`}>{next.title}</Link>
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
    <div className="min-h-screen pb-nav-gap-lg">
      <Helmet>
        <title>{way ? `${way.title} · Start Here · Teajia` : 'Start Here · Teajia'}</title>
        <meta name="description" content="Find your path into Teajia, whether you're new to tea, building a practice, or running a business." />
      </Helmet>
      {way ? <Space key={way.id} way={way} still={still} /> : <Gathering key="gathering" still={still} />}
    </div>
  );
};

export default StartHerePage;
