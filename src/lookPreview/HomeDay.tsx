import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { homeDoorsLaunchFour } from '../pages/home/homeDoors';
import { OFFERINGS_PATH } from '../lib/routes';
import { ease, moonWindow, PHOTOS, valley, windowLight } from './dayScenes';
import { useScrollStage } from './useScrollStage';
import './looks.css';

const HOURS = [['曉', 'Dawn'], ['朝', 'Morning'], ['午', 'Noon'], ['暮', 'Dusk'], ['夜', 'Night']];
const CUP = '/photos/shop-teas/cups/';

/** Each hour holds still long enough to be read, then turns into the next. */
const settle = (progress: number) => {
  const x = progress * (HOURS.length - 1);
  const hour = Math.min(HOURS.length - 2, Math.floor(x));
  return hour + ease((x - hour - 0.12) / 0.76);
};

/** The home page as one day of tea, each door at its own hour, drawn one of three ways. */
export const HomeDay: React.FC<{ view: 1 | 2 | 3 }> = ({ view }) => {
  const doors = homeDoorsLaunchFour();
  const canvas = useRef<HTMLCanvasElement>(null);
  const hourNow = useRef(0);
  const drawLight = useRef<((hour: number, seconds: number) => void) | null>(null);
  const section = useScrollStage<HTMLElement>((progress, root) => {
    const hour = settle(progress);
    hourNow.current = hour;
    const stage = root.querySelector<HTMLElement>('.day-stage');
    if (stage && view === 1) moonWindow(hour, stage);
    if (stage && view === 3) valley(hour, stage);
    drawLight.current?.(hour, 0);
    root.querySelectorAll<HTMLElement>('.day-words').forEach((el, index) => {
      const away = hour - index;
      const shown = 1 - ease((Math.abs(away) - 0.1) / 0.32);
      el.style.opacity = String(shown);
      el.style.visibility = shown <= 0 ? 'hidden' : 'visible';
      el.style.setProperty('--day-lift', `${-away * 90}px`);
      el.inert = shown < 0.5;
    });
  });
  useEffect(() => {
    if (view !== 2 || !canvas.current || !section.current) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = windowLight(canvas.current, () => draw(hourNow.current, 0));
    drawLight.current = draw;
    draw(hourNow.current, 0);
    if (still) return () => { drawLight.current = null; };
    // The branch moves in the wind only while the window is on the screen.
    drawLight.current = null;
    let frame = 0;
    const tick = (time: number) => { draw(hourNow.current, time / 1000); frame = requestAnimationFrame(tick); };
    const watch = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    watch.observe(section.current);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); };
  }, [view, section]);
  return (
    <section ref={section} aria-label="Teajia" className="day" data-view={view}>
      <div className="day-stage">
        {view === 1 && <>
          {PHOTOS.map((photo, index) => (
            <div key={photo.src} className="moon-photo"><img src={photo.src} alt="" style={{ objectPosition: photo.at }} fetchPriority={index === 0 ? 'high' : 'low'} /></div>
          ))}
          <div className="moon-rim" aria-hidden="true"><i /></div>
          <div className="day-shade" aria-hidden="true" />
        </>}
        {view === 2 && <canvas ref={canvas} className="window-light" aria-hidden="true" />}
        {view === 3 && <div className="valley" aria-hidden="true">
          <div className="valley-stars" />
          <div className="valley-moon"><img src={`${CUP}gong-ting-puer-1970s.webp`} alt="" /></div>
          <div className="valley-sun"><img src={`${CUP}jilong-kan-dancong.webp`} alt="" /><img src={`${CUP}da-ye-qing-loose-1970s.webp`} alt="" /></div>
          <img className="valley-land" src="/photos/wisdom/wuyi-ridge.webp" alt="" fetchPriority="high" />
          <div className="valley-shade" />
        </div>}
        {HOURS.map(([han, name], index) => {
          const door = doors[index - 1];
          return (
            <div key={name} className="day-words">
              <p className="day-hour"><span className="day-han" lang="zh-Hant" aria-hidden="true">{han}</span><span className="day-name">{name}</span></p>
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
          );
        })}
      </div>
    </section>
  );
};
