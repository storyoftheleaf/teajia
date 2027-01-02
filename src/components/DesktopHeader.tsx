import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Stack } from '@phosphor-icons/react/dist/csr/Stack';
import { AccountMark } from './AccountMark';
import { Icons, SampleIcon } from './Icons';
import { LogoText } from './Logos';
import { headerRowFor } from './headerRow';
import { useManageNav, type ManageItem } from './manageNav';
import { barSections, barSectionActive, type BarSection } from './navSections';
import { useAuth } from '../hooks/useAuth';
import { barTapScrollsOnly, reopenFront } from '../lib/barFront';
import { useHasPageBar } from '../lib/pageBar';
import { sectionToPath } from '../lib/routes';
import { useAppStore } from '../lib/store';
import { useSiteProblemCount } from '../lib/useSiteIncidents';
import { useSampleCartStore } from '../samples/sampleCartStore';
import type { Section } from '../types';

interface DesktopHeaderProps {
  activeSection: Section;
  onNavigate: (section: Section) => void;
  onAccountClick?: () => void;
  onCartClick?: () => void;
  onSearchClick?: () => void;
  cartItemCount?: number;
}

/**
 * The laptop's navigation: one line across the top, the name in the middle and
 * two words either side, with search at the left edge and the bag and the
 * person at the right (Adrian, 2027-01-02, "Let's do 4"; it took the place of
 * the left rail and its Manage drawer). Where the place you are in has pages of
 * its own they stand in a second row, one small step darker, "connected but
 * different". The phone keeps its bottom bar.
 *
 * It says how tall it is through data-site-header on <html>; tokens.css turns
 * that into --site-header-h, which every sticky bar and full-screen panel reads.
 */
export const DesktopHeader: React.FC<DesktopHeaderProps> = ({
  activeSection, onNavigate, onAccountClick, onCartClick, onSearchClick, cartItemCount = 0,
}) => {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname, search } = location;
  const isAdminRoute = pathname.startsWith('/admin');
  // Owner only: the person turns terracotta while something on the site needs fixing.
  const siteProblems = useSiteProblemCount(auth.isAdmin);
  const activeAccount = useAppStore(s => s.activeAccount);
  const sampleCount = useSampleCartStore(s => s.items.length);
  const manageNav = useManageNav();
  const pageBar = useHasPageBar();

  const [badgeAnimating, setBadgeAnimating] = useState(false);
  const prevCountRef = useRef(cartItemCount);
  useEffect(() => {
    const grew = cartItemCount > prevCountRef.current;
    prevCountRef.current = cartItemCount;
    if (!grew) return undefined;
    setBadgeAnimating(true);
    const t = setTimeout(() => setBadgeAnimating(false), 400);
    return () => clearTimeout(t);
  }, [cartItemCount]);

  // Someone who may only make collections has that one room.
  const curatorRooms: ManageItem[] = manageNav.canCreateCollections
    ? [{ id: 'collections', label: 'Collections', Icon: Stack, path: '/admin/collections' }]
    : [];
  const rooms = auth.isAuthenticated ? (manageNav.items.length > 0 ? manageNav.items : curatorRooms) : [];

  const sections = barSections();
  const lit = isAdminRoute ? undefined : sections.find(item => barSectionActive(item, pathname, activeSection, search))?.id;
  const row = headerRowFor({ lit, rooms, pathname, search });
  const litId = row?.section ?? lit;
  const mine = row ? row.section === null : isAdminRoute || activeSection === 'YOUR_TABLE';
  const showRow = row !== null && !pageBar;

  const atHome = activeSection === 'HOME' && pathname === '/';
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.siteHeader = showRow ? 'two' : 'one';
    return () => { delete root.dataset.siteHeader; };
  }, [showRow]);

  const openWord = (item: BarSection) => (event: React.MouseEvent) => {
    // A word always opens its front page, filters cleared; only on that front already does it scroll to the top (barFront.ts).
    const front = item.path ?? sectionToPath(item.section);
    const overTea = Boolean((location.state as { background?: unknown } | null)?.background);
    if (barTapScrollsOnly(front, pathname, search, overTea)) {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!item.path && (isAdminRoute || item.section !== activeSection)) { onNavigate(item.section); return; }
    reopenFront(front);
    if (!item.path) navigate(front);
    requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  };
  const word = (item: BarSection) => {
    const props = { onClick: openWord(item), className: 'site-header__word', 'aria-current': item.id === litId ? ('true' as const) : undefined };
    return item.path
      ? <Link key={item.id} to={item.path} {...props}>{item.label}</Link>
      : <button key={item.id} type="button" data-preload={sectionToPath(item.section)} {...props}>{item.label}</button>;
  };

  const who = auth.isAuthenticated
    ? [auth.user?.name || auth.user?.email?.split('@')[0] || 'Signed in', activeAccount?.location_city || activeAccount?.location_country].filter(Boolean).join(' · ')
    : 'Sign in';

  return (
    // Home is always dark, so the header over it is too.
    <header data-testid="site-header" className={`site-header ${atHome ? 'dark' : ''}`}>
      <nav aria-label="Main navigation" className="site-header__main">
        <div className="site-header__wing">
          <button type="button" onClick={onSearchClick} className="site-header__icon mr-auto" title="Search (⌘K)" aria-label="Search">
            <Icons.Search className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
          </button>
          {sections.slice(0, 2).map(word)}
        </div>
        <button
          type="button"
          onClick={() => { if (isAdminRoute) { navigate('/'); } else { onNavigate('HOME'); window.scrollTo({ top: 0, behavior: 'smooth' }); } }}
          className="site-header__name"
          title="Home"
          aria-label="Home"
        >
          <LogoText className="site-header__wordmark" ariaLabel="Teajia" />
        </button>
        <div className="site-header__wing">
          {sections.slice(2).map(word)}
          <button
            type="button"
            onClick={onCartClick}
            className="site-header__icon relative ml-auto"
            title="Cart"
            aria-label={cartItemCount > 0 ? `Cart, ${cartItemCount} item${cartItemCount !== 1 ? 's' : ''}` : 'Cart'}
          >
            <Icons.Bag className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
            {cartItemCount > 0 && (
              <span className={`absolute right-1 top-1 text-ui-10 font-semibold text-tea-gold ${badgeAnimating ? 'cart-badge-pulse' : ''}`} aria-hidden="true">
                {cartItemCount > 9 ? '9+' : cartItemCount}
              </span>
            )}
            {sampleCount > 0 && (
              <span className="absolute bottom-1 right-0 flex items-center gap-0.5 text-ui-10 text-tea-gold" aria-hidden="true">
                <SampleIcon className="h-2 w-2" />
                {sampleCount}
              </span>
            )}
          </button>
          {/* The person opens Your Table; for someone who runs a shop its second row is Manage. */}
          <button
            type="button"
            data-preload={sectionToPath('YOUR_TABLE')}
            onClick={() => onAccountClick?.()}
            aria-current={mine ? 'true' : undefined}
            className={`site-header__icon site-header__person ${siteProblems > 0 && !mine ? '!text-tea-error' : ''}`}
            title={siteProblems > 0 ? `Your Table, ${siteProblems} to fix` : 'Your Table'}
            aria-label={siteProblems > 0 ? `Your Table, ${siteProblems} site problem${siteProblems === 1 ? '' : 's'} to fix` : 'Your Table'}
          >
            <AccountMark className="h-5 w-5" />
            <span className="sr-only">{who}</span>
          </button>
        </div>
      </nav>
      {showRow && (
        <nav aria-label={row.label} data-testid="site-header-pages" className="site-header__pages">
          {row.links.map(link => (
            <Link key={link.to} to={link.to} className="header-page-word" aria-current={link.current ? 'page' : undefined}>{link.label}</Link>
          ))}
        </nav>
      )}
    </header>
  );
};
