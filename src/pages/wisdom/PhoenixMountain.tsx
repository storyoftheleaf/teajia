/**
 * `MountainLand` is the mountain alone, for a drawing that adds its own trees (`PhoenixThreads`).
 * `PhoenixMountain` is Phoenix Mountain with one old tree standing at its height. The outline is the real one: eleven ridges
 * cut from public height measurements, seen from the south east. Trees known to be on Wudong stand on
 * Wudong; sideways the rest stand where the slope has room, since only their heights are recorded.
 */
import React, { useId } from 'react';
import mountain from '../../../data/tea-wisdom-source/phoenix-mountain.json';

export const WIDTH = 580, HEIGHT = 236;
const LOW = 600, HIGH = 1660;
export const yOf = (metres: number) => HEIGHT - ((metres - LOW) / (HIGH - LOW)) * HEIGHT;
const outlines = mountain.ridges.map(ridge => ridge.map((metres, i) => `${i ? 'L' : 'M'}${(i * WIDTH / (ridge.length - 1)).toFixed(1)} ${yOf(metres).toFixed(1)}`).join(''));
export const peaks = mountain.peaks;
export const places: Record<string, number> = mountain.trees;
export const CROWN = 'M3 10.5C.8 10.3.5 7.600 2.300 7 1.900 4.700 4.300 3.500 5.600 4.500 6.300 2 10 2 10.500 4.300 12.800 3.600 14.600 5.800 13.500 7.500 15.500 8.300 14.600 10.800 12.600 10.400 11 11.500 9.500 10.200 8 10.600 6.300 11.500 4.300 11.600 3 10.500Z';

/** The ridges, far to near, inside an svg drawn on `WIDTH` by `HEIGHT`. */
export const MountainLand: React.FC<{ id: string }> = ({ id }) => (
    <>
      <defs>
        {['far', 'near'].map(depth => (
          <linearGradient key={depth} id={`${id}${depth}`} gradientUnits="userSpaceOnUse" x1="0" y1={yOf(1500)} x2="0" y2={yOf(820)}>
            <stop className={depth} /><stop className="foot" offset="1" />
          </linearGradient>
        ))}
      </defs>
      {outlines.map((line, i) => (
        <g key={line.slice(0, 24) + i}>
          <path d={`${line}V${HEIGHT + 40}H0Z`} fill={`url(#${id}far)`} />
          <path d={`${line}V${HEIGHT + 40}H0Z`} fill={`url(#${id}near)`} opacity={i / outlines.length} />
          <path d={line} fill="none" stroke="var(--tea-gold-lt)" strokeOpacity={0.42 - 0.034 * i} strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </>
);

const PhoenixMountain: React.FC<{ name: string; metres: number }> = ({ name, metres }) => {
  const id = useId().replace(/:/g, '');
  // Ling Tou's old tree stands on another mountain.
  if (!(name in places)) return null;
  const x = places[name] * WIDTH, y = yOf(metres), end = x > WIDTH * 0.72;
  return (
    <div className="phoenix-mountain">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${name} stands ${metres} metres up on Phoenix Mountain`}>
        <MountainLand id={id} />
        {peaks.map(peak => (
          <text key={peak.name} x={Math.max(78, Math.min(WIDTH - 60, peak.x * WIDTH))} y={yOf(peak.metres) - 10} textAnchor="middle">{peak.name}, {peak.metres.toLocaleString('en')} m</text>
        ))}
        <path d={`M0 ${y}H${x - 12}`} stroke="var(--tea-gold-lt)" strokeOpacity="0.5" strokeDasharray="1 5" />
        <g transform={`translate(${x - 14} ${y - 32}) scale(1.75)`} color="var(--tea-text)">
          <path d="M8 18C8.3 15 7.6 13 8 10" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <path d={CROWN} fill="currentColor" />
        </g>
        <text className="here" x={x + (end ? -20 : 20)} y={y - 7} textAnchor={end ? 'end' : 'start'}>{metres.toLocaleString('en')} metres</text>
      </svg>
    </div>
  );
};

export default PhoenixMountain;
