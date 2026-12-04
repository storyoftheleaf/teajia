/**
 * The tea space drawings: thin gold line on the dark ground, one stroke
 * width everywhere (1px on screen at any size, through non-scaling-stroke in
 * teaSpace.css). Every cup is the small handleless Chinese cup, never a
 * coffee cup. Decorative: each is aria-hidden, the words beside it carry the
 * meaning.
 */
import React from 'react';

/** The small handleless cup, in line. Shared with the table card's seats. */
export const CUP = 'M0 0 H20 M1 0 Q2 9 7 11 H13 Q18 9 19 0 M7.5 11 V13 H12.5 V11';

const Svg: React.FC<{ viewBox: string; className?: string; children: React.ReactNode }> = ({ viewBox, className, children }) => (
  <svg className={`tsb-dr${className ? ` ${className}` : ''}`} viewBox={viewBox} aria-hidden="true" focusable="false">
    {children}
  </svg>
);

const Cup: React.FC<{ x: number; y: number; s?: number }> = ({ x, y, s = 1 }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d={CUP} />
);

const TeapotShape: React.FC = () => (
  <>
    <path d="M36 42 C30 64 46 76 64 76 C82 76 98 64 92 42 C88 31 76 28 64 28 C52 28 40 31 36 42 Z" />
    <path d="M47 31 Q64 14 81 31" /><circle cx="64" cy="19" r="3" />
    <path d="M35 46 C26 44 22 38 16 30 M37 60 C24 58 17 44 11 33 L16 30" />
    <path d="M92 44 C113 40 113 69 88 66 M93 50 C105 48 105 62 90 60" />
    <path d="M52 76 V78.5 H76 V76" />
  </>
);

/** Two cups on a table line, steam rising. */
const TwoCupsShape: React.FC = () => (
  <>
    <Cup x={8} y={30} /><Cup x={36} y={30} /><path d="M3 43 H61" />
    <path d="M18 24 q-2.5 -3 0 -6 q2.5 -3 0 -6 M46 24 q-2.5 -3 0 -6 q2.5 -3 0 -6" />
  </>
);

/** A kettle on its stand, steam rising. */
const KettleShape: React.FC = () => (
  <>
    <ellipse cx="33" cy="38" rx="14" ry="11" /><path d="M25 28.6 Q33 23 41 28.6" /><circle cx="33" cy="23.4" r="2" />
    <path d="M20 33 C17 10 49 10 46 33" /><path d="M19.5 36 L11 30 M20.5 42 L9 32.5 L11 30" />
    <path d="M24 47.5 L20 57 M42 47.5 L46 57 M15 57 H51" />
    <path d="M8 26 q-3 -4 0 -8 q3 -4 0 -8" />
  </>
);

/** A shelf of cakes, the shop's own wall. */
const ShelfShape: React.FC = () => (
  <>
    <rect x="8" y="6" width="32" height="24" />
    <path d="M8 14 H40 M8 22 H40 M24 6 V30 M11 37 H37 M13 37 V43 M35 37 V43" />
    <circle cx="14" cy="11.3" r="2" /><circle cx="19.5" cy="11.3" r="2" /><circle cx="31" cy="19.3" r="2" /><circle cx="16" cy="27.3" r="2" /><circle cx="34" cy="27.3" r="2" />
  </>
);

export const TwoCupsDrawing: React.FC<{ className?: string }> = ({ className }) => (
  <Svg viewBox="0 0 64 64" className={className}><TwoCupsShape /></Svg>
);

export const KettleDrawing: React.FC<{ className?: string }> = ({ className }) => (
  <Svg viewBox="0 0 66 64" className={className}><KettleShape /></Svg>
);

export const ShelfDrawing: React.FC<{ className?: string }> = ({ className }) => (
  <Svg viewBox="0 0 48 48" className={className}><ShelfShape /></Svg>
);

/** The low tea table drawn in line: a branch in a vase, the teapot, three cups. */
export const TeaTableDrawing: React.FC = () => (
  <Svg viewBox="0 0 342 92">
    <path d="M14 64 H328 M20 68 H322 M14 64 V68 H20 M328 64 V68 H322 M40 68 V88 M302 68 V88 M46 68 V80 H296 V68" />
    <g transform="translate(140 28.8) scale(0.45)"><TeapotShape /></g>
    <Cup x={206} y={51} /><Cup x={232} y={51} /><Cup x={258} y={51} />
    <path d="M84 64 V52 q0 -4 4 -4 h3 q4 0 4 4 V64 M89.5 48 C88 34 96 28 103 20 M91 38 C86 34 84 30 81 27 M95 30 C99 30 102 28 105 27" />
    <path d="M142 38 q-3 -4 0 -8 q3 -4 0 -8" />
  </Svg>
);

/** One seat: the cup on its line, with steam that rises only inside a `.steaming` row. */
export const SeatCup: React.FC<{ className?: string; delay?: number }> = ({ className, delay = 0 }) => (
  <Svg viewBox="-5 -16 30 30" className={className}>
    <path d={CUP} /><path d="M-5 13.5 H25" />
    <path className="tsb-steam" style={{ animationDelay: `${delay}ms` }} d="M10 -3 q-2.5 -3 0 -6 q2.5 -3 0 -6" />
  </Svg>
);

export type DoorDrawingKind = 'request' | 'link' | 'open';

/** How a guest gets a seat, drawn: a closed door, an open door with a cup inside, a door with a lantern outside. */
export const DoorDrawing: React.FC<{ kind: DoorDrawingKind; className?: string }> = ({ kind, className }) => (
  <Svg viewBox="0 0 64 60" className={className}>
    {kind === 'request' && <><path d="M8 54 H56 M18 54 V8 H46 V54 M23 54 V13 H41 V54" /><circle cx="37" cy="34" r="1.6" /></>}
    {kind === 'link' && <>
      <path d="M6 54 H58 M16 54 V8 H44 V54 M44 8 L55 14 V58 L44 54" />
      <path transform="translate(22.5 40) scale(0.75)" d={CUP} /><path d="M30 35 q-2 -2.5 0 -5 q2 -2.5 0 -5" />
    </>}
    {kind === 'open' && <>
      <path d="M6 54 H58 M11 54 V8 H39 V54 M16 54 V13 H34 V54" /><circle cx="30" cy="34" r="1.6" />
      <path d="M39 12 H50 V17" /><rect x="45" y="17" width="10" height="13" rx="4" />
      <path d="M50 33 V36 M58 23.5 H61 M56.5 30.5 L58.5 32.5 M43.5 30.5 L41.5 32.5" />
    </>}
  </Svg>
);

/** The five steps as one path of numbered nodes, each with its small drawing. */
export const FiveStepsPath: React.FC = () => (
  <Svg viewBox="0 0 342 100" className="tsb-dr-path">
    <path d="M2 70 H28" />
    <path d="M28 70 C64 70 64 82 100 82 C135.5 82 135.5 70 171 70 C206.5 70 206.5 82 242 82 C278 82 278 70 314 70" />
    <path d="M314 70 H340" />
    <g transform="translate(9 14) scale(0.6)"><TwoCupsShape /></g>
    <circle className="tsb-node" cx="28" cy="70" r="10.5" /><text x="28" y="75" textAnchor="middle">1</text>
    <g transform="translate(81 26) scale(0.6)">
      <rect x="9" y="9" width="46" height="46" /><path className="tsb-dash" d="M32 9 V55 M9 32 H55" />
      <circle cx="20.5" cy="20.5" r="5" />
      <circle cx="49" cy="20.5" r="1.5" /><circle cx="45.2" cy="25.73" r="1.5" /><circle cx="39.05" cy="23.73" r="1.5" /><circle cx="39.05" cy="17.27" r="1.5" /><circle cx="45.2" cy="15.27" r="1.5" />
      <circle cx="20.5" cy="43.5" r="2" /><rect x="38" y="40" width="11" height="7" rx="1" />
    </g>
    <circle className="tsb-node" cx="100" cy="82" r="10.5" /><text x="100" y="87" textAnchor="middle">2</text>
    <g transform="translate(152 14) scale(0.6)">
      <path d="M24 55 H9 V9 H55 V55 H38" />
      <rect className="tsb-dash" x="21" y="24" width="22" height="13" rx="1.5" />
      <circle className="tsb-dash" cx="15" cy="30.5" r="3" /><circle className="tsb-dash" cx="49" cy="30.5" r="3" />
      <rect x="14" y="13" width="20" height="4" rx="1" />
    </g>
    <circle className="tsb-node" cx="171" cy="70" r="10.5" /><text x="171" y="75" textAnchor="middle">3</text>
    <g transform="translate(223 26) scale(0.6)">
      <g transform="translate(-1 2) scale(0.5)"><TeapotShape /></g>
      <Cup x={40} y={43} s={0.75} /><Cup x={22} y={47} s={0.75} /><path d="M4 57 H60" />
    </g>
    <circle className="tsb-node" cx="242" cy="82" r="10.5" /><text x="242" y="87" textAnchor="middle">4</text>
    <g transform="translate(295 14) scale(0.6)"><KettleShape /></g>
    <circle className="tsb-node" cx="314" cy="70" r="10.5" /><text x="314" y="75" textAnchor="middle">5</text>
  </Svg>
);

/** The four purposes as room plans. */
export type RoomPlanKind = 'many' | 'social' | 'quiet' | 'mixed';

const SOCIAL_SEATS = [[57.02, 47.84], [50.19, 52], [43.17, 48.16], [42.98, 40.16], [49.81, 36], [56.83, 39.84]];
const SOCIAL_STOOLS = [[75, 44], [62.5, 65.65], [37.5, 65.65], [25, 44], [37.5, 22.35], [62.5, 22.35]];

export const RoomPlan: React.FC<{ kind: RoomPlanKind }> = ({ kind }) => (
  <Svg viewBox="0 0 100 100">
    {kind === 'many' && (
      <>
        <path d="M8 40 V8 H92 V40 M92 60 V92 H8 V60" />
        <rect x="30" y="14" width="40" height="6" rx="1" />
        <rect x="28" y="43" width="44" height="14" rx="2" />
        {[34, 45, 56, 67].map((cx) => (
          <React.Fragment key={cx}><circle cx={cx} cy="37.5" r="2.8" /><circle cx={cx} cy="62.5" r="2.8" /></React.Fragment>
        ))}
        <path className="tsb-dash" d="M1 50 C14 50 16 28 30 27.5 H70 C84 28 86 50 99 50 M1 50 C14 50 16 72 30 72.5 H70 C84 72 86 50 99 50" />
        <path d="M95 46.5 L99 50 L95 53.5" />
      </>
    )}
    {kind === 'social' && (
      <>
        <path d="M66 92 H8 V8 H92 V92 H84 M66 92 V74" /><path className="tsb-dash" d="M66 74 A18 18 0 0 1 84 92" />
        <circle cx="50" cy="44" r="13" /><circle cx="50" cy="44" r="3" />
        {SOCIAL_SEATS.map(([cx, cy]) => <circle key={`s${cx}`} cx={cx} cy={cy} r="1.1" />)}
        {SOCIAL_STOOLS.map(([cx, cy]) => <circle key={`t${cx}-${cy}`} cx={cx} cy={cy} r="4" />)}
      </>
    )}
    {kind === 'quiet' && (
      <>
        <path d="M8 42 V92 H92 V42" /><path d="M8 42 H36 M64 42 H92" /><path className="tsb-dash" d="M36 42 H64" />
        <circle cx="50" cy="20" r="3.4" /><circle className="tsb-dash" cx="50" cy="20" r="9" />
        <path className="tsb-dash" d="M33 26 A18 18 0 0 1 67 26 M22 30 A30 30 0 0 1 78 30" />
        <rect x="40" y="57" width="20" height="9" rx="1.5" /><circle cx="50" cy="61.5" r="1.4" />
        <circle cx="50" cy="78" r="5" />
      </>
    )}
    {kind === 'mixed' && (
      <>
        <path d="M30 92 H8 V8 H92 V92 H48" />
        <path className="tsb-dash" d="M52 8 V54 H92" />
        <rect x="14" y="13" width="30" height="6" rx="1" /><rect x="13" y="25" width="6" height="24" rx="1" /><rect x="29" y="33" width="14" height="8" rx="1" />
        <circle cx="72" cy="30" r="8" /><circle cx="81.9" cy="39.9" r="3" /><circle cx="62.1" cy="39.9" r="3" /><circle cx="62.1" cy="20.1" r="3" /><circle cx="81.9" cy="20.1" r="3" />
        <rect x="64" y="66" width="16" height="8" rx="1.5" /><circle cx="72" cy="83" r="4" />
        <circle cx="24" cy="70" r="4" /><circle cx="38" cy="70" r="4" /><rect x="18" y="77" width="26" height="7" rx="1.5" />
      </>
    )}
  </Svg>
);

/** The four room plans in a square, each with its label in spaced capitals. */
export const RoomPlans: React.FC<{ plans: { kind: RoomPlanKind; label: string }[] }> = ({ plans }) => (
  <div className="tsb-plans">
    {plans.map((p) => (
      <div key={p.kind} className="tsb-plan">
        <RoomPlan kind={p.kind} />
        <div className="tsb-plan-label">{p.label}</div>
      </div>
    ))}
  </div>
);

/** The small plans and elevations at the start of a "made this way" row. */
export type SpaceGlyphKind = 'resort' | 'home' | 'studio' | 'ceremonial' | 'shop';

const CEREMONY_SEATS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6;
  return [24 + 17 * Math.cos(a), 24 + 17 * Math.sin(a)];
});

export const SpaceGlyph: React.FC<{ kind: SpaceGlyphKind }> = ({ kind }) => (
  <Svg viewBox="0 0 48 48" className="tsb-glyph">
    {kind === 'resort' && (
      <><path d="M3 21 L24 7 L45 21 M8 21 H40 M11 21 V40 M37 21 V40 M3 40 H45 M17 33 H31 M19 33 V40 M29 33 V40" /><circle cx="24" cy="30" r="2.2" /></>
    )}
    {kind === 'home' && (
      <><path d="M8 22 L24 9 L40 22 V40 H8 Z M17 32 H31 M19 32 V40 M29 32 V40" /><Cup x={20} y={25.4} s={0.4} /></>
    )}
    {kind === 'studio' && (
      <><rect x="16" y="17" width="16" height="14" rx="1.5" /><circle cx="8.5" cy="24" r="4" /><circle cx="39.5" cy="24" r="4" /><circle cx="21" cy="24" r="1.3" /><circle cx="27" cy="24" r="1.3" /></>
    )}
    {kind === 'ceremonial' && (
      <>
        {CEREMONY_SEATS.map(([cx, cy]) => <circle key={`${cx.toFixed(2)}-${cy.toFixed(2)}`} cx={cx} cy={cy} r="1.9" />)}
        <circle cx="24" cy="24" r="4.5" /><circle cx="24" cy="24" r="1.2" />
      </>
    )}
    {kind === 'shop' && <ShelfShape />}
  </Svg>
);
