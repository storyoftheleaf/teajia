import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { homeDoorsLaunchFour } from '../pages/home/homeDoors';
import { OFFERINGS_PATH } from '../lib/routes';
import { useScrollStage } from './useScrollStage';
import './looks.css';

/** The home page as one day of tea: sunrise over Wuyi to a candle at night, each door at its own hour. */
const HOURS = [
  { han: '曉', name: 'Dawn', photo: '/photos/wisdom/wuyi-mountains.webp', at: '50% 60%', phoneAt: '50% 60%' },
  { han: '朝', name: 'Morning', photo: '/home/pour-hands.webp', at: '50% 42%', phoneAt: '58% 40%' },
  { han: '午', name: 'Noon', photo: '/photos/tea-spaces/bonsai-heart-cover.webp', at: '50% 62%', phoneAt: '62% 50%' },
  { han: '暮', name: 'Dusk', photo: '/photos/tea-spaces/hall-dusk.webp', at: '50% 58%', phoneAt: '50% 58%' },
  { han: '夜', name: 'Night', photo: '/photos/tea-spaces/tatami-circle-cover.webp', at: '50% 55%', phoneAt: '30% 50%' },
];
const LAST = HOURS.length - 1;
const ease = (value: number) => { const x = Math.max(0, Math.min(1, value)); return x * x * (3 - 2 * x); };

export const HomeDay: React.FC = () => {
  const doors = homeDoorsLaunchFour();
  const arc = useRef<SVGPathElement>(null);
  const sun = useRef<SVGCircleElement>(null);
  const section = useScrollStage<HTMLElement>((progress, root) => {
    const hour = progress * LAST;
    root.querySelectorAll<HTMLElement>('.day-hour').forEach((el, index) => {
      const away = hour - index;
      // The next hour comes up over this one; its words arrive once it has.
      const shown = index === 0 ? 1 : ease((away + 0.72) / 0.6);
      const words = away < 0 ? ease((away + 0.34) / 0.3) : index === LAST ? 1 : 1 - ease((away - 0.12) / 0.26);
      el.style.opacity = String(shown);
      el.style.visibility = shown <= 0 || away > 1.05 ? 'hidden' : 'visible';
      el.style.setProperty('--day-zoom', String(1.08 - 0.04 * Math.max(0, Math.min(2, away + 1))));
      el.style.setProperty('--day-words', String(words));
      el.style.setProperty('--day-lift', `${-away * 60}px`);
      el.inert = words < 0.5;
    });
    if (arc.current && sun.current) {
      const point = arc.current.getPointAtLength(arc.current.getTotalLength() * progress);
      sun.current.setAttribute('cx', String(point.x));
      sun.current.setAttribute('cy', String(point.y));
    }
  });
  return (
    <section ref={section} aria-label="Teajia" className="day" style={{ '--day-hours': HOURS.length } as React.CSSProperties}>
      <div className="day-stage">
        {HOURS.map((hour, index) => {
          const door = doors[index - 1];
          return (
            <div key={hour.name} className="day-hour" style={{ '--day-at': hour.at, '--day-phone-at': hour.phoneAt } as React.CSSProperties}>
              <img className="day-photo" src={hour.photo} alt="" fetchPriority={index === 0 ? 'high' : 'low'} decoding="async" />
              <div className="day-shade" aria-hidden="true" />
              <div className="day-words">
                <span className="day-han" lang="zh-Hant" aria-hidden="true">{hour.han}</span>
                {door ? (
                  <Link to={door.to} className="day-door">
                    <h2 className="day-title">{door.accent}</h2>
                    <p className="day-line">{door.words}</p>
                  </Link>
                ) : (<>
                  <h1 className="day-say">Tea deepens with what you bring to the table and what you leave behind.</h1>
                  <p className="day-line"><Link to={OFFERINGS_PATH}><i>New to Teajia?</i> <span className="day-go">Get Started</span></Link></p>
                </>)}
              </div>
            </div>
          );
        })}
        <svg className="day-sun" viewBox="0 0 150 560" fill="none" aria-hidden="true">
          <path ref={arc} d="M20 20C150 160 150 400 20 540" stroke="currentColor" strokeOpacity=".4" />
          <circle ref={sun} cx="20" cy="20" r="10" className="day-sun__now" />
        </svg>
      </div>
    </section>
  );
};
