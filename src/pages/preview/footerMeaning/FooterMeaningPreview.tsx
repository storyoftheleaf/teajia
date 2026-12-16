// Dev-only mock-ups of the home page's closing section ("The house"):
// /preview/footer-meaning?look=1|2|3. Mounted from App.tsx inside the
// import.meta.env.DEV block only. Throwaway: the chosen look moves into
// HomeV2Page and this folder is deleted.
import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LogoText } from '../../../components/Logos/LogoText';
import { TYPOGRAPHY_CLASSES } from '../../../designTokens';
import { INSTAGRAM_URL } from '../../../lib/siteMeta';

// The same type roles and column edge the home page uses.
const EDGE = 'lg:pl-[calc(var(--teajia-sidebar-w)+4rem)] lg:pr-16';
const BODY = 'font-body text-ui-16 leading-[1.65]';
const META = 'font-sans text-ui-12 leading-[1.5] tracking-[0.02em]';
const DISPLAY = 'font-display font-normal leading-[1.1] tracking-[0.01em]';
const ZI: React.CSSProperties = { fontFamily: "'Ma Shan Zheng', cursive" };
const KEYLINE: React.CSSProperties = { background: 'var(--tea-keyline)' };

/** Adrian's words (2026-09-22), unchanged. The motto's three clauses are his one line, split at its full stops. */
const FACETS = [
  { zi: '佳', title: 'Excellence', text: 'The commitment to doing everything we do, well.', clause: 'Honor the past.' },
  { zi: '家', title: 'Home', text: 'The place we live physically and inside of ourselves. Devoted to authenticity.', clause: 'Live in the present.' },
  { zi: '嘉', title: 'Celebration', text: 'The act of sharing, giving and receiving, in reverence.', clause: 'Create for the future.' },
];
const HOME_LINE = 'Teajia is a home for tea. A place to source, study, and share with those who gather around the leaf.';
const JIA_LINE = 'The jiā in Teajia brings together three Chinese characters, each pronounced jiā.';

const LINK = 'py-2 hover:text-tea-text transition-colors focus-visible:text-tea-gold';

const FooterLinks: React.FC<{ className?: string }> = ({ className = '' }) => (
  <nav aria-label="More from Teajia" className={`${META} text-tea-text-sec ${className}`}>
    <Link to="/events" className={LINK}>tables</Link>
    <Link to="/people" className={LINK}>people</Link>
    <Link to="/tea-houses" className={LINK}>tea spaces</Link>
    <Link to="/about" className={LINK}>about</Link>
    <a href={INSTAGRAM_URL} className={LINK}>instagram</a>
    <a href="mailto:hello@teajia.com" className={LINK}>contact</a>
  </nav>
);

/** A still copy of the live page's email field, for the picture only. */
const EmailFieldStill: React.FC<{ align?: 'center' | 'left' }> = ({ align = 'center' }) => (
  <form onSubmit={e => e.preventDefault()} className="relative w-full">
    <input
      type="email"
      placeholder="your email"
      aria-label="Email address"
      className={`font-display w-full bg-transparent text-base tracking-[0.04em] text-tea-text outline-none pb-2.5 pr-10 placeholder:italic placeholder:text-tea-text-dim border-0 border-b border-tea-border rounded-none focus:border-tea-gold ${align === 'center' ? 'text-center pl-7' : 'text-left'}`}
    />
    <button type="submit" aria-label="Subscribe" className="tap-target absolute right-0 bottom-1 font-display italic text-ui-12 text-tea-text-sec hover:text-tea-gold transition-colors bg-transparent border-0 cursor-pointer">
      join
    </button>
  </form>
);

const AccountLinks: React.FC = () => (
  <p className={`${META} text-tea-text-sec`}>
    <Link to="/signup" className="inline-block py-3 -my-3 hover:text-tea-text transition-colors duration-300">Create an account</Link>
    {' · '}
    <Link to="/signin" className="inline-block py-3 -my-3 hover:text-tea-text transition-colors duration-300">Sign in</Link>
  </p>
);

/* ── Look 1: One sound ──────────────────────────────────────────────────
   The two halves of the name are read under the wordmark itself. A single
   line drops from the logo's jiā and opens into the three characters. */
const LookOne: React.FC = () => {
  // The line leaves from under the centre of the wordmark's "jiā" (79% along it).
  const stemX = 'calc(50% + 0.29 * var(--logo-w))';
  return (
    <div
      className={`bg-tea-elevated px-6 sm:px-10 ${EDGE} pt-16 sm:pt-24 lg:pt-28 pb-nav-gap-lg flex flex-col items-center text-center`}
      style={{ '--logo-w': 'clamp(260px, 30vw, 430px)' } as React.CSSProperties}
    >
      <p className={`${BODY} max-w-[46ch] text-tea-text-sec`}>{HOME_LINE}</p>

      <div className="relative mt-10 sm:mt-14 w-full max-w-[980px]">
        <div className="mx-auto" style={{ width: 'var(--logo-w)' }}>
          <LogoText size="panel" color="var(--tea-text)" className="block h-auto w-full" />
        </div>
        {/* Each half of the name, read under its own letters. */}
        <div className="relative mx-auto mt-3 h-20 sm:h-16" style={{ width: 'var(--logo-w)' }}>
          <p className={`${BODY} absolute top-0 left-[27%] -translate-x-1/2 whitespace-nowrap text-tea-text-sec`}>
            <span className="block font-semibold text-tea-text">tea</span>
            <span className="block italic tracking-[0.04em]">leaf and water</span>
          </p>
          <p className={`${BODY} absolute top-0 left-[79%] -translate-x-1/2 w-[8.5em] sm:w-auto sm:whitespace-nowrap text-tea-text-sec`}>
            <span className="block font-semibold text-tea-gold-lt">jiā</span>
            <span className="block italic tracking-[0.04em]">one sound, three pillars…</span>
          </p>
        </div>

        {/* The line down from jiā, with the sentence that explains it beside it. */}
        <div className="relative mt-4 flex justify-end py-2 pr-5 sm:pr-7" style={{ width: stemX }}>
          <p className={`${TYPOGRAPHY_CLASSES.bodyLight} max-w-[34ch] py-5 text-right text-balance text-tea-text-sec`}>{JIA_LINE}</p>
          <span aria-hidden className="absolute right-0 top-0 bottom-0 w-px" style={KEYLINE} />
        </div>

        {/* One sound opens into three. */}
        <div aria-hidden className="relative h-9 sm:h-12">
          <span className="absolute top-0 h-px left-1/2 sm:left-[16.667%] sm:right-[16.667%]" style={{ ...KEYLINE, width: undefined }} />
          <span className="absolute top-0 h-px left-1/2 sm:hidden" style={{ ...KEYLINE, width: 'calc(0.29 * var(--logo-w))' }} />
          <span className="absolute top-0 bottom-0 left-1/2 w-px" style={KEYLINE} />
          <span className="absolute top-0 bottom-0 left-[16.667%] w-px hidden sm:block" style={KEYLINE} />
          <span className="absolute top-0 bottom-0 right-[16.667%] w-px hidden sm:block" style={KEYLINE} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 sm:gap-x-6">
          {FACETS.map((c, i) => (
            <div key={c.zi} className="flex flex-col items-center">
              {i > 0 && <span aria-hidden className="my-7 h-10 w-px sm:hidden" style={KEYLINE} />}
              <span lang="zh" className="mt-3 leading-none text-tea-gold" style={{ ...ZI, fontSize: 'clamp(136px, 12.5vw, 190px)' }}>{c.zi}</span>
              <span className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-2 italic text-tea-gold`}>jiā</span>
              <h3 className={`${DISPLAY} mt-4 text-tea-text`} style={{ fontSize: 'clamp(30px, 2.7vw, 40px)' }}>{c.title}</h3>
              <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-2 max-w-[30ch] text-tea-text-sec`}>{c.text}</p>
            </div>
          ))}
        </div>
      </div>

      <span aria-hidden className="mt-14 sm:mt-20 h-px w-16" style={KEYLINE} />
      <p className={`${DISPLAY} italic mt-8 text-tea-text`} style={{ fontSize: 'clamp(25px, 2.4vw, 34px)', lineHeight: 1.3 }}>
        {FACETS.map(c => <span key={c.clause} className="block sm:inline">{c.clause} </span>)}
      </p>

      <div className="mt-24 sm:mt-32 w-full max-w-[360px]">
        <p className={`${TYPOGRAPHY_CLASSES.subtitle} tracking-[0.04em] text-tea-text-sec`}>stay connected</p>
        <p className={`${DISPLAY} italic mt-1 text-tea-text`} style={{ fontSize: 'clamp(26px, 2.5vw, 36px)' }}>it&apos;s nothing without you</p>
        <div className="mt-6"><EmailFieldStill /></div>
        <div className="mt-6"><AccountLinks /></div>
      </div>
      <FooterLinks className="mt-16 pt-6 border-t border-tea-border w-full max-w-[680px] grid grid-cols-3 gap-x-3 gap-y-1 sm:flex sm:flex-wrap sm:justify-center sm:gap-x-7" />
      <div className="h-8 lg:h-12" />
    </div>
  );
};

/* ── Look 2: Three pillars ──────────────────────────────────────────────
   Each character stands in its own tall alcove, its meaning beneath it,
   and one clause of the motto set at the foot of each. */
const LookTwo: React.FC = () => (
  <div className={`bg-tea-elevated px-6 sm:px-10 ${EDGE} pt-16 sm:pt-24 lg:pt-28 pb-nav-gap-lg flex flex-col items-center text-center`}>
    <LogoText size="panel" color="var(--tea-text)" className="h-[clamp(67px,8.4vw,123px)] w-auto" />
    <p className={`${BODY} mt-6 max-w-[46ch] text-tea-text-sec`}>{HOME_LINE}</p>

    <div className="mt-12 sm:mt-16 flex w-full max-w-[1040px] items-center gap-5">
      <span aria-hidden className="h-px flex-1" style={KEYLINE} />
      <div>
        <p className={`${BODY} italic tracking-[0.06em] text-tea-text-sec`}>
          <span className="not-italic font-semibold text-tea-text">tea</span> · leaf and water
        </p>
        <p className={`${BODY} italic tracking-[0.06em] text-tea-text-sec`}>
          <span className="not-italic font-semibold text-tea-text">jiā</span> · one sound, three pillars…
        </p>
      </div>
      <span aria-hidden className="h-px flex-1" style={KEYLINE} />
    </div>
    <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-5 max-w-[34ch] text-tea-text-sec`}>{JIA_LINE}</p>

    <div className="mt-10 sm:mt-12 grid w-full max-w-[1040px] grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5 lg:gap-7">
      {FACETS.map(c => (
        <div key={c.zi} className="flex flex-col items-center border border-tea-border bg-tea-surface px-6 pt-10 sm:pt-14 lg:pt-20">
          <span lang="zh" className="leading-none text-tea-gold" style={{ ...ZI, fontSize: 'clamp(150px, 15vw, 236px)' }}>{c.zi}</span>
          <span className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-3 italic text-tea-gold`}>jiā</span>
          <h3 className={`${DISPLAY} mt-8 sm:mt-12 text-tea-text`} style={{ fontSize: 'clamp(30px, 2.7vw, 40px)' }}>{c.title}</h3>
          <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-2 max-w-[26ch] text-tea-text-sec`}>{c.text}</p>
          <div className="mt-auto w-full pt-10 sm:pt-14">
            <p className={`${TYPOGRAPHY_CLASSES.subtitle} border-t border-tea-border py-5 tracking-[0.04em] text-tea-text`}>{c.clause}</p>
          </div>
        </div>
      ))}
    </div>

    <div className="mt-20 sm:mt-24 grid w-full max-w-[1040px] grid-cols-1 items-end gap-y-6 sm:grid-cols-2 sm:gap-x-12 sm:text-left">
      <div>
        <p className={`${TYPOGRAPHY_CLASSES.subtitle} tracking-[0.04em] text-tea-text-sec`}>stay connected</p>
        <p className={`${DISPLAY} italic mt-1 text-tea-text`} style={{ fontSize: 'clamp(26px, 2.5vw, 36px)' }}>it&apos;s nothing without you</p>
      </div>
      <div className="mx-auto w-full max-w-[360px] sm:mx-0 sm:ml-auto">
        <EmailFieldStill />
        <div className="mt-5 sm:text-right"><AccountLinks /></div>
      </div>
    </div>
    <FooterLinks className="mt-14 pt-6 border-t border-tea-border w-full max-w-[1040px] grid grid-cols-3 gap-x-3 gap-y-1 sm:flex sm:flex-wrap sm:justify-center sm:gap-x-7" />
    <div className="h-8 lg:h-12" />
  </div>
);

/* ── Look 3: Colophon ───────────────────────────────────────────────────
   The last page of a book. One column of marks (the wordmark, then the
   three characters set very large in a vertical line), one column of
   words, hairline rules between. Everything hangs from one left edge. */
const LookThree: React.FC = () => {
  const ROW = 'grid grid-cols-[104px_minmax(0,1fr)] sm:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]';
  return (
    <div className={`bg-tea-bg px-6 sm:px-10 ${EDGE} pt-14 sm:pt-20 lg:pt-24 pb-nav-gap-lg`}>
      <div className="mx-auto w-full max-w-[1080px] text-left">
        <span aria-hidden className="block h-px w-full" style={KEYLINE} />

        {/* The mark and what it is. */}
        <div className={`${ROW} items-start gap-y-7 pt-10 sm:pt-14 pb-12 sm:pb-16`}>
          <div className="col-span-2 sm:col-span-1">
            <LogoText size="panel" color="var(--tea-text)" className="h-[clamp(72px,8.6vw,124px)] w-auto" />
          </div>
          <div className="col-span-2 sm:col-span-1 sm:border-l sm:border-tea-border sm:pl-12 lg:pl-16">
            <p className={`${BODY} max-w-[44ch] text-tea-text-sec`}>{HOME_LINE}</p>
            <p className={`${BODY} italic mt-6 tracking-[0.06em] text-tea-text-sec`}>
              <span className="not-italic font-semibold text-tea-text">tea</span> · leaf and water
            </p>
            <p className={`${BODY} italic tracking-[0.06em] text-tea-text-sec`}>
              <span className="not-italic font-semibold text-tea-text">jiā</span> · one sound, three pillars…
            </p>
            <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-4 max-w-[36ch] text-tea-text-sec`}>{JIA_LINE}</p>
          </div>
        </div>

        {/* The three characters down the margin, each beside its meaning. */}
        {FACETS.map(c => (
          <div key={c.zi} className={`${ROW} items-center border-t border-tea-border`}>
            <div className="flex flex-col items-start py-7 sm:py-9">
              <span lang="zh" className="-ml-1 leading-none text-tea-gold" style={{ ...ZI, fontSize: 'clamp(96px, 16vw, 232px)' }}>{c.zi}</span>
            </div>
            <div className="self-stretch flex flex-col justify-center border-l border-tea-border py-7 pl-5 sm:pl-12 lg:pl-16">
              <span className={`${TYPOGRAPHY_CLASSES.bodyLight} italic text-tea-gold`}>jiā</span>
              <h3 className={`${DISPLAY} mt-1 text-tea-text`} style={{ fontSize: 'clamp(32px, 4.4vw, 64px)' }}>{c.title}</h3>
              <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-2 sm:mt-3 max-w-[40ch] text-tea-text-sec`}>{c.text}</p>
            </div>
          </div>
        ))}

        <span aria-hidden className="block h-px w-full" style={KEYLINE} />
        <p className={`${DISPLAY} italic py-10 sm:py-14 text-tea-text`} style={{ fontSize: 'clamp(27px, 3.3vw, 46px)', lineHeight: 1.25 }}>
          {FACETS.map(c => <span key={c.clause} className="block sm:inline">{c.clause} </span>)}
        </p>
        <span aria-hidden className="block h-px w-full" style={KEYLINE} />

        <div className={`${ROW} items-end gap-y-6 pt-12 sm:pt-16`}>
          <div className="col-span-2 sm:col-span-1">
            <p className={`${TYPOGRAPHY_CLASSES.subtitle} tracking-[0.04em] text-tea-text-sec`}>stay connected</p>
            <p className={`${DISPLAY} italic mt-1 text-tea-text`} style={{ fontSize: 'clamp(26px, 2.5vw, 36px)' }}>it&apos;s nothing without you</p>
          </div>
          <div className="col-span-2 sm:col-span-1 sm:pl-12 lg:pl-16">
            <div className="max-w-[400px]"><EmailFieldStill align="left" /></div>
            <div className="mt-5"><AccountLinks /></div>
          </div>
        </div>
        <FooterLinks className="mt-14 sm:mt-20 pt-6 border-t border-tea-border grid grid-cols-3 gap-x-3 gap-y-1 sm:flex sm:flex-wrap sm:justify-between" />
        <div className="h-8 lg:h-12" />
      </div>
    </div>
  );
};

const FooterMeaningPreview: React.FC = () => {
  const [params] = useSearchParams();
  const look = params.get('look') ?? '1';
  return (
    // The app's page padding is undone so the band runs edge to edge, as it does on the home page.
    <div className="min-h-screen bg-tea-bg lining-nums -mx-4 md:-mx-6 lg:-mr-10 lg:ml-[calc(-1*var(--teajia-sidebar-w)-2.5rem)]">
      <section aria-label="The house" data-look={look}>
        {look === '2' ? <LookTwo /> : look === '3' ? <LookThree /> : <LookOne />}
      </section>
    </div>
  );
};

export default FooterMeaningPreview;
