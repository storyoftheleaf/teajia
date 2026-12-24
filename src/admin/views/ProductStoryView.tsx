/**
 * ProductStoryView, /admin/products/:id/story
 *
 * A read-only, top-to-bottom editorial view of a single product's life:
 *   1. Origin: compass entry / sourcing data
 *   2. Arrival, stock ledger timeline
 *   3. First session, earliest event this tea was served at
 *   4. Guest reactions, tasting notes + key flavor words
 *   5. Available now, current stock status + add-to-invoice action
 *
 * This is not an edit form.  It should read like an essay.
 */

import React, { useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAdminBack } from '../hooks/useAdminBack';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ShoppingBag } from 'lucide-react';
import { motion } from 'framer-motion';
import { api } from '../../lib/api';
import { sessionCancelled, sessionInstant } from '../../../shared/sessionEnd';
import { sessionClock } from '../../../shared/sessionClock';
import { lazyPreload } from '../../lib/lazyWithRetry';
import { useStepParam } from '../../hooks/useStepParam';
import { isInvoiceProduct } from '../components/inventory/domain';
import type { Product } from '../types';
import { mapAdminProduct } from '../productAdapter';
import { usePrivateQueryScope } from '../hooks/usePrivateQueryScope';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';

// ────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────

interface LedgerEntry {
  id: string;
  product_id: string;
  delta: number;
  movement_unit?: 'gram' | 'unit' | null;
  movement_type?: string | null;
  reason?: string;
  note?: string;
  created_at: string;
}

function movementQuantity(entry: LedgerEntry, product: Product, signed = false) {
  const units = (entry.movement_unit ?? (product.type === 'Teaware' ? 'unit' : 'gram')) === 'unit';
  const prefix = signed && entry.delta > 0 ? '+' : '';
  const label = units ? (Math.abs(entry.delta) === 1 ? 'piece' : 'pieces') : 'g';
  return `${prefix}${entry.delta.toLocaleString()} ${label}`;
}

interface EventRef {
  id: string;
  title: string;
  event_date?: string | null;
  eventDate?: string;
  status?: string;
  lifecycle_status?: string | null;
  timezone?: string | null;
}

interface TastingNote {
  id: string;
  impression?: string;
  rating?: number;
  attendeeName?: string;
  teaName?: string;
  createdAt?: string;
  created_at?: string;
}

interface CompassEntry {
  id: string;
  name?: string;
  origin?: string;
  vendor?: string;
  vendorId?: string;
  fieldQuality?: number;
  sourcingNotes?: string;
  notes?: string;
  createdAt?: string;
  created_at?: string;
  status?: string;
}

// ────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────

// Check the written day before converting to the table's timezone. JavaScript
// otherwise rolls impossible dates such as February 31 into the following month.
function hasCalendarDay(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const day = value.trim().slice(0, 10);
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatMonthYear(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

/** Pull the most frequent flavor/impression words from tasting notes. */
function extractFlavorWords(notes: TastingNote[]): string[] {
  const stop = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'it', 'is', 'was', 'very', 'quite', 'this', 'that',
    'nice', 'good', 'great', 'really', 'bit', 'tea', 'felt', 'feel',
  ]);
  const freq: Record<string, number> = {};
  for (const n of notes) {
    if (!n.impression) continue;
    n.impression
      .toLowerCase()
      .replace(/[^a-z\s'-]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 3 && !stop.has(w))
      .forEach(w => { freq[w] = (freq[w] ?? 0) + 1; });
  }
  return Object.entries(freq)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 12)
    .map(([w]) => w);
}

function stockStatusLabel(product: Product, quantity: number | undefined): { label: string; color: string } {
  if (product.recheckStock || !(product.stockVerifiedAt || product.stockKnownAt) || quantity == null) return { label: 'Needs count', color: 'text-tea-text-sec' };
  if (quantity <= 0) return { label: 'Out of stock', color: 'text-tea-error' };
  if (product.type !== 'Teaware' && quantity < (product.lowStockThreshold ?? 100)) return { label: 'Low stock', color: 'text-tea-gold' };
  return { label: 'In stock', color: 'text-tea-text' };
}

// ────────────────────────────────────────────────────────
// Narrative prose generator
// ────────────────────────────────────────────────────────

function buildNarrative(params: {
  product: Product;
  compass: CompassEntry | null;
  firstLedger: LedgerEntry | null;
  firstEvent: { title: string; date: string } | null;
  noteCount: number;
  flavorWords: string[];
}): string {
  const { product, compass, firstLedger, firstEvent, noteCount, flavorWords } = params;
  const parts: string[] = [];

  // Origin
  if (compass) {
    const origin = compass.origin || [product.originRegion, product.originCountry].filter(Boolean).join(', ');
    const when = compass.createdAt || compass.created_at;
    const whenStr = when ? ` in ${formatMonthYear(when)}` : '';
    parts.push(`This tea was first encountered in ${origin}${whenStr}.`);
    if (compass.sourcingNotes || compass.notes) {
      parts.push(compass.sourcingNotes || compass.notes || '');
    }
  } else {
    const origin = [product.originRegion, product.originCountry].filter(Boolean).join(', ');
    if (origin) parts.push(`Sourced from ${origin}.`);
  }

  // Arrival
  if (firstLedger) {
    const amount = movementQuantity(firstLedger, product);
    const date = formatMonthYear(firstLedger.created_at);
    if (firstLedger.movement_type === 'receipt' || firstLedger.reason === 'PURCHASE_RECEIPT') {
      parts.push(`A receipt of ${amount} was recorded in ${date}.`);
    } else if (firstLedger.reason === 'INITIAL_BALANCE') {
      parts.push(`The opening Stock balance recorded in ${date} was ${amount}.`);
    }
  }

  // First session
  if (firstEvent) {
    parts.push(
      `This tea was first served at ${firstEvent.title} on ${firstEvent.date}.`
    );
  }

  // Guest reactions
  if (noteCount > 0 && flavorWords.length > 0) {
    const topWords = flavorWords.slice(0, 5).join(', ');
    parts.push(
      `${noteCount} guest${noteCount !== 1 ? 's' : ''} shared their impressions. ` +
      `The words that came up most often: ${topWords}.`
    );
  }

  return parts.filter(Boolean).join(' ');
}

// ────────────────────────────────────────────────────────
// Sub-components
// ────────────────────────────────────────────────────────

const Divider: React.FC = () => (
  <div className="my-6 border-t border-tea-border md:my-12" />
);

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="label-caps text-tea-text-sec mb-4">
    {children}
  </p>
);

const TimelineEntry: React.FC<{
  date: string;
  label: string;
  note?: string;
  isFirst?: boolean;
  index: number;
}> = ({ date, label, note, index }) => (
  <motion.div
    initial={{ opacity: 0, x: -6 }}
    animate={{ opacity: 1, x: 0 }}
    transition={{ delay: index * 0.05 }}
    className="flex gap-4"
  >
    <div className="flex flex-col items-center">
      <div className="w-2 h-2 rounded-full bg-tea-gold mt-1.5 shrink-0" />
      <div className="w-[1px] bg-tea-border flex-1 mt-1" />
    </div>
    <div className="pb-6 min-w-0 flex-1">
      <p className="label-caps text-tea-text-dim mb-0.5">
        {date}
      </p>
      <p className="text-ui-14 text-tea-text">{label}</p>
      {note && (
        <p className="text-ui-12 text-tea-text-sec mt-1 italic">{note}</p>
      )}
    </div>
  </motion.div>
);

const FlavorCloud: React.FC<{ words: string[] }> = ({ words }) => (
  <div className="flex flex-wrap gap-2">
    {words.map((w, i) => (
      <motion.span
        key={w}
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: i * 0.04 }}
        className={`px-3 py-1.5 text-ui-12 font-serif italic rounded-md ${
          i === 0
            ? 'bg-tea-gold/10 text-tea-text ring-1 ring-tea-gold/40'
            : i < 4
            ? 'bg-tea-surface text-tea-text'
            : 'bg-tea-bg text-tea-text-sec border border-tea-border'
        }`}
      >
        {w}
      </motion.span>
    ))}
  </div>
);

// ────────────────────────────────────────────────────────
// Main
// ────────────────────────────────────────────────────────

const QuickInvoiceModal = lazyPreload(() => import('../components/QuickInvoiceModal').then(m => ({ default: m.QuickInvoiceModal })));

type StorySales = Pick<React.ComponentProps<typeof QuickInvoiceModal>, 'products' | 'showToast' | 'onSuccess'>;

export const ProductStoryView: React.FC<{ sales?: StorySales }> = ({ sales }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const goBack = useAdminBack('/admin/stock');
  const [invoice, setInvoice] = useStepParam('qi');
  const scope = usePrivateQueryScope();

  // ── Product ───────────────────────────────────────────
  const { data: productRows, isPending: productPending, error: productError, refetch: refetchProduct } = useQuery({
    // Preserve the products prefix and mapped-array shape used by mutation cache writers.
    queryKey: ['products', 'detail', ...scope.key, id],
    queryFn: async () => [mapAdminProduct(await api.products.get(id!))],
    enabled: scope.ready && !!id,
    staleTime: 60_000,
  });
  const product = scope.ready ? productRows?.[0] : undefined;
  const storyReady = scope.ready && !!product;

  // ── Stock ledger ──────────────────────────────────────
  const { data: ledgerRaw } = useQuery({
    queryKey: ['stock-ledger', ...scope.key, id],
    queryFn: () => api.stockLedger.list(id, 50, 0),
    enabled: storyReady && !!id,
    staleTime: 60_000,
  });
  const ledger: LedgerEntry[] = Array.isArray(ledgerRaw)
    ? ledgerRaw
    : (ledgerRaw as any)?.entries ?? [];

  // ── Events this tea was served at ────────────────────
  const { data: eventsRaw = [] } = useQuery({
    queryKey: ['product-events', ...scope.key, id],
    queryFn: () => api.products.getEvents(id!),
    enabled: storyReady && !!id,
    staleTime: 60_000,
  });
  // The menu lists planned sessions too. Only count tables that could have served this tea.
  const events = useMemo(() => {
    const rows: EventRef[] = Array.isArray(eventsRaw) ? eventsRaw : [];
    const now = Date.now();
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const seen = new Set<string>();
    return rows.flatMap(event => {
      // A tea can appear in several menu slots at the same gathering.
      if (!event.id || seen.has(event.id) || sessionCancelled(event) || event.status === 'draft') return [];
      const value = event.event_date ?? event.eventDate;
      if (!hasCalendarDay(value)) return [];
      const start = sessionInstant(value, event.timezone ?? zone);
      if (!start || start.at > now) return [];
      seen.add(event.id);
      return [{ ...event, value, at: start.at }];
    });
  }, [eventsRaw]);

  // ── Compass entry (sourcing origin) ──────────────────
  const { data: compassRaw = [] } = useQuery({
    queryKey: ['compass-entries', ...scope.key],
    queryFn: () => api.compass.list(),
    enabled: storyReady && !!product?.sourceCompassEntryId,
    staleTime: 60_000,
  });
  const compassEntries: CompassEntry[] = Array.isArray(compassRaw) ? compassRaw : [];
  const compass: CompassEntry | null = product?.sourceCompassEntryId
    ? (compassEntries.find(e => e.id === product.sourceCompassEntryId) ?? null)
    : null;

  // ── Tasting notes across all events ──────────────────
  // We'll collect notes from the first event's admin endpoint as a proxy
  const { data: tastingNotesRaw = [] } = useQuery({
    queryKey: ['product-tasting-notes', ...scope.key, id, events[0]?.id],
    queryFn: () => api.events.getTastingNotes(events[0]!.id),
    enabled: storyReady && events.length > 0,
    staleTime: 60_000,
  });
  const allTastingNotes: TastingNote[] = useMemo(() => {
    const raw = Array.isArray(tastingNotesRaw) ? tastingNotesRaw : [];
    // Keep only notes named for this tea: a note with no tea name could be any tea's.
    if (!product) return [];
    const name = (product.givenName || product.productName || '').toLowerCase();
    if (!name) return [];
    return raw.filter((n: TastingNote) =>
      !!n.teaName && (n.teaName.toLowerCase().includes(name) || name.includes(n.teaName.toLowerCase()))
    );
  }, [tastingNotesRaw, product]);

  // ── Derived data ──────────────────────────────────────
  const firstLedger = useMemo(() => {
    if (ledger.length === 0) return null;
    return [...ledger].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    )[0];
  }, [ledger]);

  const firstEvent = useMemo(() => {
    if (!events.length) return null;
    const first = events.reduce((a, b) => a.at <= b.at ? a : b);
    const clock = sessionClock(first.value, first.timezone);
    return clock ? { title: first.title, date: clock.date } : null;
  }, [events]);

  const flavorWords = useMemo(() => extractFlavorWords(allTastingNotes), [allTastingNotes]);

  const narrative = useMemo(() => {
    if (!product) return '';
    return buildNarrative({
      product,
      compass,
      firstLedger,
      firstEvent,
      noteCount: allTastingNotes.length,
      flavorWords,
    });
  }, [product, compass, firstLedger, firstEvent, allTastingNotes.length, flavorWords]);

  const pieces = product?.type === 'Teaware';
  const stock = pieces ? product?.quantityUnits : product?.stockGrams;
  const retail = product?.fixedRetailPriceUSD ?? product?.pricePerGramUSD;
  const stockStatus = product ? stockStatusLabel(product, stock) : null;

  // ────────────────────────────────────────────────────────
  // Render
  // ────────────────────────────────────────────────────────

  if (!product) {
    const loading = !!id && (!scope.ready || productPending);
    const failed = !!productError && (productError as { status?: number }).status !== 404;
    return (
      <div className="h-full flex items-center justify-center px-6">
        <div className="text-center">
          <p className={`${TYPOGRAPHY_CLASSES.h3} mb-2`} role="status">{loading ? 'Loading tea' : failed ? 'Could not load tea' : 'Tea not found'}</p>
          {failed && <button onClick={() => { void refetchProduct(); }} className="tap-target text-ui-12 text-tea-text-sec mr-4">Try again</button>}
          <button
            onClick={goBack}
            className="tap-target inline-flex items-center gap-1.5 text-ui-12 text-tea-text-sec hover:text-tea-text transition-colors"
          >
            <ArrowLeft size={13} />
            <span>Go back</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-tea-bg">
      <div className="mx-auto max-w-3xl px-4 pt-4 pb-nav-gap md:px-8 md:pt-12 lg:pb-12">

        {/* Back */}
        <button
          onClick={goBack}
          className="tap-target mb-4 inline-flex items-center gap-1.5 text-ui-12 text-tea-text-sec transition-colors hover:text-tea-text md:mb-10"
        >
          <ArrowLeft size={13} />
          <span>Back</span>
        </button>

        {/* Hero header */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="mb-6 md:mb-12"
        >
          <p className="label-caps text-tea-text-dim mb-3">Product</p>

          {product.imageUrl && (
            <div className="w-20 h-20 rounded-full overflow-hidden border border-tea-border mb-6">
              <img
                src={product.imageUrl}
                alt={product.givenName || product.productName}
                className="w-full h-full object-cover opacity-90"
              />
            </div>
          )}

          <h1 className="h1 mb-2">The story</h1>
          <p className="h2 text-tea-text-sec mb-2">
            {product.givenName || product.productName}
          </p>
          {product.chineseName && (
            <p className="subtitle mb-2">
              {product.chineseName}
            </p>
          )}
          <div className="w-8 h-[1px] bg-tea-gold mb-5" />
          <p className="text-ui-14 text-tea-text-sec">
            {[product.type, product.year, product.originRegion, product.originCountry]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </motion.div>

        {/* Narrative prose */}
        {narrative && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="mb-6 md:mb-12"
          >
            <p className="body-prose">
              {narrative}
            </p>
          </motion.div>
        )}

        {/* 1. Origin */}
        {(compass || product.terroir) && (
          <section>
            <Divider />
            <SectionLabel>Origin</SectionLabel>

            {compass && (
              <div className="space-y-4">
                {compass.origin && (
                  <div>
                    <p className="label-caps text-tea-text-dim mb-1">Location found</p>
                    <p className="text-ui-16 font-serif text-tea-text">{compass.origin}</p>
                  </div>
                )}
                {compass.vendor && (
                  <div>
                    <p className="label-caps text-tea-text-dim mb-1">Vendor</p>
                    <p className="text-ui-16 font-serif text-tea-text">{compass.vendor}</p>
                  </div>
                )}
                {compass.fieldQuality !== undefined && (
                  <div>
                    <p className="label-caps text-tea-text-dim mb-1">Field quality</p>
                    <div className="flex gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <span
                          key={i}
                          className={`text-ui-11 ${i < (compass.fieldQuality ?? 0) ? 'text-tea-gold' : 'text-tea-border'}`}
                        >
                          ●
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {(compass.sourcingNotes || compass.notes) && (
                  <div>
                    <p className="label-caps text-tea-text-dim mb-1">Sourcing notes</p>
                    <p className="subtitle">
                      {compass.sourcingNotes || compass.notes}
                    </p>
                  </div>
                )}
                {(compass.createdAt || compass.created_at) && (
                  <p className="text-ui-12 text-tea-text-dim">
                    First encountered {formatDate(compass.createdAt || compass.created_at || '')}
                  </p>
                )}
              </div>
            )}

            {product.terroir && (
              <p className="mt-4 subtitle">
                {product.terroir}
              </p>
            )}
          </section>
        )}

        {/* 2. Arrival, stock ledger timeline */}
        {ledger.length > 0 && (
          <>
            <Divider />
            <section className="mb-12">
              <SectionLabel>Stock movements</SectionLabel>
              <div className="mt-2">
                {[...ledger]
                  .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
                  .slice(0, 8)
                  .map((entry, i) => (
                    <TimelineEntry
                      key={entry.id}
                      date={formatDate(entry.created_at)}
                      label={movementQuantity(entry, product, true)}
                      note={entry.reason === 'INITIAL_BALANCE' ? 'Opening balance' : entry.note || entry.reason}
                      index={i}
                    />
                  ))}
              </div>
              {ledger.length > 8 && (
                <p className="text-ui-12 text-tea-text-dim ml-6 mt-2">
                  + {ledger.length - 8} more movements
                </p>
              )}
            </section>
          </>
        )}

        {/* 3. First session */}
        {firstEvent && (
          <>
            <Divider />
            <section className="mb-12">
              <SectionLabel>First session</SectionLabel>
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
              >
                <p className="h2 mb-1">
                  {firstEvent.title}
                </p>
                <p className="text-ui-14 text-tea-text-sec">
                  {firstEvent.date}
                </p>
                {events.length > 1 && (
                  <p className="text-ui-12 text-tea-text-dim mt-3">
                    Also served at {events.length - 1} other gathering{events.length - 1 !== 1 ? 's' : ''}.
                  </p>
                )}
              </motion.div>
            </section>
          </>
        )}

        {/* 4. Guest reactions */}
        {allTastingNotes.length > 0 && (
          <>
            <Divider />
            <section className="mb-12">
              <SectionLabel>Guest reactions</SectionLabel>

              {flavorWords.length > 0 && (
                <div className="mb-8">
                  <p className="text-ui-12 text-tea-text-dim mb-4">
                    Most common words across {allTastingNotes.length} tasting note{allTastingNotes.length !== 1 ? 's' : ''}
                  </p>
                  <FlavorCloud words={flavorWords} />
                </div>
              )}

              <div className="space-y-5 mt-6">
                {allTastingNotes.filter(n => n.impression).slice(0, 6).map((note, i) => (
                  <motion.div
                    key={note.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.06 }}
                    className="border-l border-tea-border pl-5"
                  >
                    <p className="subtitle text-tea-text mb-2">
                      "{note.impression}"
                    </p>
                    <div className="flex items-center gap-3">
                      {note.attendeeName && (
                        <p className="text-ui-12 text-tea-text-dim">{note.attendeeName}</p>
                      )}
                    </div>
                  </motion.div>
                ))}
                {allTastingNotes.filter(n => n.impression).length > 6 && (
                  <p className="text-ui-12 text-tea-text-dim">
                    + {allTastingNotes.filter(n => n.impression).length - 6} more notes
                  </p>
                )}
              </div>
            </section>
          </>
        )}

        {/* 5. Available now */}
        <Divider />
        <section className="mb-12">
          <SectionLabel>Stock record</SectionLabel>

          <div className="rounded-md border border-tea-border bg-tea-surface p-3 md:p-6">
            <div className="mb-6 flex flex-wrap items-end gap-3 break-words md:gap-6">
              <div className="min-w-0 flex-auto">
                <p className="label-caps text-tea-text-dim mb-1">Recorded balance</p>
                <p className="font-serif text-ui-26 text-tea-text num">
                  {stock == null ? '—' : stock.toLocaleString() + (pieces ? (stock === 1 ? ' piece' : ' pieces') : 'g')}
                </p>
              </div>
              <div className="min-w-0 flex-auto">
                <p className="label-caps text-tea-text-dim mb-1">{pieces ? 'Price/piece' : 'Price/g'}</p>
                <p className="font-serif text-ui-26 text-tea-text num">
                  {retail == null ? '—' : `$${retail.toFixed(pieces ? 2 : 3)}`}
                </p>
              </div>
              <div className="min-w-0 flex-auto">
                <p className="label-caps text-tea-text-dim mb-1">Status</p>
                <p className={`font-serif text-ui-16 ${stockStatus?.color ?? 'text-tea-text'}`}>
                  {stockStatus?.label}
                </p>
              </div>
            </div>

            {sales && stock != null && stock > 0 && isInvoiceProduct(product) && (
              <>
                <button
                  type="button"
                  onClick={() => setInvoice('1')}
                  className="btn-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40"
                >
                  <ShoppingBag size={13} />
                  Add to invoice
                </button>
                {invoice === '1' && (
                  <React.Suspense fallback={<span role="status">Opening invoice…</span>}>
                    <QuickInvoiceModal
                      key={JSON.stringify([...scope.key, product.id])}
                      isOpen
                      onSuccess={sales.onSuccess}
                      showToast={sales.showToast}
                      // The story has the selected item even on a cold visit before the shelf loads.
                      products={[product, ...sales.products.filter(p => p.id !== product.id)]}
                      prefill={{ items: [{ productId: product.id, name: product.givenName || product.productName }] }}
                    />
                  </React.Suspense>
                )}
              </>
            )}
          </div>

          {product.processingNotes && (
            <p className="mt-4 text-ui-12 text-tea-text-sec leading-relaxed">
              {product.processingNotes}
            </p>
          )}
        </section>

        {/* Description / lore */}
        {(product.lore || product.description) && (
          <>
            <Divider />
            <section className="mb-12">
              <SectionLabel>{product.lore ? 'Lore' : 'Description'}</SectionLabel>
              <p className="body-prose text-tea-text-sec">
                {product.lore || product.description}
              </p>
            </section>
          </>
        )}

        {/* Footer */}
        <div className="border-t border-tea-border pt-8 text-center">
          <p className="label-caps text-tea-text-dim">
            Teajia · Product Archive
          </p>
        </div>

      </div>
    </div>
  );
};

export default ProductStoryView;
