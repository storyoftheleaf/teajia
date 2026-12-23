import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { setLook, useNewLook } from './look';
import './looks.css';

const PAGES = [
  { word: 'Day', to: '/', at: (path: string) => path === '/' },
  { word: 'Cup', to: '/shop/product/chen-nian-mu-shu-dancong', at: (path: string) => path.startsWith('/shop/product/') },
  { word: 'Leaf', to: '/shop', at: (path: string) => path === '/shop' },
  { word: 'Story', to: '/read/porcelain-and-tea', at: (path: string) => path === '/read/porcelain-and-tea' },
];

/** The preview's own strip: the four pages, and Today / New on the one that is open. */
export const LookBar: React.FC = () => {
  const { pathname } = useLocation();
  const isNew = useNewLook();
  const flip = (next: 'new' | 'today') => { setLook(next); window.scrollTo({ top: 0 }); };
  return (
    <div className="look-bar dark" role="group" aria-label="Preview">
      {PAGES.map(page => <Link key={page.word} to={page.to} aria-current={page.at(pathname) ? 'page' : undefined}>{page.word}</Link>)}
      <span aria-hidden="true" className="look-bar__rule" />
      <button type="button" aria-pressed={!isNew} onClick={() => flip('today')}>Today</button>
      <button type="button" aria-pressed={isNew} onClick={() => flip('new')}>New</button>
    </div>
  );
};
