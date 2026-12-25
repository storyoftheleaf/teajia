import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { softStep, usePinnedProgress } from '../../hooks/usePinnedProgress';
import { OFFERINGS_PATH } from '../../lib/routes';
import EditablePhoto from '../read/EditablePhoto';
import { useLiveStoryEdit } from '../read/storyEdit';
import { homeDoorsLaunchFour } from './homeDoors';
import './homeDay.css';

/** Dawn to night: the statement, then a door for each hour, in the doors' own order (homeDoors.ts). */
const HOURS = [
  { hour: 'dawn', han: '曉', picture: { url: '/photos/wisdom/wuyi-mountains.webp', x: 0.36, y: 0.5 } },
  { hour: 'morning', han: '朝', picture: { url: '/read/porcelain-and-tea/pouring.jpg', x: 0.5, y: 0.6 } },
  { hour: 'noon', han: '午', picture: { url: '/read/porcelain-and-tea/gold-seam-bowl.jpg', x: 0.5, y: 0.5 } },
  { hour: 'dusk', han: '暮', picture: { url: '/read/porcelain-and-tea/stapled-bowl-grasses.jpg', x: 0.5, y: 0.62 } },
  { hour: 'night', han: '夜', picture: { url: '/photos/tea-spaces/tatami-circle-cover.webp', x: 0.78, y: 0.8 } },
];
/** Screens of scrolling from one hour to the next. The night then holds for as long as homeDay.css leaves after it. */
const STEP = 0.85;

/**
 * Home's opening (Adrian chose it, 2026-12-23: "subtle, minimal, elegant"): one
 * still picture at a time coming up out of the dark, a few words and the links
 * under it, dissolving from dawn to night as the page scrolls. The night pauses
 * before the page goes on.
 */
export const HomeDay: React.FC = () => {
  const doors = homeDoorsLaunchFour();
  const editing = useLiveStoryEdit();
  // The first picture is the first visit's; the rest wait until the page has loaded.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (document.readyState === 'complete') { setLoaded(true); return undefined; }
    const done = () => setLoaded(true);
    window.addEventListener('load', done, { once: true });
    return () => window.removeEventListener('load', done);
  }, []);

  const section = usePinnedProgress<HTMLElement>((screens, root) => {
    const hour = Math.min(HOURS.length - 1, screens / STEP);
    root.querySelectorAll<HTMLElement>('.home-day__frame').forEach((el, index) => {
      // Each picture rests, then the next comes up over it.
      const shown = index === 0 ? 1 : softStep((hour - index + 0.72) / 0.44);
      el.style.opacity = String(shown);
      el.style.visibility = shown === 0 ? 'hidden' : '';
      el.style.pointerEvents = Math.round(hour) === index ? '' : 'none';
    });
    root.querySelectorAll<HTMLElement>('.home-day__words').forEach((el, index) => {
      const shown = 1 - softStep((Math.abs(hour - index) - 0.26) / 0.2);
      el.style.opacity = String(shown);
      el.style.pointerEvents = shown < 0.5 ? 'none' : '';
    });
  });

  /** Every link is there for the keyboard: reaching one brings its hour onto the screen. */
  const bringHour = (index: number) => (event: React.FocusEvent<HTMLElement>) => {
    const root = section.current;
    if (!root || Number(event.currentTarget.style.opacity) > 0.9) return;
    // Reveal the focused link before the browser tries to centre it on the previous screen.
    window.scrollTo({ top: root.getBoundingClientRect().top + window.scrollY + index * STEP * window.innerHeight, behavior: 'instant' });
  };

  return (
    <section ref={section} aria-label="Teajia" className="home-day dark" data-testid="home-day">
      <div className="home-day__stage">
        {/* The Read pages' own frame, so the owner can change any hour's picture in place. */}
        <div className="home-day__picture" data-editing={editing ? '' : undefined}>
          {HOURS.map(({ hour, picture }, index) => (index === 0 || loaded) && (
            <div key={hour} className="home-day__frame">
              <EditablePhoto slot={`day-${hour}`} alt="" fill eager={index === 0} placeholderBg="var(--tea-bg)" defaultPhoto={picture} />
            </div>
          ))}
        </div>
        <div className="home-day__words" onFocus={bringHour(0)}>
          <span className="home-day__han" lang="zh-Hant" aria-hidden="true">{HOURS[0].han}</span>
          <h1 className="home-day__say">Tea deepens with what you bring to the table and what you leave behind.</h1>
          <p className="home-day__line">New to Teajia?</p>
          <div className="home-day__links"><Link to={OFFERINGS_PATH} className="btn-primary">Get Started</Link></div>
        </div>
        <nav aria-label="Homepage destinations" data-testid="home-four-doors">
          {doors.map((door, index) => (
            <div key={door.accent} className="home-day__words" onFocus={bringHour(index + 1)}>
              <span className="home-day__han" lang="zh-Hant" aria-hidden="true">{HOURS[index + 1].han}</span>
              <h2 className="home-day__title"><Link to={door.to} data-glide><span data-glide="title">{door.accent}</span></Link></h2>
              <p className="home-day__line">{door.words}</p>
              <div className="home-day__links">
                {door.links.map(link => <Link key={link.to} to={link.to} className="btn-primary">{link.label}</Link>)}
              </div>
            </div>
          ))}
        </nav>
      </div>
    </section>
  );
};
