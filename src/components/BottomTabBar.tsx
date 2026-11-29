import React from 'react';
import { motion } from 'framer-motion';
import { LogoText, LogoEmblem } from './Logos';
import { Section } from '../types';

import { useLongPress } from '../hooks/useLongPress';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAppStore, selectHasBundle, selectIsOwnerTier } from '../lib/store';
import { useAuth } from '../hooks/useAuth';
import { useSiteProblemCount } from '../lib/useSiteIncidents';
import { ADMIN_BAR_TABS, type AdminTab } from './adminBarTabs';
import { barSections, barSectionActive, type BarSection } from './navSections';
import { homeBarOpen } from '../lib/homeBar';



interface BottomTabBarProps {
  activeSection: Section;
  onNavigate: (section: Section) => void;
  hidden?: boolean;
  onAccountClick?: () => void;
  onAccountClose?: () => void;
  isAccountOpen?: boolean;
  onMenuClick?: () => void;
  onMenuClose?: () => void;
  isMenuOpen?: boolean;
  isAdminRoute?: boolean;
}

/** Words with an equal spacer before, between and after them. */
function spaced(words: React.ReactNode[], side: string): React.ReactNode[] {
  const out: React.ReactNode[] = [<div key={`${side}-s0`} aria-hidden className="bottom-nav-spacer" />];
  words.forEach((word, index) => { out.push(word, <div key={`${side}-s${index + 1}`} aria-hidden className="bottom-nav-spacer" />); });
  return out;
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({
  activeSection,
  onNavigate,
  hidden = false,
  onAccountClick,
  onAccountClose,
  isAccountOpen = false,
  onMenuClick,
  onMenuClose,
  isMenuOpen = false,
  isAdminRoute = false,
}) => {
  const [returningFromTasting, setReturningFromTasting] = React.useState(false);
  React.useEffect(() => {
    let wasTasting = !!document.querySelector('[data-tasting-session-overlay]');
    const observer = new MutationObserver(() => {
      const isTasting = !!document.querySelector('[data-tasting-session-overlay]');
      if (isTasting === wasTasting) return;
      wasTasting = isTasting;
      // Keep the return class until the next opening. Removing it on a timer
      // would replay the site's original slide-up entrance underneath it.
      setReturningFromTasting(!isTasting);
    });
    observer.observe(document.body, { childList: true });
    return () => observer.disconnect();
  }, []);
  const navigate = useNavigate();
  const location = useLocation();
  // Derive admin route state from location, same value as the `isAdminRoute` prop,
  // using one authoritative source to avoid split-brain if prop is ever stale.
  const isOnAdmin = location.pathname.startsWith('/admin');

  // The global nav stays visible even when a product alcove is open, the
  // alcove commerce footer (Add to Cart, etc.) is sized to clear the bar,
  // and Adrian wants the bar reachable at all times. Only the explicit
  // `hidden` prop (e.g. cart drawer) can hide the bar. The one exception, his
  // call on 2026-09-29: inside a conversation piece on /read the bar slides
  // away while the reader moves down and returns on any scroll up or at the
  // end (useQuietChrome in read/conversation, styled by conversation.css).
  const shouldHide = hidden;

  const { activeAccount, upcomingEventsCount } = useAppStore();
  const auth = useAuth();
  // Owner only: the person glyph turns terracotta while something needs fixing.
  const siteProblems = useSiteProblemCount(auth.isAdmin);
  const isAdmin = auth.isAdmin;
  // Which set of tabs someone gets is a question about what they may do here,
  // not about the global account type. Every invited shop owner carries the
  // ordinary type, so asking the type handed them the visitor's tabs and took
  // away stock, sales and people on the one device they run the shop from.
  const hasStockBundle = useAppStore(s => selectHasBundle(s, 'stock'));
  const hasSellBundle = useAppStore(s => selectHasBundle(s, 'sell'));
  const isOwnerTier = useAppStore(selectIsOwnerTier);
  const isStaff = hasSellBundle
    || auth.user?.role === 'staff' || auth.user?.role === 'admin' || auth.user?.role === 'owner';
  const runsAShop = isAdmin || (isOwnerTier && (hasStockBundle || hasSellBundle));
  const locationAbbr = activeAccount?.location_country?.slice(0, 2).toUpperCase()
    ?? activeAccount?.location_city?.slice(0, 2).toUpperCase()
    ?? null;

  // Admin tab definitions (path-based routing), one set per role.
  const [adminLeftTabs, adminRightTabs] = ADMIN_BAR_TABS[runsAShop ? 'shop' : isStaff ? 'staff' : 'member'];

  const renderAdminTabButton = (tab: AdminTab, index: number) => {
    const isActive = location.pathname === tab.path || location.pathname.startsWith(tab.path + '/');
    return (
      <motion.button
        key={tab.id}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: index * 0.05, duration: 0.25, ease: 'easeOut' }}
        onClick={() => {
          if ('vibrate' in navigator) { navigator.vibrate?.(10); }
          onMenuClose?.();
          onAccountClose?.();
          navigate(tab.path);
        }}
        className="bottom-nav-word flex-none h-full flex items-center justify-center relative z-[1] transition-all duration-200 group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tea-gold/50 focus-visible:outline-none select-none"
        style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' }}
        title={tab.label}
        aria-current={isActive ? 'page' : undefined}
        aria-label={tab.label}
      >
        <motion.span
          className="bottom-nav-label tracking-normal lowercase font-medium pointer-events-none select-none whitespace-nowrap"
          style={{ fontFamily: 'var(--font-display)', WebkitUserSelect: 'none', userSelect: 'none' }}
          animate={
            isActive
              ? { color: 'var(--tea-gold)', fontWeight: 600, filter: 'drop-shadow(0 0 8px rgb(var(--tea-gold-rgb) / 0.75)) drop-shadow(0 0 18px rgb(var(--tea-gold-rgb) / 0.32))' }
              : { color: 'var(--tea-text-sec)', fontWeight: 400, filter: 'drop-shadow(0 0 0px transparent)' }
          }
          transition={{ duration: 0.45, ease: 'easeOut' }}
        >
          {tab.label.toLowerCase()}
        </motion.span>
      </motion.button>
    );
  };

  const centerLongPress = useLongPress({
    delay: 500,
    onLongPress: () => {
      if ('vibrate' in navigator) { navigator.vibrate?.(20); }
      if (isOnAdmin) {
        navigate('/');
      } else {
        navigate('/admin');
      }
    },
    onClick: () => {
      if (isOnAdmin) {
        onMenuClose?.();
        onAccountClose?.();
        navigate('/admin/dashboard');
        return;
      }
      onMenuClose?.();
      onAccountClose?.();
      // Always return to the home screen. We route on the actual pathname,
      // not the derived section: pages like /discover or /start fall back to
      // the HOME section, which would make onNavigate('HOME') a no-op and
      // strand the user. Navigating to '/' directly always lands home.
      if (location.pathname === '/') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        navigate('/');
        setTimeout(() => window.scrollTo({ top: 0 }), 150);
      }
    },
  });

  // The four words come from one list (navSections.ts), which the desktop
  // rail reads too. The "Read" tab lands on /read (the unified Read section),
  // NOT the legacy /magazine listing: a word's optional `path` overrides the
  // section→path routing, and the word still highlights by its section unless
  // the list names the addresses that light it.
  const barOpen = homeBarOpen();
  const sections = barSections(barOpen);
  const leftSections = sections.slice(0, 2);
  const rightSections = sections.slice(2);

  const renderTabButton = (section: BarSection, index: number) => {
    // A path-override tab (Read → /read) is active when on that path; otherwise
    // fall back to the section match.
    const isActive = !isOnAdmin && barSectionActive(section, location.pathname, activeSection, location.search);

    return (
      <motion.button
        key={section.id}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: index * 0.05, duration: 0.25, ease: 'easeOut' }}
        onClick={() => {
          if ('vibrate' in navigator) { navigator.vibrate?.(10); }
          onMenuClose?.();
          if (section.path) {
            if (location.pathname.startsWith(section.path)) {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
              onAccountClose?.();
              navigate(section.path);
            }
            return;
          }
          if (section.section === activeSection) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          onNavigate(section.section);
        }}
        className="bottom-nav-word flex-none h-full flex items-center justify-center relative z-[1] transition-all duration-200 group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tea-gold/50 focus-visible:outline-none select-none"
        style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' }}
        title={section.label}
        aria-current={isActive ? 'page' : undefined}
        aria-label={section.label}
      >
        <motion.span
          className="bottom-nav-label tracking-normal lowercase font-medium pointer-events-none select-none whitespace-nowrap"
          style={{ fontFamily: 'var(--font-display)', WebkitUserSelect: 'none', userSelect: 'none' }}
          animate={
            isActive
              ? { color: 'var(--tea-gold)', fontWeight: 600, filter: 'drop-shadow(0 0 8px rgb(var(--tea-gold-rgb) / 0.75)) drop-shadow(0 0 18px rgb(var(--tea-gold-rgb) / 0.32))' }
              : { color: 'var(--tea-text-sec)', fontWeight: 400, filter: 'drop-shadow(0 0 0px transparent)' }
          }
          transition={{ duration: 0.45, ease: 'easeOut' }}
        >
          {section.label.toLowerCase()}
        </motion.span>
      </motion.button>
    );
  };

  return (
      <nav
        aria-label="Main navigation"
        data-testid="bottom-tab-bar"
        data-bar-words={barOpen ? 'launch-4' : undefined}
        onContextMenu={(e) => e.preventDefault()}
        className={`bottom-nav-bar ${returningFromTasting ? 'tasting-site-reopen' : ''} fixed z-nav flex rounded-full transition-transform duration-200 select-none overflow-hidden left-1.5 right-1.5 min-[375px]:left-2.5 min-[375px]:right-2.5 animate-[slideUp_0.4s_ease-out] lg:hidden ${
          isOnAdmin ? 'lg:hidden' : ''
        } ${shouldHide ? 'translate-y-[calc(100%+24px)]' : 'translate-y-0'}`}
        style={{
          bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
          height: '52px',
          background: 'rgb(var(--tea-bg-rgb) / 0.92)',
          backdropFilter: 'blur(20px) saturate(180%)',
          WebkitBackdropFilter: 'blur(20px) saturate(180%)',
          /* The assembly's keyline, the same one the order bar that docks on
             top of this draws, defined per theme in tailwind.css. It used to
             read `rgb(var(--tea-border-rgb) / 0.6)`, and `--tea-border-rgb`
             is defined nowhere in the app, so the whole declaration was
             invalid: `border-style` stayed `none` and the capsule never
             actually drew the edge described here. */
          border: '1px solid var(--tea-keyline)',
          WebkitTapHighlightColor: 'transparent',
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none',
          userSelect: 'none',
        }}
      >
        <div className="flex w-full px-0 h-full">

          {/* Far left: the site's door. The bar has seven slots and the site
              has more than seven places, so this end opens the site panel
              (search, sessions, people, places, tea wisdom, cart, and the
              Manage rooms for anyone who has them) the way the right end
              opens Your Table. Three lines, in the stroke of the person
              glyph opposite, so the two ends of the bar mirror. */}
          <button
            onClick={() => {
              if ('vibrate' in navigator) { navigator.vibrate?.(10); }
              onMenuClick?.();
            }}
            className="relative flex-none h-full flex items-center justify-start bottom-nav-menu after:content-[''] after:absolute after:inset-y-0 after:left-0 after:-right-4 group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tea-gold/50 focus-visible:outline-none select-none transition-colors duration-300"
            style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' }}
            title="Menu"
            aria-label="Menu"
            aria-pressed={isMenuOpen}
          >
            <svg
              viewBox="0 0 24 24"
              className={`w-5 h-5 transition-colors duration-300 pointer-events-none ${isMenuOpen ? 'text-tea-gold' : 'text-tea-text-sec group-hover:text-tea-text'}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="4" y1="7" x2="20" y2="7" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="17" x2="20" y2="17" />
            </svg>
          </button>

          {/* The two icons hug the rounded ends: each box stops at its icon,
              so the air that used to sit inside it on the word side goes to
              the words instead. An invisible extension reaches a little
              further toward the words, but sits beneath them: on a crowded
              bar a tap on a word must never open the menu. */}
          {/* Narrow phones give every spare pixel to the words. At wider
              widths, half-share end spacers restore the even rhythm used
              by this bar before its compact-phone adjustment.
              Now (Adrian, 2026-11-27, "it should be equidistant"): an equal
              spacer before, between and after the words of each half, and
              no button box wider than what it draws, so the gaps you see
              between the menu, the words and the logo are the same. */}
          <div className="flex flex-1 basis-0 min-w-0 h-full">
          {spaced(isAdminRoute
            ? adminLeftTabs.map((tab, index) => renderAdminTabButton(tab, index))
            : leftSections.map((section, index) => renderTabButton(section, index)), 'left')}
          </div>

          {/* Center: HOME / ADMIN HOME. The logo is always the center
              affordance; contextual actions (e.g. voice capture on the
              Compass) live in-panel, not in the global nav. */}
          <motion.button
            {...centerLongPress}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: leftSections.length * 0.05, duration: 0.25, ease: 'easeOut' }}
            className="bottom-nav-center flex-none h-full flex items-center justify-center relative transition-all duration-300 select-none"
            style={{
              WebkitTouchCallout: 'none',
              WebkitUserSelect: 'none',
              touchAction: 'manipulation',
            }}
            title={isAdminRoute ? 'Admin Home · Long press to go to storefront' : 'Home · Long press for admin'}
            aria-label={isAdminRoute ? 'Admin home, long press to go to storefront' : 'Return to home, long press to open launchpad'}
          >
            {/* Sized, not scaled: a transform shrinks what you see but not
                the box, which left the logo's layout 6px wider than its ink. */}
            <LogoText
              size="sm"
              color={isAdminRoute
                ? 'var(--tea-text-sec)'
                : (activeSection === 'HOME' ? 'var(--tea-gold)' : 'var(--tea-text-sec)')}
              className="h-[clamp(16px,5.1vw,19px)] w-auto transition-all duration-300 pointer-events-none"
            />
          </motion.button>

          <div className="flex flex-1 basis-0 min-w-0 h-full">
          {spaced(isAdminRoute
            ? adminRightTabs.map((tab, index) => renderAdminTabButton(tab, index + adminLeftTabs.length + 1))
            : rightSections.map((section, index) => renderTabButton(section, index + leftSections.length + 1)), 'right')}
          </div>

          {/* Far right: Your Table (clean icon, sits inside the floating capsule) */}
          <button
            onClick={() => {
              if ('vibrate' in navigator) { navigator.vibrate?.(10); }
              onAccountClick?.();
            }}
            className="relative flex-none h-full flex items-center justify-end bottom-nav-account before:content-[''] before:absolute before:inset-y-0 before:right-0 before:-left-4 group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tea-gold/50 focus-visible:outline-none select-none transition-colors duration-300"
            style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' }}
            title={siteProblems > 0 ? `Your Table, ${siteProblems} to fix` : 'Your Table'}
            aria-label={siteProblems > 0 ? `Your Table, ${siteProblems} site problem${siteProblems === 1 ? '' : 's'} to fix` : 'Your Table'}
            aria-pressed={isAccountOpen}
          >
            <svg
              viewBox="0 0 24 24"
              className={`w-5 h-5 transition-colors duration-300 pointer-events-none ${isAccountOpen ? 'text-tea-gold' : siteProblems > 0 ? 'text-tea-error' : 'text-tea-text-sec group-hover:text-tea-text'}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
            {upcomingEventsCount > 0 && (
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-tea-gold pointer-events-none" />
            )}
          </button>

        </div>
        {returningFromTasting && <span aria-hidden="true" className="tasting-return-emblem"><LogoEmblem size={42} color="var(--tea-text)" /></span>}
      </nav>
  );
};
