/**
 * A Yixing clay's measured facts as drawings on one grid (Adrian, 2026-12-29:
 * "make them more iconic"): iron as dots in a hundred, the kiln's heat on a
 * thermometer, tiny holes beside porcelain and pottery, a pot shrinking inside
 * its wet outline, and where in the hill it lies. Filled with the clay's own
 * fired surface.
 */
import React, { useId } from 'react';
import { claySurface } from '../../wisdom/yixingClayGuide';

export interface ClayFact { kind: string; label: string; value: string; note?: string; from: string; draw: (number | string)[] | string }

const POT = 'M30 62C22 58 14 50 7 38L13 34C20 41 27 45 33 45C37 38 45 34 55 33C54 27 57 24 61 24S68 27 67 33C78 34 86 38 90 45C102 38 114 45 113 57C112 70 101 78 89 77L87 71C97 72 106 67 107 57C107 49 100 46 93 51C95 58 93 68 87 77C80 85 42 85 35 77C31 72 30 67 30 62Z';
const HILL = 'M0 100C30 92 46 56 84 36C104 26 122 24 140 34C176 54 196 90 240 100V140H0Z';
const SHORE = 'M0 34H50C62 62 84 72 120 72S178 62 190 34H240';

const Iron = ({ parts, fill }: { parts: number; fill: string }) => (
  <svg viewBox="0 0 200 50" aria-hidden="true">
    {Array.from({ length: 100 }, (_, i) => <circle key={i} cx={5 + (i % 20) * 10} cy={5 + Math.floor(i / 20) * 10} r="3.6" fill={i < parts ? fill : undefined} className={i < parts ? undefined : 'rest'} />)}
  </svg>
);

const Heat = ({ from, to, fill }: { from: number; to: number; fill: string }) => {
  const x = (degrees: number) => 8 + ((degrees - 1000) / 250) * 224;
  const [low, high] = from === to ? [from - 4, to + 4] : [from, to];
  return (
    <svg viewBox="0 0 240 64" aria-hidden="true">
      <rect x={x(low)} y="8" width={x(high) - x(low)} height="24" fill={fill} />
      {Array.from({ length: 26 }, (_, i) => 1000 + i * 10).map(degrees => (
        <path key={degrees} className="line" d={`M${x(degrees)} 34v${degrees % 100 ? (degrees % 50 ? 4 : 7) : 11}`} />
      ))}
      {[1000, 1100, 1200].map(degrees => <text key={degrees} x={x(degrees) + (degrees === 1000 ? 6 : 0)} y="58">{degrees}°</text>)}
    </svg>
  );
};

/** Holes in a hundred parts of wall, spread the same way every time. */
const HOLES = Array.from({ length: 35 }, (_, i) => (i * 13) % 35).map(i => [8 + (i % 7) * 9 + ((i * 5) % 3), 7 + Math.floor(i / 7) * 8.5 + ((i * 7) % 3)]);
const Holes = ({ parts, fill }: { parts: number; fill: string }) => (
  <svg viewBox="0 0 216 64" aria-hidden="true">
    {([[2, undefined, 'porcelain', 'Porcelain'], [parts, fill, undefined, 'This clay'], [17, undefined, 'pottery', 'Pottery']] as const).map(([count, paint, className, name], i) => (
      <g key={name} transform={`translate(${i * 74} 0)`}>
        <rect width="68" height="48" fill={paint} className={className} />
        {HOLES.slice(0, count).map(([cx, cy]) => <circle key={`${cx} ${cy}`} cx={cx} cy={cy} r="1.9" className="hole" />)}
        <text x="34" y="60">{name}</text>
      </g>
    ))}
  </svg>
);

const Shrink = ({ parts, most, fill }: { parts: number; most?: number; fill: string }) => {
  const pot = (lost: number, props: React.SVGProps<SVGPathElement>) => {
    const scale = 1 - lost / 100;
    return <path d={POT} transform={`translate(${60 * (1 - scale)} ${83 * (1 - scale)}) scale(${scale})`} {...props} />;
  };
  return (
    <svg viewBox="0 18 120 70" aria-hidden="true">
      {pot(parts, { fill, opacity: most ? 0.45 : 1 })}
      {most && pot(most, { fill })}
      {pot(0, { className: 'dash' })}
    </svg>
  );
};

const Dug = ({ where, fill, id }: { where: string; fill: string; id: string }) => {
  const flat = (seam: React.ReactNode) => <><rect className="earth" y="40" width="240" height="100" />{seam}<path className="line" d="M0 40H240" /></>;
  const hill = (seam: React.ReactNode) => (
    <>
      <clipPath id={`${id}-hill`}><path d={HILL} /></clipPath>
      <g clipPath={`url(#${id}-hill)`}><rect className="earth" width="240" height="140" />{seam}</g>
      <path className="line" d={HILL} />
    </>
  );
  const drawn: Record<string, React.ReactNode> = {
    all: hill(<rect fill={fill} width="240" height="140" />),
    low: hill(<path fill={fill} d="M-4 104Q120 88 244 104V122Q120 106 -4 122Z" />),
    under: flat(<><rect className="earth" y="40" width="240" height="32" /><rect fill={fill} y="78" width="240" height="22" /></>),
    soft: flat(<rect fill={fill} y="46" width="240" height="34" />),
    pool: <><path className="earth" d={`${SHORE}V140H0Z`} /><path className="water" d="M55 46H185C174 66 154 72 120 72S66 66 55 46Z" /><rect fill={fill} y="86" width="240" height="18" /><path className="line" d={SHORE} /></>,
    mine: flat(<><rect fill={fill} y="62" width="240" height="14" /><path className="hole" d="M112 40H130V100H184V116H112Z" /></>),
  };
  return <svg viewBox="0 14 240 108" aria-hidden="true">{drawn[where]}</svg>;
};

const ClayGlance: React.FC<{ clay: string; facts: ClayFact[] }> = ({ clay, facts }) => {
  const id = useId();
  const surface = claySurface(clay);
  const fill = surface ? `url(#${id}-clay)` : 'var(--tea-text-dim)';
  const drawing = ({ kind, draw }: ClayFact) => {
    const [a, b] = Array.isArray(draw) ? draw.map(Number) : [];
    if (kind === 'iron') return <Iron parts={a} fill={fill} />;
    if (kind === 'heat') return <Heat from={a} to={b} fill={fill} />;
    if (kind === 'pore') return <Holes parts={a} fill={fill} />;
    if (kind === 'shrink') return <Shrink parts={a} most={b} fill={fill} />;
    return <Dug where={String(draw)} fill={fill} id={id} />;
  };
  return (
    <>
      {surface && (
        <svg width="0" height="0" className="absolute" aria-hidden="true">
          <pattern id={`${id}-clay`} width="120" height="80" patternUnits="userSpaceOnUse"><image href={surface} width="120" height="80" preserveAspectRatio="xMidYMid slice" /></pattern>
        </svg>
      )}
      <dl className="clay-glance">
        {facts.map(fact => (
          <div key={fact.kind}>
            <figure>{drawing(fact)}</figure>
            <div className="clay-glance__words">
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
              {fact.note && <dd>{fact.note}</dd>}
              <dd>{fact.from}</dd>
            </div>
          </div>
        ))}
      </dl>
    </>
  );
};

export default ClayGlance;
