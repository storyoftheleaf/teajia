import React from 'react';
import { Link } from 'react-router-dom';
import { homeDoorsLaunchFour } from '../pages/home/homeDoors';
import { OFFERINGS_PATH } from '../lib/routes';
import { ease, useScrollStage } from './useScrollStage';
import './looks.css';

const HOURS = [
  { han: '曉', photo: '/photos/wisdom/wuyi-mountains.webp', at: '36% 50%' },
  { han: '朝', photo: '/read/porcelain-and-tea/pouring.jpg', at: '50% 60%' },
  { han: '午', photo: '/read/porcelain-and-tea/gold-seam-bowl.jpg', at: '50% 50%' },
  { han: '暮', photo: '/read/porcelain-and-tea/stapled-bowl-grasses.jpg', at: '50% 62%' },
  { han: '夜', photo: '/photos/tea-spaces/tatami-circle-cover.webp', at: '78% 80%' },
];

/** The home page as one quiet day of tea: a still picture for each hour, dissolving into the next in the same round opening. */
export const HomeDay: React.FC<{ view: 1 | 2 | 3 }> = ({ view }) => {
  const doors = homeDoorsLaunchFour();
  const section = useScrollStage<HTMLElement>((progress, root) => {
    const at = progress * (HOURS.length - 1);
    root.querySelectorAll<HTMLElement>('.day-round img').forEach((el, index) => {
      // Each picture rests, then the next comes up over it.
      const shown = index === 0 ? 1 : ease((at - index + 0.72) / 0.44);
      el.style.opacity = String(shown);
      el.style.visibility = shown <= 0 || at - index >= 1 ? 'hidden' : 'visible';
    });
    root.querySelectorAll<HTMLElement>('.day-words').forEach((el, index) => {
      const shown = 1 - ease((Math.abs(at - index) - 0.26) / 0.2);
      el.style.opacity = String(shown);
      el.style.visibility = shown <= 0 ? 'hidden' : 'visible';
      el.inert = shown < 0.5;
    });
    root.style.setProperty('--day', String(progress));
  });
  return (
    <section ref={section} aria-label="Teajia" className="day" data-view={view}>
      <div className="day-stage">
        <div className="day-round" aria-hidden="true">
          {HOURS.map((hour, index) => <img key={hour.han} src={hour.photo} alt="" style={{ objectPosition: hour.at }} fetchPriority={index === 0 ? 'high' : 'low'} />)}
          {/* 2: a hairline drawn round the opening as the day goes by, closed at night. */}
          {view === 2 && <svg className="day-ring" viewBox="0 0 100 100" fill="none">
            <circle cx="50" cy="50" r="49.5" pathLength="1" stroke="currentColor" strokeWidth=".22"
              style={{ strokeDasharray: 'calc(var(--day, 0) * .96 + .04) 2' }} />
          </svg>}
        </div>
        {HOURS.map((hour, index) => {
          const door = doors[index - 1];
          return (
            <div key={hour.han} className="day-words">
              <span className="day-han" lang="zh-Hant" aria-hidden="true">{hour.han}</span>
              {door ? (
                <Link to={door.to} className="day-door">
                  <h2 className="day-title">{door.accent}</h2>
                  <p className="day-line">{door.words}</p>
                </Link>
              ) : (<>
                <h1 className="day-say">Tea deepens with what you bring to the table and what you leave behind.</h1>
                <p className="day-line"><Link to={OFFERINGS_PATH}>New to Teajia? <span className="day-go">Get Started</span></Link></p>
              </>)}
            </div>
          );
        })}
      </div>
    </section>
  );
};
