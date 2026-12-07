import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { navProto } from '../lib/navProto';
import '../styles/nav-proto.css';

/**
 * PROTOTYPE, not for merge: the second tier above the phone bar, for the
 * directions behind ?nav=1..6. A tea page draws nothing here: its own order
 * bar (.commerce-dock) is the tier, reshaped per direction in nav-proto.css.
 */
type Tier =
  | { kind: 'search'; words: string; trailing?: 'filter' | 'share' }
  | { kind: 'story' }
  | { kind: 'progress' }
  | null;

function tierFor(proto: number, pathname: string): Tier {
  if (!proto) return null;
  if (pathname.startsWith('/admin') || pathname.startsWith('/account')) return null;
  if (pathname.startsWith('/shop/product/')) return null;
  const home = pathname === '/';
  const shop = pathname === '/shop' || pathname.startsWith('/shop/');
  const story = /^\/(read|article)\/[^/]+/.test(pathname) && !pathname.startsWith('/read/lessons');
  const readShelf = pathname === '/read' || pathname === '/read/lessons' || pathname === '/wisdom';
  /* 4, 5, 6: a tier only where the page has nothing of its own for it. Home
     has none, and a story's header already holds back, title and share. */
  if (proto >= 4) return shop ? { kind: 'search', words: 'Search the shop', trailing: 'filter' } : null;
  if (proto === 1) {
    if (shop) return { kind: 'search', words: 'Search the shop', trailing: 'filter' };
    if (story) return { kind: 'story' };
    if (readShelf) return { kind: 'search', words: 'Search stories and wisdom' };
    return null;
  }
  if (proto === 2) {
    if (shop) return { kind: 'search', words: 'Search the shop', trailing: 'filter' };
    if (story) return { kind: 'search', words: 'Search stories and wisdom', trailing: 'share' };
    if (readShelf) return { kind: 'search', words: 'Search stories and wisdom' };
    return { kind: 'search', words: 'Search teas, stories, people' };
  }
  if (shop) return { kind: 'search', words: 'Search the shop', trailing: 'filter' };
  if (story) return { kind: 'progress' };
  if (readShelf) return { kind: 'search', words: 'Search stories and wisdom' };
  if (home) return { kind: 'search', words: 'Search teas, stories, people' };
  return null;
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const SearchGlyph = () => <svg viewBox="0 0 24 24" aria-hidden className="nav-tier-glyph" {...stroke}><circle cx="11" cy="11" r="6.5" /><line x1="16" y1="16" x2="20" y2="20" /></svg>;
const FilterGlyph = () => <svg viewBox="0 0 24 24" aria-hidden className="nav-tier-glyph" {...stroke}><line x1="4" y1="8" x2="20" y2="8" /><line x1="4" y1="16" x2="20" y2="16" /><circle cx="9" cy="8" r="2" fill="var(--tea-bg)" /><circle cx="15" cy="16" r="2" fill="var(--tea-bg)" /></svg>;
const ShareGlyph = () => <svg viewBox="0 0 24 24" aria-hidden className="nav-tier-glyph" {...stroke}><path d="M12 15V4" /><path d="M8 7.5 12 4l4 3.5" /><path d="M6 11v8h12v-8" /></svg>;
const BackGlyph = () => <svg viewBox="0 0 24 24" aria-hidden className="nav-tier-glyph" {...stroke}><path d="M14.5 6 8.5 12l6 6" /></svg>;

export const NavProtoTier: React.FC<{ onSearch: () => void }> = ({ onSearch }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const proto = React.useMemo(() => navProto(), [location.pathname, location.search]);
  const tier = tierFor(proto, location.pathname);
  const [title, setTitle] = React.useState('');
  const progress = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (tier?.kind !== 'story') return;
    const read = () => setTitle(document.querySelector('main h1, h1')?.textContent?.trim() ?? '');
    read();
    const timer = window.setInterval(read, 600);
    return () => window.clearInterval(timer);
  }, [tier?.kind, location.pathname]);

  React.useEffect(() => {
    if (tier?.kind !== 'progress') return;
    const onScroll = () => {
      const span = document.documentElement.scrollHeight - window.innerHeight;
      progress.current?.style.setProperty('--nav-read-progress', String(span > 0 ? Math.min(1, window.scrollY / span) : 0));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [tier?.kind, location.pathname]);

  if (!tier) return null;
  if (tier.kind === 'progress') {
    return <div ref={progress} aria-hidden className="nav-tier-progress z-nav lg:hidden"><span /></div>;
  }
  const share = () => { void navigator.share?.({ title: document.title, url: window.location.href }).catch(() => undefined); };
  const shareButton = <button type="button" className="nav-tier-icon" aria-label="Share" onClick={share}><ShareGlyph /></button>;

  return (
    <div className="nav-tier z-nav lg:hidden" data-kind={tier.kind}>
      <div className="nav-tier-frame">
        {tier.kind === 'search' ? (
          <>
            <button type="button" className="nav-tier-search" onClick={onSearch} aria-label={tier.words}>
              <SearchGlyph />
              <span className="nav-tier-words">{tier.words}</span>
            </button>
            {tier.trailing === 'filter' && (
              <button type="button" className="nav-tier-icon" aria-label="Filters" onClick={() => document.querySelector<HTMLElement>('main [aria-label="Filters"]')?.click()}><FilterGlyph /></button>
            )}
            {tier.trailing === 'share' && shareButton}
          </>
        ) : (
          <>
            <button type="button" className="nav-tier-back" onClick={() => navigate('/read')}><BackGlyph /><span>Stories</span></button>
            <span className="nav-tier-title">{title}</span>
            {shareButton}
          </>
        )}
      </div>
    </div>
  );
};
