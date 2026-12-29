/**
 * Three ways into the Yixing clays, on /wisdom/yixing-clay before a clay is
 * chosen (Adrian, 2026-12-29): "What could my pot be?" from its color and
 * touch, the five to learn first, and two that people mix up side by side. The
 * words and the pictures they point to are in src/wisdom/yixingClayGuide.ts.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { useStepParam } from '../../hooks/useStepParam';
import {
  CLAY_PAIRS, FIRST_FIVE, POT_COLORS, POT_FEELS, claySurface, couldBe, museumClays, museumCard, museumRock, pairKey,
} from '../../wisdom/yixingClayGuide';
import { YIXING_CLAYS, yixingClayById, yixingClayHref } from '../../wisdom/yixingClays';
import { FACT, MEASURE, SPACE } from './wisdomShared';
import './yixing-clay-guide.css';

const ClayName: React.FC<{ id: string }> = ({ id }) => {
  const clay = yixingClayById(id);
  return clay ? <>{clay.name} <span lang="zh">{clay.chinese}</span></> : null;
};

const Choices: React.FC<{
  label: string; chosen: string; choose: (id: string) => void; options: readonly { id: string; name: string; picture?: string }[];
}> = ({ label, chosen, choose, options }) => (
  <div role="group" aria-label={label}>
    <h3 className="clay-guide__ask">{label}</h3>
    <div className="clay-guide__choices" data-count={options.length}>
      {options.map(option => (
        <button key={option.id} type="button" aria-pressed={option.id === chosen} onClick={() => choose(option.id === chosen ? '' : option.id)}>
          <img src={option.picture} alt="" loading="lazy" />
          <span>{option.name}</span>
        </button>
      ))}
    </div>
  </div>
);

export const ClayFinder: React.FC = () => {
  const [color, setColor] = useStepParam('color');
  const [feel, setFeel] = useStepParam('feel');
  const found = couldBe(color, feel);
  return (
    <section aria-labelledby="clay-finder" className={SPACE.section}>
      <h2 id="clay-finder" className="clay-guide__title">What could my pot be?</h2>
      <p className={`${FACT} ${MEASURE} m-0`}>Hold your pot in daylight, and choose what you see and what you feel. The colors to choose from are drawn from pots sold under these names.</p>
      <Choices label="Its color" options={POT_COLORS} chosen={color} choose={id => setColor(id, { refine: true })} /* history: refine */ />
      <Choices label="How it feels" options={POT_FEELS} chosen={feel} choose={id => setFeel(id, { refine: true })} /* history: refine */ />
      <div aria-live="polite">
        {found.length > 0 && (
          <>
            <h3 className="clay-guide__ask">It could be one of these</h3>
            <ul className="clay-guide__cards" data-count="3">
              {found.map(({ clay, nearness, looks, check, picture }) => (
                <li key={clay}>
                  <Link to={yixingClayHref(clay)} className="clay-guide__card">
                    {picture ? <img src={picture} alt="" /> : <span className="clay-guide__none" lang="zh">{yixingClayById(clay)?.chinese}</span>}
                    <span className="clay-guide__words">
                      {nearness && <span className="clay-guide__kicker">{nearness}</span>}
                      <span className="clay-guide__name"><ClayName id={clay} /></span>
                      <span className="clay-guide__line">{looks}</span>
                      <span className="clay-guide__check"><b>Check</b> {check}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className={`${FACT} ${MEASURE} mt-4 mb-0`}>{found.some(({ picture }) => picture?.includes('/museum/')) && 'The round pieces are fired clay at the museum in Yixing. '}Color and touch narrow it down. They cannot prove a clay.</p>
          </>
        )}
        {!found.length && feel && <p className={`${FACT} mt-6 mb-0`}>Now choose its color.</p>}
      </div>
    </section>
  );
};

export const FiveClays: React.FC = () => {
  const rest = YIXING_CLAYS.filter(clay => !FIRST_FIVE.some(first => first.clay === clay.id));
  return (
    <section aria-labelledby="first-five" className={SPACE.section}>
      <h2 id="first-five" className="clay-guide__title">Start with these five</h2>
      <p className={`${FACT} ${MEASURE} m-0 mb-6`}>The other clays are easier once you know these. The first picture is the rock, and the second is the same clay after the fire.</p>
      <ul className="clay-guide__cards clay-guide__five" data-count="5">
        {FIRST_FIVE.map(({ clay, color, words }) => {
          const [piece] = museumClays(clay);
          return (
            <li key={clay}>
              <Link to={yixingClayHref(clay)} className="clay-guide__card">
                <span className="clay-guide__two">
                  <img src={museumRock(piece.id)} alt={`${yixingClayById(clay)?.name} as rock`} loading="lazy" />
                  <img src={museumCard(piece)} alt={`${yixingClayById(clay)?.name} after firing`} loading="lazy" />
                </span>
                <span className="clay-guide__words">
                  <span className="clay-guide__kicker">{color}</span>
                  <span className="clay-guide__name"><ClayName id={clay} /></span>
                  <span className="clay-guide__line">{words}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <h3 className="clay-guide__ask">Then the other {rest.length}</h3>
      <ul className="clay-guide__rest">
        {rest.map(clay => {
          const picture = claySurface(clay.id);
          return (
            <li key={clay.id}>
              <Link to={yixingClayHref(clay.id)}>
                {picture ? <img src={picture} alt="" loading="lazy" /> : <span className="clay-guide__none" lang="zh">{clay.chinese}</span>}
                <span>{clay.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export const ClayPairs: React.FC = () => {
  const [chosen, choose] = useStepParam('compare', pairKey(CLAY_PAIRS[0]));
  const pair = CLAY_PAIRS.find(entry => pairKey(entry) === chosen) ?? CLAY_PAIRS[0];
  const sides = [pair.a, pair.b];
  const pieces = sides.map(id => museumClays(id)[0]);
  // A photograph beside a drawing would compare the pictures, not the clays.
  const photographed = pieces.every(Boolean);
  return (
    <section id="compare" aria-labelledby="clay-pairs" className={`${SPACE.section} scroll-mt-20`}>
      <h2 id="clay-pairs" className="clay-guide__title">Two that people mix up, side by side</h2>
      <div role="group" aria-label="Which two" className="clay-guide__pairs">
        {CLAY_PAIRS.map(entry => (
          <button key={pairKey(entry)} type="button" aria-pressed={entry === pair} onClick={() => choose(pairKey(entry))}>
            {yixingClayById(entry.a)?.name} and {yixingClayById(entry.b)?.name}
          </button>
        ))}
      </div>
      <div className="clay-guide__sides">
        {sides.map((id, index) => (
          <div key={id}>
            {photographed ? (
              <>
                <img src={museumRock(pieces[index].id)} alt={`${yixingClayById(id)?.name} as rock`} loading="lazy" />
                <img src={museumCard(pieces[index])} alt={`${yixingClayById(id)?.name} after firing`} loading="lazy" />
              </>
            ) : <img className="clay-guide__tall" src={claySurface(id)} alt={`The color ${yixingClayById(id)?.name} fires to`} loading="lazy" />}
            <h3><Link to={yixingClayHref(id)}><ClayName id={id} /></Link></h3>
          </div>
        ))}
      </div>
      <p className="clay-guide__look"><span>The one thing to look for</span> {pair.look}</p>
      <dl className="clay-guide__rows">
        {pair.rows.map(([label, a, b]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd><span className="sr-only">{yixingClayById(pair.a)?.name}: </span>{a}</dd>
            <dd><span className="sr-only">{yixingClayById(pair.b)?.name}: </span>{b}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
