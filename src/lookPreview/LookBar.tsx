import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { setLook, useLook, type Look } from './look';
import './looks.css';

const PAGES = [
  { word: 'Day', to: '/', at: (path: string) => path === '/' },
  { word: 'Cup', to: '/shop/product/chen-nian-mu-shu-dancong', at: (path: string) => path.startsWith('/shop/product/') },
  { word: 'Leaf', to: '/shop', at: (path: string) => path === '/shop' },
  { word: 'Story', to: '/read/porcelain-and-tea', at: (path: string) => path === '/read/porcelain-and-tea' },
];

/** The preview's own strip: the four pages, and today's page or the new one (three new ones at home). */
export const LookBar: React.FC = () => {
  const { pathname } = useLocation();
  const look = useLook();
  const flip = (next: Look) => { setLook(next); window.scrollTo({ top: 0 }); };
  return (
    <div className="look-bar dark" role="group" aria-label="Preview">
      {PAGES.map(page => <Link key={page.word} to={page.to} aria-current={page.at(pathname) ? 'page' : undefined}>{page.word}</Link>)}
      <span aria-hidden="true" className="look-bar__rule" />
      <button type="button" aria-pressed={look === 0} onClick={() => flip(0)}>Today</button>
      {pathname === '/'
        ? ([1, 2, 3] as const).map(n => <button key={n} type="button" aria-label={`New version ${n}`} aria-pressed={look === n} onClick={() => flip(n)}>{n}</button>)
        : <button type="button" aria-pressed={look > 0} onClick={() => flip(1)}>New</button>}
    </div>
  );
};
