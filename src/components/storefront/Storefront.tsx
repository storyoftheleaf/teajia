import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { Account, InventoryItem } from '../../types';
import type { TeaEvent } from '../../types/events';
import { fetchStore, fetchStoreProducts, fetchStoreEvents } from '../../lib/storefrontApi';
import { Shop } from '../Shop';
import { TeaInventory } from '../TeaInventory';
import { TeawareCatalog } from '../TeawareCatalog';
import { ShopOutline, ShopRowsOutline } from '../shared/sectionOutlines';
import { Icons } from '../Icons';
import { CONTACT_UNAVAILABLE, resolveContactChannels } from '../../lib/contact';
import { Cover, Dek, GroupHead, IndexRow, Kicker, SplitName } from '../people/immersive';
import { ContributorIdentityMark } from '../shared/ContributorIdentityMark';
import type { PublicPerson, TeaSeller } from '../../types';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { QUIET_LINK } from '../../pages/wisdom/frame';
import { shipsToFew, ShippingWords, ShipToPicker } from '../shop/SellerPanel';

interface StorefrontProps {
  onAddToCart: (item: InventoryItem, qty: number, total: number) => void;
  onCartClick?: () => void;
  onAccountClick?: () => void;
  cartItemCount?: number;
  /** Override for tests / direct invocation */
  slug?: string;
}

type StorefrontTab = 'shop' | 'events' | 'about' | 'contact';

const TABS: { id: StorefrontTab; label: string }[] = [
  { id: 'shop', label: 'Shop' },
  { id: 'events', label: 'Events' },
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contact' },
];

export const Storefront: React.FC<StorefrontProps> = ({
  onAddToCart,
  onCartClick,
  onAccountClick,
  cartItemCount = 0,
  slug: slugProp,
}) => {
  const params = useParams<{ slug: string }>();
  const slug = slugProp ?? params.slug ?? '';
  const [activeTab, setActiveTab] = useState<StorefrontTab>('shop');

  const {
    data: store,
    isLoading: storeLoading,
    isError: storeError,
    error: storeErrorObj,
  } = useQuery<Account>({
    queryKey: ['storefront', 'store', slug],
    queryFn: () => fetchStore(slug),
    enabled: !!slug,
    staleTime: 1000 * 60 * 5,
  });

  const {
    data: products = [],
    isLoading: productsLoading,
    isError: productsError,
    error: productsErrorObj,
    refetch: refetchProducts,
  } = useQuery<InventoryItem[]>({
    queryKey: ['storefront', 'products', slug],
    queryFn: () => fetchStoreProducts(slug),
    enabled: !!slug && !!store,
    staleTime: 1000 * 60 * 5,
  });

  const { data: events = [] } = useQuery<TeaEvent[]>({
    queryKey: ['storefront', 'events', slug],
    queryFn: () => fetchStoreEvents(slug),
    enabled: !!slug && !!store && !store.seller,
    staleTime: 1000 * 60 * 5,
  });

  const teaInventory = useMemo(() => products.filter(p => p.category === 'tea'), [products]);
  const teawareInventory = useMemo(() => products.filter(p => p.category === 'ware'), [products]);

  // Someone selling their own teas has the shop itself, with their teas in it.
  const seller = store?.seller ?? products.find(product => product.seller)?.seller;

  // Page metadata
  useEffect(() => {
    if (store?.name) {
      document.title = `${store.name} · Teajia`;
    }
  }, [store?.name]);

  if (storeLoading) {
    return <ShopOutline />;
  }

  if (storeError || !store) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-6 animate-[fadeIn_0.5s_ease-out]">
        <h1 className="h2 mb-4">Store not found</h1>
        <p className="text-ui-13 text-tea-text-sec mb-2 max-w-md">
          {(storeErrorObj as Error | undefined)?.message || 'We could not find a Teajia table at that address.'}
        </p>
        <p className="text-ui-13 text-tea-text-dim mb-8 max-w-md">
          It may have moved, or the link may be mistyped.
        </p>
        <Link
          to="/tea-houses"
          className="btn-primary"
        >
          See the tea spaces
        </Link>
      </div>
    );
  }

  if (seller) {
    return (
      <div className="w-full">
        <Shop teaInventory={teaInventory} teawareInventory={teawareInventory} onAddToCart={onAddToCart} cartItemCount={cartItemCount} onCartClick={onCartClick}
          onAccountClick={onAccountClick} isLoading={productsLoading} isError={productsError} error={productsErrorObj} onRetry={() => { void refetchProducts(); }}
          store={{ slug, name: store.name, top: <SellerTop name={store.name} seller={seller} person={store.people?.find(person => person.slug === seller.personSlug)?.display_name} /> }} />
      </div>
    );
  }

  const location = [store.location_city, store.location_country].filter(Boolean).join(', ');

  return (
    <div className="w-full">
      <Helmet>
        <title>{`${store.name} · Teajia`}</title>
        {store.tagline && <meta name="description" content={store.tagline} />}
        {store.description && !store.tagline && (
          <meta name="description" content={store.description.slice(0, 160)} />
        )}
      </Helmet>

      {/* Hero */}
      <header className="relative overflow-hidden">
        {store.cover_image_url && (
          <div className="absolute inset-0">
            <img
              src={store.cover_image_url}
              alt=""
              className="w-full h-full object-cover opacity-40"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-tea-bg/60 via-tea-bg/80 to-tea-bg" />
          </div>
        )}
        <div className="relative flex flex-col items-center text-center py-12 md:py-20 px-6">
          {store.logo_url && (
            <img
              src={store.logo_url}
              alt={`${store.name} emblem`}
              className="w-16 h-16 md:w-20 md:h-20 object-contain mb-5"
            />
          )}
          <p className="label-caps text-tea-text-dim mb-3">
            A Teajia table
          </p>
          <h1 className="h1 mb-3">
            {store.name}
          </h1>
          {store.tagline && (
            <p className="subtitle max-w-xl mb-4">
              {store.tagline}
            </p>
          )}
          {location && (
            <p className="label-caps flex items-center gap-2">
              <Icons.Location className="w-3.5 h-3.5 text-tea-gold" />
              {location}
            </p>
          )}
        </div>
      </header>

      {/* Tab nav, bottom-border underline (§6) */}
      <nav
        className="sticky top-[env(safe-area-inset-top)] z-sticky bg-tea-bg/90 backdrop-blur-md border-b border-tea-border"
        aria-label="Storefront sections"
      >
        <div className="max-w-5xl mx-auto flex items-center justify-center gap-6 px-4">
          {TABS.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`tap-target py-2.5 text-ui-12 uppercase tracking-caps font-sans transition-colors border-b ${
                  isActive
                    ? 'text-tea-text border-tea-gold'
                    : 'text-tea-text-sec hover:text-tea-text border-transparent'
                }`}
                aria-pressed={isActive}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Content sections */}
      <div className="max-w-7xl mx-auto px-0 md:px-2 pt-6 pb-12">
        {activeTab === 'shop' && (
          <StorefrontShopSection
            store={store}
            teaInventory={teaInventory}
            teawareInventory={teawareInventory}
            isLoading={productsLoading}
            isError={productsError}
            onRetry={() => refetchProducts()}
            onAddToCart={onAddToCart}
            onCartClick={onCartClick}
            onAccountClick={onAccountClick}
            cartItemCount={cartItemCount}
          />
        )}

        {activeTab === 'events' && <StorefrontEventsSection events={events} />}

        {activeTab === 'about' && <StorefrontAboutSection store={store} />}

        {activeTab === 'contact' && <StorefrontContactSection store={store} />}
      </div>

      {(store.people?.length ?? 0) > 0 && <StorefrontPeopleSection people={store.people!} />}
    </div>
  );
};

/** What a seller's store adds to the shop: whose teas these are, and whether they reach the reader. */
const SellerTop: React.FC<{ name: string; seller: TeaSeller; person?: string }> = ({ name, seller, person }) => (
  <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center gap-x-5 gap-y-1 py-2 md:px-4">
    <h1 className="font-display text-ui-22 leading-tight text-tea-text">{name}</h1>
    {seller.personSlug && <Link to={`/people/${encodeURIComponent(seller.personSlug)}`} className={QUIET_LINK}>Meet {person ?? 'who finds these teas'}</Link>}
    <ShippingWords seller={seller} brief />
    {!shipsToFew(seller) && <ShipToPicker id="store-ship-to" />}
  </div>
);

// ─── The people at this table ──────────────────────────────────────────────
// The reverse door of the profile's "My table" row (2026-09-21). The host
// gets the portrait cover, the one place on the site where words sit on a
// photo; everyone else linked to the store is a plain row. Each line is the
// person's own first sentence, never the store talking about them. Absent
// entirely when nobody published is linked, so a new table reads finished.

const StorefrontPeopleSection: React.FC<{ people: PublicPerson[] }> = ({ people }) => {
  const [host, ...others] = people[0]?.is_host ? [people[0], ...people.slice(1)] : [null, ...people];
  return (
    <section className="mx-auto max-w-2xl px-6" aria-label="At this table" data-testid="store-people">
      <GroupHead label="At this table" />
      {host && (
        <div className="mt-3.5">
          <Cover
            to={`/people/${encodeURIComponent(host.slug)}`}
            image={host.portrait_url}
            imageAlt={`Portrait of ${host.display_name}`}
            fallback={<ContributorIdentityMark name={host.display_name} />}
            height={200}
            testId="store-people-host"
            ariaLabel={`${host.display_name}, who hosts this table`}
          >
            {host.role && <Kicker className="mb-2">{host.role}</Kicker>}
            <span className="block font-display text-ui-30 leading-[0.98] text-tea-text"><SplitName name={host.display_name} /></span>
            {host.own_line && <Dek className="mt-2 max-w-[30ch]">{host.own_line}</Dek>}
          </Cover>
        </div>
      )}
      {others.filter((person): person is PublicPerson => person !== null).map(person => (
        <IndexRow
          key={person.slug}
          to={`/people/${encodeURIComponent(person.slug)}`}
          title={<SplitName name={person.display_name} />}
          dek={[person.role ? `${person.role}.` : null, person.own_line].filter(Boolean).join(' ') || undefined}
          testId="store-people-row"
          ariaLabel={`${person.display_name}, at this table`}
        />
      ))}
      <Link to="/people" className="tap-target mt-1.5 inline-flex min-h-tap items-center font-sans text-ui-11 uppercase tracking-[0.26em] text-tea-readgold hover:text-tea-gold-lt">All people</Link>
    </section>
  );
};

// ─── Shop section ──────────────────────────────────────────────────────────

interface StorefrontShopSectionProps {
  store: Account;
  teaInventory: InventoryItem[];
  teawareInventory: InventoryItem[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onAddToCart: (item: InventoryItem, qty: number, total: number) => void;
  onCartClick?: () => void;
  onAccountClick?: () => void;
  cartItemCount: number;
}

const StorefrontShopSection: React.FC<StorefrontShopSectionProps> = ({
  store,
  teaInventory,
  teawareInventory,
  isLoading,
  isError,
  onRetry,
  onAddToCart,
  onCartClick,
  onAccountClick,
  cartItemCount,
}) => {
  const [pane, setPane] = useState<'tea' | 'teaware'>('tea');

  if (isLoading) {
    return <ShopRowsOutline />;
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6" role="alert">
        <h2 className="h3">Products could not be loaded</h2>
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec mt-2`}>Please try again in a moment.</p>
        <button type="button" onClick={onRetry} className="btn-primary btn-primary-lg tap-target mt-6">
          Try again
        </button>
      </div>
    );
  }

  const hasTea = teaInventory.length > 0;
  const hasWare = teawareInventory.length > 0;

  if (!hasTea && !hasWare) {
    return (
      <div className="flex flex-col items-center text-center max-w-sm mx-auto py-20 px-6">
        <h2 className="h3">Stock is being prepared</h2>
        <p className="text-ui-12 text-tea-text-sec leading-relaxed mt-2">
          {store.name} has not published tea or teaware yet. Use the contact tab for questions, or check back after the opening inventory is added.
        </p>
      </div>
    );
  }

  return (
    <div>
      {hasTea && hasWare && (
        <div className="flex items-center justify-center gap-6 mb-6 px-4 border-b border-tea-border">
          <button
            onClick={() => setPane('tea')}
            className={`tap-target py-2.5 text-ui-12 uppercase tracking-caps font-sans transition-colors border-b ${
              pane === 'tea'
                ? 'text-tea-text border-tea-gold'
                : 'text-tea-text-sec hover:text-tea-text border-transparent'
            }`}
            aria-pressed={pane === 'tea'}
          >
            Tea
          </button>
          <button
            onClick={() => setPane('teaware')}
            className={`tap-target py-2.5 text-ui-12 uppercase tracking-caps font-sans transition-colors border-b ${
              pane === 'teaware'
                ? 'text-tea-text border-tea-gold'
                : 'text-tea-text-sec hover:text-tea-text border-transparent'
            }`}
            aria-pressed={pane === 'teaware'}
          >
            Teaware
          </button>
        </div>
      )}

      {(pane === 'tea' || !hasWare) && hasTea && (
        <TeaInventory
          inventory={teaInventory}
          onAddToCart={onAddToCart}
          onCartClick={onCartClick}
          onAccountClick={onAccountClick}
          cartItemCount={cartItemCount}
          hideHeader
        />
      )}

      {(pane === 'teaware' || !hasTea) && hasWare && (
        <TeawareCatalog
          externalInventory={teawareInventory}
          onAddToCart={onAddToCart}
        />
      )}
    </div>
  );
};

// ─── Events section ────────────────────────────────────────────────────────

const StorefrontEventsSection: React.FC<{ events: TeaEvent[] }> = ({ events }) => {
  const [filter, setFilter] = useState<'upcoming' | 'open-seats' | 'past'>('upcoming');
  const now = new Date();

  const sorted = [...events].sort(
    (a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime()
  );
  const upcoming = sorted.filter(
    ev => new Date(ev.eventDate) >= now && ev.status !== 'archived'
  );
  const past = sorted.filter(
    ev => new Date(ev.eventDate) < now || ev.status === 'closed' || ev.status === 'archived'
  );
  const openSeats = upcoming.filter(ev => (ev.seatsRemaining ?? 1) > 0);

  const displayed = filter === 'past' ? past : filter === 'open-seats' ? openSeats : upcoming;

  const labelDate = upcoming[0] ? new Date(upcoming[0].eventDate) : now;
  const monthLabel = labelDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  if (events.length === 0) {
    return (
      <div className="py-16 text-center px-6">
        <p className="font-body italic text-ui-14 text-tea-text-sec">
          No upcoming gatherings at this table.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 pt-6 pb-10">
      {/* Header */}
      <div className="mb-6">
        <p className="label-caps text-tea-text-dim mb-2">
          Sessions · {monthLabel}
        </p>
        <h2 className="h2">
          Gather <em className="text-tea-gold italic">around tea.</em>
        </h2>
        <div className="flex items-center gap-6 mt-4 border-b border-tea-border">
          {([
            { id: 'upcoming', label: 'Upcoming' },
            ...(openSeats.length > 0 ? [{ id: 'open-seats', label: 'Open seats' }] : []),
            ...(past.length > 0 ? [{ id: 'past', label: 'Past' }] : []),
          ] as { id: string; label: string }[]).map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setFilter(id as typeof filter)}
              className={`tap-target py-2.5 text-ui-12 uppercase tracking-caps font-sans transition-colors border-b ${
                filter === id
                  ? 'text-tea-text border-tea-gold'
                  : 'text-tea-text-sec hover:text-tea-text border-transparent'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Event list */}
      {displayed.length === 0 ? (
        <p className="font-body italic text-ui-14 text-tea-text-sec py-8">
          {filter === 'open-seats' ? 'All sessions are currently full.' : 'Nothing to show yet.'}
        </p>
      ) : (
        <ul className="divide-y divide-tea-border bg-tea-surface border border-tea-border rounded-xl overflow-hidden mt-4">
          {displayed.map((ev) => {
            const d = new Date(ev.eventDate);
            const day = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
            const dateNum = String(d.getDate()).padStart(2, '0');
            const month = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
            const time = d.toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            });
            const seats = ev.seatsRemaining;
            const isFull = seats === 0;

            return (
              <li key={ev.id}>
                <Link
                  to={`/event/${ev.slug}`}
                  className="flex gap-4 px-4 md:px-6 py-4 hover:bg-tea-accent-sub transition-colors"
                >
                  {/* Date column */}
                  <div className="w-12 shrink-0 text-center pt-0.5">
                    <div className="text-ui-11 tracking-caps text-tea-text-dim uppercase">{day}</div>
                    <div className="font-display text-ui-28 text-tea-text leading-none mt-0.5">{dateNum}</div>
                    <div className="text-ui-11 tracking-caps text-tea-text-dim mt-0.5">{month}</div>
                  </div>
                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display text-ui-15 text-tea-text leading-snug">{ev.title}</h3>
                    {ev.subtitle && (
                      <p className="font-body italic text-ui-13 text-tea-text-sec mt-0.5">{ev.subtitle}</p>
                    )}
                    <div className="flex items-center gap-2.5 mt-2 text-ui-11 text-tea-text-dim flex-wrap">
                      <span className="font-mono tabular-nums">{time}</span>
                      {(ev.areaHint || ev.locationName) && (
                        <>
                          <span className="w-1 h-1 rounded-full bg-tea-text-dim shrink-0" />
                          <span>{ev.areaHint ?? ev.locationName}</span>
                        </>
                      )}
                      {seats != null && (
                        <span className={`ml-auto font-mono tabular-nums${isFull ? ' text-tea-error' : ' text-tea-gold'}`}>
                          {isFull ? 'Full' : `${seats}/${ev.totalCapacity} seats`}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

// A shop page shows no star average or review tally: a score is its giver's
// own (Adrian, 2026-11-26). Words from reviews reach a tea's own page only
// with the writer's yes.

// ─── About section ─────────────────────────────────────────────────────────

const StorefrontAboutSection: React.FC<{ store: Account }> = ({ store }) => {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8">
      {store.description ? (
        <div className="body-prose whitespace-pre-line">
          {store.description}
        </div>
      ) : (
        <p className="body-light italic text-center">
          This table is still finding its voice.
        </p>
      )}
    </div>
  );
};

// ─── Contact section ───────────────────────────────────────────────────────

const StorefrontContactSection: React.FC<{ store: Account }> = ({ store }) => {
  const location = [store.location_city, store.location_country].filter(Boolean).join(', ');
  const contact = resolveContactChannels({
    whatsappNumber: store.whatsapp_number,
    email: store.contact_email,
    subject: `Inquiry for ${store.name}`,
    message: `Hello ${store.name}, I'd like to ask about your tea.`
  });

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8 space-y-6 text-center">
      {location && (
        <div>
          <p className="label-caps text-tea-text-dim mb-1">Location</p>
          <p className="text-ui-15 text-tea-text">{location}</p>
        </div>
      )}

      {contact.whatsapp && (
        <div>
          <p className="label-caps text-tea-text-dim mb-1">WhatsApp</p>
          <a
            href={contact.whatsapp.href}
            target="_blank"
            rel="noopener noreferrer"
            className="link-text hover:text-tea-text transition-colors"
          >
            Message {store.name}
          </a>
        </div>
      )}

      {contact.email && store.contact_email && (
        <div>
          <p className="label-caps text-tea-text-dim mb-1">Email</p>
          <a
            href={contact.email.href}
            className="link-text hover:text-tea-text transition-colors"
          >
            {store.contact_email}
          </a>
        </div>
      )}

      {contact.unavailable && (
        <p className="body-light italic">{CONTACT_UNAVAILABLE}</p>
      )}
    </div>
  );
};
