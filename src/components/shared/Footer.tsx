import React, { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { LogoEmblem } from '../Logos';
import { PUBLIC_REFERENCE_ROUTES } from '../navigationConnections';
import { useManageNav } from '../manageNav';
import { BAR_WORDS, READ_SHELVES, tableDoor, teaSpacesDoor } from '../navSections';
import { OFFERINGS_PATH } from '../../lib/routes';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { INSTAGRAM_URL } from '../../lib/siteMeta';

/**
 * The foot of every page but Home: a photograph, Teajia's line and one way to
 * the tea table (Adrian, 2026-12-07; 2026-12-15). On a phone the bar with the four sections sits
 * right under it, so the sections are not repeated there; on the desk the
 * pages the rail does not show stand beside the photograph in four columns.
 */

type FooterLinkItem = { label: string; to?: string; href?: string };

const PHOTO = '/read/porcelain-and-tea/pouring.jpg';
const LINE = 'Every culture brings wisdom to the table.';

/** The four sections with the pages inside each, in bar order (docs/SECTIONS.md). */
function sections(): { name: string; to: string; links: FooterLinkItem[] }[] {
  return [
    { name: BAR_WORDS.read, to: '/read', links: READ_SHELVES.map(s => ({ label: s.label, to: s.path })) },
    {
      name: BAR_WORDS.table,
      to: tableDoor(),
      links: [
        { label: 'Tables', to: '/events' },
        { label: 'People', to: PUBLIC_REFERENCE_ROUTES.people },
        ...(teaSpacesDoor() ? [{ label: 'Tea spaces', to: teaSpacesDoor() as string }] : []),
        { label: 'Host a table', to: '/account/host' },
      ],
    },
    {
      name: BAR_WORDS.offerings,
      to: OFFERINGS_PATH,
      links: [
        { label: 'Open a tea space', to: '/advise' },
        { label: 'Tea for your business', to: '/for-your-space' },
        { label: 'Open a tea shop', to: '/store-launch-playbook' },
      ],
    },
    { name: BAR_WORDS.shop, to: '/shop', links: [{ label: 'Tea', to: '/shop' }, { label: 'Your Table', to: '/account' }] },
  ];
}

const HOUSE: FooterLinkItem[] = [
  { label: 'About', to: '/about' },
  { label: 'Instagram', href: INSTAGRAM_URL },
  // Every way to reach Teajia on one page (Adrian, 2026-12-15).
  { label: 'Contact', to: '/contact' },
  // Privacy stands with the house's own pages, not in the copyright line (Adrian, 2026-12-13).
  { label: 'Privacy', to: '/privacy' },
];

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--tea-footer-band)]';
const rest = 'text-[var(--tea-footer-ink-dim)] transition-colors duration-200 hover:text-[var(--tea-footer-ink)]';
const wordClass = `font-display text-ui-17 lowercase tracking-[0.03em] inline-flex min-h-tap items-center ${rest} ${focusRing}`;
const columnWordClass = `font-display text-ui-17 lowercase tracking-[0.03em] inline-flex items-center py-1 ${rest} ${focusRing}`;
const smallClass = `${TYPOGRAPHY_CLASSES.label} inline-flex min-h-tap items-center ${rest} ${focusRing}`;

function FooterLink({ label, to, href, className }: FooterLinkItem & { className: string }) {
  if (to) return <Link to={to} className={className}>{label}</Link>;
  const outside = href?.startsWith('http');
  return (
    <a href={href} target={outside ? '_blank' : undefined} rel={outside ? 'noopener noreferrer' : undefined} className={className}>
      {label}
    </a>
  );
}

/**
 * The one invitation: what people have shared at the tables, not a calendar of
 * what is coming (Adrian, 2026-12-15: "It's not really an event calendar. It's
 * more of a toolkit."). Its words are a placeholder until he names them.
 */
function Invitation() {
  return (
    <Link to={tableDoor()} className={`${TYPOGRAPHY_CLASSES.label} inline-flex min-h-tap items-center text-tea-gold ${focusRing}`}>
      <span className="underline decoration-1 underline-offset-8">Come to the tea table</span>
    </Link>
  );
}

function HouseRow({ className }: { className: string }) {
  return (
    <nav aria-label="Teajia" className={`flex flex-wrap gap-x-6 ${className}`}>
      {HOUSE.map(link => <FooterLink key={link.label} {...link} className={wordClass} />)}
    </nav>
  );
}

/**
 * The footer's opening: a page may hand its last links to the footer, which
 * sets them in its own type above the photograph, so the page's end and the
 * footer's start are one passage. The tea page's "Follow the thread" does.
 */
let openingNode: HTMLElement | null = null;
const openingListeners = new Set<() => void>();
function setOpeningNode(node: HTMLElement | null) {
  openingNode = node;
  openingListeners.forEach(listener => listener());
}
function subscribeOpening(listener: () => void) {
  openingListeners.add(listener);
  return () => { openingListeners.delete(listener); };
}

const openingWordClass = `font-display text-ui-22 inline-flex min-h-tap items-center text-[var(--tea-footer-ink)] transition-colors duration-200 hover:text-[var(--tea-footer-ink-bright)] ${focusRing}`;

export function FooterOpening({ label, links }: { label: string; links: { label: string; to: string; state?: unknown }[] }) {
  const node = useSyncExternalStore(subscribeOpening, () => openingNode, () => null);
  if (!node || links.length === 0) return null;
  return createPortal(
    <nav aria-label={label} className="flex flex-col items-center pb-9 pt-12 text-center lg:mb-14 lg:flex-row lg:flex-wrap lg:gap-x-10 lg:border-b lg:border-tea-border lg:pb-5 lg:pt-0 lg:text-left">
      <span className={`${TYPOGRAPHY_CLASSES.label} pb-3 text-tea-gold lg:pb-0`}>{label}</span>
      {links.map(link => <Link key={link.to} to={link.to} state={link.state} className={openingWordClass}>{link.label}</Link>)}
    </nav>,
    node,
  );
}

export default function Footer() {
  // Manage shows only to someone with a room to manage (Adrian, 2026-12-07).
  const { hasManageRoom } = useManageNav();
  return (
    <footer className="site-footer border-t border-tea-border bg-[var(--tea-footer-band)] px-6 pb-8 sm:px-10 lg:px-14 lg:pt-20 lg:pb-10">
      <div className="mx-auto max-w-[1160px]">
        <div ref={setOpeningNode} className="site-footer-opening" />
        <div className="lg:grid lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:items-center lg:gap-16">
          <div className="relative -mx-6 overflow-hidden sm:-mx-10 lg:mx-0">
            <img src={PHOTO} alt="" loading="lazy" className="site-footer-photo w-full object-cover" />
            <div className="site-footer-photo-fade absolute inset-0 lg:hidden" />
            <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-6 pb-2 text-center lg:hidden">
              <p className="font-display max-w-[24ch] text-ui-26 italic leading-snug text-[var(--tea-footer-ink-bright)]">{LINE}</p>
              <div className="mt-6"><Invitation /></div>
            </div>
          </div>

          <div className="hidden lg:block">
            <div className="opacity-70"><LogoEmblem size={34} color="var(--tea-footer-ink)" /></div>
            <p className="font-display-italic mt-6 max-w-[20ch] text-ui-36 italic leading-tight text-[var(--tea-footer-ink-bright)]">{LINE}</p>
            <div className="mt-5"><Invitation /></div>
            <nav aria-label="Footer" className="mt-9 grid grid-cols-4 gap-6 border-t border-tea-border pt-6">
              {sections().map(section => (
                <div key={section.name}>
                  <Link to={section.to} className={`${TYPOGRAPHY_CLASSES.label} inline-flex items-center pb-2 text-tea-gold ${focusRing}`}>{section.name}</Link>
                  <div className="flex flex-col items-start">
                    {section.links.map(link => <FooterLink key={link.label} {...link} className={columnWordClass} />)}
                  </div>
                </div>
              ))}
            </nav>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center gap-5 lg:hidden">
          <div className="opacity-70"><LogoEmblem size={30} color="var(--tea-footer-ink)" /></div>
          <HouseRow className="justify-center" />
        </div>
        <div className="mt-10 hidden border-t border-tea-border pt-3 lg:block">
          <HouseRow className="" />
        </div>

        <div className="site-footer-last pb-nav-gap mt-8 flex items-center justify-between gap-4 border-t border-tea-border pt-4 lg:mt-3">
          <span className="flex items-center gap-4">
            <span className={`${TYPOGRAPHY_CLASSES.label} text-[var(--tea-footer-ink-dim)]`}>&copy; {new Date().getFullYear()} Teajia</span>
          </span>
          {hasManageRoom && <FooterLink label="Manage" to="/admin" className={smallClass} />}
        </div>
      </div>
    </footer>
  );
}
