/**
 * /wisdom/map. The Wisdom web, walked from one thing outward (Adrian, 2026-12-23:
 * "every single tea that uses that term is interconnected... so we can see and
 * visualize this web"; his yes at 01:49 to ideas 1, 2 and 5). It opens on one tea,
 * page or country (`?at=`, a step) with its named ties; a tap moves the middle and
 * the trail above leads back. The whole web is the last view (`?view=whole`, a step),
 * laid out once at build time by scripts/wisdom-graph/build.mjs.
 */
import React, { useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStepParam } from '../../hooks/useStepParam';
import { TIE_KINDS, WEB_LAYOUT, WEB_PAGES, labelOf, mapHref, pageNode, type TieKind, type WebPage } from '../../wisdom/web';
import { PAGE, PageHead, SPACE, WisdomSubNav } from './wisdomShared';
import { TieSample, WebStem, useWebShop } from './WisdomWeb';

const START = 'country:china';
const KEY: TieKind[] = ['sits-in', 'kind-of', 'found-on'];
const NAMED_KINDS = new Set(['tea_type', 'tea_family', 'major_region']);

type Point = [number, number, number];

/** Every tie in the whole web as a line, from the built layout. */
function wholeLines(): Array<{ from: Point; to: Point; kind: TieKind }> {
  const lines: Array<{ from: Point; to: Point; kind: TieKind }> = [];
  const add = (a: string, b: string, kind: TieKind) => {
    const from = WEB_LAYOUT[a]; const to = WEB_LAYOUT[b];
    if (from && to) lines.push({ from, to, kind });
  };
  for (const page of WEB_PAGES.values()) {
    const id = `page:${page.id}`;
    if (page.parent) add(id, `page:${page.parent}`, 'sits-in');
    else if (page.country) add(id, `country:${page.country}`, 'sits-in');
    if (page.kindOf && page.kindOf !== page.parent) add(id, `page:${page.kindOf}`, 'kind-of');
    for (const type of page.foundOn ?? []) add(id, `page:${type}`, 'found-on');
  }
  return lines;
}

/** A tie in the tree runs straight; a found-on tie bows through the middle. */
function tiePath(line: { from: Point; to: Point; kind: TieKind }): string {
  const [x1, y1] = line.from; const [x2, y2] = line.to;
  if (line.kind !== 'found-on') return `M${x1} ${y1}L${x2} ${y2}`;
  const cx = 500 + ((x1 + x2) / 2 - 500) * 0.25; const cy = 500 + ((y1 + y2) / 2 - 500) * 0.25;
  return `M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`;
}

const STROKE: Record<string, { width: number; dash?: string; tone: string }> = {
  solid: { width: 1, tone: 'stroke-tea-text-dim' },
  double: { width: 2.2, tone: 'stroke-tea-text-dim' },
  dotted: { width: 1.2, dash: '2 4', tone: 'stroke-tea-gold' },
};

const WholeWeb: React.FC<{ at: string }> = ({ at }) => {
  const navigate = useNavigate();
  const lines = useMemo(wholeLines, []);
  const nodes = Object.entries(WEB_LAYOUT);
  const open = (id: string) => navigate(mapHref(id));
  return (
    <svg viewBox="-120 -120 1240 1240" className="w-full h-auto" role="group" aria-label="The whole Wisdom web">
      {lines.map((line, index) => {
        const style = STROKE[TIE_KINDS[line.kind].line];
        return <path key={index} d={tiePath(line)} fill="none" className={style.tone} strokeOpacity={0.6} strokeWidth={style.width} strokeDasharray={style.dash} />;
      })}
      {nodes.map(([id, [x, y, angle]]) => {
        const page: WebPage | undefined = id.startsWith('page:') ? WEB_PAGES.get(id.slice(5)) : undefined;
        const big = id.startsWith('country:') || (page && NAMED_KINDS.has(page.kind));
        const here = id === at;
        const label = pageNode(id.slice(id.indexOf(':') + 1))?.label ?? id;
        const right = Math.cos((angle * Math.PI) / 180) >= 0;
        return (
          <g key={id} role="link" tabIndex={0} aria-label={label} className="cursor-pointer group"
            onClick={() => open(id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(id); } }}>
            <title>{label}</title>
            <circle cx={x} cy={y} r={here ? 7 : big ? 5 : 3.5}
              className={here ? 'fill-tea-gold' : big ? 'fill-tea-text' : 'fill-tea-text-sec group-hover:fill-tea-gold'} />
            <text transform={`translate(${x} ${y}) rotate(${right ? angle : angle + 180})`} x={right ? 9 : -9} dy="0.35em"
              textAnchor={right ? 'start' : 'end'} fontSize={big ? 15 : 12}
              className={`font-sans ${here ? 'fill-tea-gold' : big ? 'fill-tea-text' : 'fill-tea-text-sec group-hover:fill-tea-gold'}`}>
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

const WisdomMapPage: React.FC = () => {
  const [at] = useStepParam('at', START);
  const [view, setView] = useStepParam('view', 'walk');
  const shop = useWebShop();
  const { state } = useLocation() as { state?: { trail?: string[] } };
  const trail = (state?.trail ?? []).filter(id => id !== at).slice(-4);
  const here = labelOf(at, shop) || labelOf(START, shop);
  const whole = view === 'whole';

  return (
    <article className={PAGE}>
      <Helmet>
        <title>{`${here} in the web · The Tea Wisdom Base · Teajia`}</title>
        <meta name="description" content={`${here} and what it ties to in the Tea Wisdom Base: where it sits, what kind it is, what it is found on and the teas that carry it.`} />
      </Helmet>
      <WisdomSubNav active="overview" />
      <div className="mt-7">
        <PageHead kind="The web" title={whole ? 'Every tie' : here} />
      </div>
      <div className={SPACE.section}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Where you have walked" className="flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-ui-13 text-tea-text-sec">
            {trail.map(id => (
              <React.Fragment key={id}>
                <Link to={mapHref(id)} className="hover:text-tea-gold transition-colors">{labelOf(id, shop)}</Link>
                <span aria-hidden>·</span>
              </React.Fragment>
            ))}
            {trail.length > 0 && <span className="text-tea-text">{here}</span>}
          </nav>
          <div className="flex gap-2">
            <button type="button" aria-pressed={!whole} onClick={() => setView(null)}
              className={`tap-target rounded-full border px-3 py-1 font-sans text-ui-13 transition-colors ${!whole ? 'border-tea-gold text-tea-text' : 'border-tea-border text-tea-text-sec hover:text-tea-text'}`}>
              From here
            </button>
            <button type="button" aria-pressed={whole} onClick={() => setView('whole')}
              className={`tap-target rounded-full border px-3 py-1 font-sans text-ui-13 transition-colors ${whole ? 'border-tea-gold text-tea-text' : 'border-tea-border text-tea-text-sec hover:text-tea-text'}`}>
              Whole web
            </button>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-tea-border bg-tea-surface p-4 sm:p-8">
          {whole ? <WholeWeb at={at} /> : (
            <WebStem at={at} shop={shop} walk limit={Infinity} trail={[...trail, at]}
              middle={(() => {
                const node = at.startsWith('tea:') ? { href: shop.get(at.slice(4))?.href ?? null } : pageNode(at.slice(at.indexOf(':') + 1));
                return node?.href ? (
                  <Link to={node.href} className="mt-1 inline-block font-sans text-ui-12 text-tea-gold hover:text-tea-gold-lt transition-colors">
                    {at.startsWith('tea:') ? 'Open the tea' : 'Read the page'}
                  </Link>
                ) : null;
              })()} />
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
          {KEY.map(kind => (
            <span key={kind} className="flex items-center gap-2 font-sans text-ui-12 text-tea-text-sec">
              <TieSample kind={kind} />
              {TIE_KINDS[kind].label.toLowerCase()}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
};

export default WisdomMapPage;
