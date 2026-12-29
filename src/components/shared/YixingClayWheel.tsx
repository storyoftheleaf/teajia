/**
 * The Yixing clay wheel (Adrian picked it on 2026-12-29): the colors Yixing clay
 * takes in the fire, around a teapot's photograph. `YixingClayPanel` is the
 * panel on every Yixing teapot's page; `YixingClayPage` uses the same frame.
 *
 * A slice lights only for the clay the teapot's own record names. When none is
 * named the whole wheel stays bright: never light a closest color.
 */
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { mediaUrl } from '../../lib/mediaUrl';
import type { YixingTeapotClay } from '../../wisdom/teawareClay';
import { YIXING_WHEEL, YIXING_WHEEL_PICTURE, yixingClayById, yixingClayHref, type YixingClay } from '../../wisdom/yixingClays';
import './yixing-clay.css';

const SIZE = 560;
const MID = SIZE / 2;
const OUTER = MID - 8;
const INNER = OUTER * 0.56;
const STEP = (Math.PI * 2) / YIXING_WHEEL.length;
const SLICE_W = 2 * OUTER * Math.sin(STEP / 2) + 4;
const LIFT = 7;

const at = (radius: number, angle: number) => `${(MID + Math.sin(angle) * radius).toFixed(2)} ${(MID - Math.cos(angle) * radius).toFixed(2)}`;
const SLICES = YIXING_WHEEL.map((slice, index) => {
  const angle = index * STEP;
  const [from, to] = [angle - STEP / 2, angle + STEP / 2];
  return {
    ...slice, index,
    turn: (angle * 180) / Math.PI,
    lift: `translate(${(Math.sin(angle) * LIFT).toFixed(2)} ${(-Math.cos(angle) * LIFT).toFixed(2)})`,
    path: `M${at(OUTER, from)}A${OUTER} ${OUTER} 0 0 1 ${at(OUTER, to)}L${at(INNER, to)}A${INNER} ${INNER} 0 0 0 ${at(INNER, from)}Z`,
  };
});

export function YixingClayWheel({ lit, photo, middle, links = false }: {
  /** The clay whose slices light. None, or one with no place on the wheel: the whole wheel is bright. */
  lit?: YixingClay;
  photo?: string;
  /** Chinese name shown in the middle when there is no photograph. */
  middle?: string;
  /** Each slice opens its clay on /wisdom/yixing-clay. */
  links?: boolean;
}) {
  const id = useId();
  const onWheel = Boolean(lit && YIXING_WHEEL.some(slice => slice.clay === lit.id));
  const label = !lit ? 'The colors Yixing clay takes in the fire'
    : onWheel ? `The colors ${lit.name} takes in the fire, lit on the wheel of Yixing clays` : 'The wheel of Yixing clays';
  return (
    <svg className="yixing-wheel" viewBox={`0 0 ${SIZE} ${SIZE}`} role={links ? 'group' : 'img'} aria-label={label}>
      <defs>
        {SLICES.map(slice => <clipPath key={slice.index} id={`${id}-${slice.index}`}><path d={slice.path} /></clipPath>)}
        <clipPath id={`${id}-middle`}><circle cx={MID} cy={MID} r={INNER - 7} /></clipPath>
      </defs>
      {SLICES.map(slice => {
        const on = slice.clay === lit?.id;
        const art = (
          <g className="yixing-wheel__slice" data-lit={on || undefined} data-dim={(onWheel && !on) || undefined} transform={on ? slice.lift : undefined}>
            <g clipPath={`url(#${id}-${slice.index})`}>
              {/* One picture holds every slice; each place shows its own strip of it. */}
              <image href={YIXING_WHEEL_PICTURE} preserveAspectRatio="none" transform={`rotate(${slice.turn} ${MID} ${MID})`}
                x={MID - SLICE_W / 2 - slice.index * SLICE_W} y={MID - OUTER - 2} width={SLICE_W * YIXING_WHEEL.length} height={OUTER - INNER + 8} />
            </g>
            <path className="yixing-wheel__edge" d={slice.path} />
          </g>
        );
        if (!links) return <g key={slice.index}>{art}</g>;
        const name = yixingClayById(slice.clay)?.name ?? slice.color;
        return (
          <Link key={slice.index} to={yixingClayHref(slice.clay)} aria-label={slice.color === name ? name : `${slice.color}, ${name}`} aria-current={on ? 'true' : undefined}>
            <title>{slice.color === name ? name : `${slice.color} (${name})`}</title>
            {art}
          </Link>
        );
      })}
      {photo
        ? <image href={mediaUrl(photo)} x={MID - INNER} y={MID - INNER} width={INNER * 2} height={INNER * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}-middle)`} />
        : middle && <text className="yixing-wheel__han" x={MID} y={MID} textAnchor="middle" dominantBaseline="central" data-long={middle.length > 3 || undefined}>{middle}</text>}
    </svg>
  );
}

/** The panel's frame: the wheel on one side, the clay's name and words on the other. */
export function YixingClayFrame({ wheel, heading: Heading = 'h2', name, chinese, english, children }: {
  wheel: ReactNode;
  heading?: 'h1' | 'h2';
  name: string;
  chinese?: string;
  english?: string;
  children?: ReactNode;
}) {
  return (
    <div className="yixing-panel">
      <div className="yixing-panel__wheel">{wheel}</div>
      <div className="yixing-panel__words">
        <p className="yixing-panel__kicker">The clay</p>
        <Heading className="yixing-panel__name">{name}{chinese && <> <span lang="zh">{chinese}</span></>}</Heading>
        {english && <p className="yixing-panel__english">{english}</p>}
        {children}
      </div>
    </div>
  );
}

/** Which of a clay's slices are photographs and which are drawn, said in plain words. */
function slicesSaid(clay: YixingClay) {
  const slices = YIXING_WHEEL.filter(slice => slice.clay === clay.id);
  const photos = slices.filter(slice => slice.photo).length;
  if (!slices.length) return undefined;
  if (photos === slices.length) return 'A photograph of the fired clay at the museum in Yixing.';
  if (!photos) return slices.length > 1 ? 'Drawn from fired pots.' : 'Drawn from a fired pot.';
  return `One is a photograph from the museum in Yixing. The ${slices.length > 2 ? 'others are' : 'other is'} drawn from fired pots.`;
}

export function YixingClayFacts({ clay, wheel = false }: {
  clay: YixingClay;
  /** Also say where its colors on the wheel come from. */
  wheel?: boolean;
}) {
  const rows = [['Feels like', clay.feel], ['Up close', clay.close], ['Its teas', clay.teas], ['Shrinks in the kiln', clay.shrinks], ['On the wheel', wheel ? slicesSaid(clay) : undefined]]
    .filter((row): row is [string, string] => Boolean(row[1]));
  if (!rows.length) return null;
  return <dl className="yixing-panel__facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function YixingClayPanel({ teapot, photo }: { teapot: YixingTeapotClay; photo?: string }) {
  const { clay, possibly, otherName, history } = teapot;
  const wheel = <YixingClayWheel lit={clay} photo={photo} middle={clay?.chinese ?? '宜兴'} />;
  const read = clay ?? possibly;
  const opening = possibly ? `This teapot is possibly ${possibly.name}.` : otherName ? '' : 'Its exact clay hasn’t been named.';
  return (
    <section aria-label="Clay" className="yixing-section">
      <YixingClayFrame wheel={wheel} name={clay?.name ?? otherName ?? 'Yixing clay'} chinese={clay?.chinese ?? (otherName ? undefined : '宜兴')} english={clay?.english ?? (otherName && 'Yixing clay')}>
        {clay ? <YixingClayFacts clay={clay} />
          : <p className="yixing-panel__line">{opening} These are the colors Yixing clay takes in the fire, so you can hold this teapot up against them.</p>}
        {history && <p className="yixing-panel__line">{history}</p>}
        <Link className="btn-secondary btn-words yixing-panel__go" to={yixingClayHref(read?.id)}>{read ? `Read about ${read.name}` : 'See all the clays'}</Link>
      </YixingClayFrame>
    </section>
  );
}
