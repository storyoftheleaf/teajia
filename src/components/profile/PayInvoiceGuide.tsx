import { pendingFavorites } from '../../lib/favoriteEdits';
import { Button } from '../shared/Button';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { authPagePath } from '../../lib/authNavigation';
import { holdInvoiceJoinReturn, holdKeepTeaser, type KeepTeaser } from '../../lib/keepTeaser';
import { holdReturnPlace } from '../../hooks/useReturnPlace';
import { useAppStore } from '../../lib/store';
import { keepPayInvoice } from '../../lib/payInvoiceKeepApi';
import type { PayLinkTeaLine } from './types';
import { invoiceShortPath, shortLinkOrigin } from '../../../shared/invoiceShortLink';

const KEEP_PARAM = 'keep';
const KEEP_TEA_PARAM = 'keepTea';

/**
 * Where a signed-out person on an invoice goes to join: sign-up, showing the
 * teas they are keeping, and back to this same address (the open tea
 * included) with the marker that finishes the keep by itself.
 */
export function invoiceJoinPath(teaser: Omit<KeepTeaser, 'path'>, mode: 'signup' | 'signin' = 'signup', teaId?: string): string {
  const back = new URLSearchParams(window.location.search);
  back.set(KEEP_PARAM, '1');
  if (teaId) back.set(KEEP_TEA_PARAM, teaId);
  holdKeepTeaser({ ...teaser, whole: 'order', path: window.location.pathname });
  holdReturnPlace();
  return authPagePath(mode, holdInvoiceJoinReturn(window.location.pathname, back));
}

// The teas as sign-up, sign-in and the tasting's join card show them: one row a tea, two packs of one tea added up.
export function invoiceKeepTeas(lines: readonly PayLinkTeaLine[]) {
  const rows = new Map<string, { name: string; quantity: number; unit: 'g' | 'piece' }>();
  for (const line of lines) {
    const key = `${line.product_id ?? line.name}|${line.unit}`;
    const row = rows.get(key);
    if (row) row.quantity += line.quantity;
    else rows.set(key, { name: line.name, quantity: line.quantity, unit: line.unit });
  }
  return [...rows.values()].map(row => ({
    name: row.name,
    amount: row.unit === 'g' ? `${row.quantity}g` : `${row.quantity} ${row.quantity === 1 ? 'piece' : 'pieces'}`,
  }));
}

/**
 * Keeping an invoice: it goes into the person's account, so its teas show as
 * theirs in the shop. There is no button for it (Adrian, 2026-11-27, "it is
 * simply the shop"): saving any of its teas keeps the invoice too. Signed
 * out, that save goes through joining, which shows the teas, and the keep
 * finishes by itself on the way back. The shop that sent the invoice never
 * keeps its own.
 */
export function useInvoiceKeep({ slug, token, signedIn, kept, lines, yoursToSend = false }: {
  slug: string;
  token: string | null;
  signedIn: boolean;
  kept: boolean;
  lines: readonly PayLinkTeaLine[];
  yoursToSend?: boolean;
}): { keep: () => void; notKept: string | null } {
  const [search, setSearch] = useSearchParams();
  const [notKept, setNotKept] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const busy = useRef(false);
  const keep = (requestedTea?: string | null) => {
    if (!token || !signedIn || yoursToSend || busy.current) return;
    const { activeUserId: userId, activeAccountId: accountId, favoriteTeas: beforeKeep } = useAppStore.getState();
    const saveTea = () => {
      const current = useAppStore.getState();
      if (userId && current.activeUserId === userId && current.activeAccountId === accountId && requestedTea
        && lines.some(line => line.product_id === requestedTea) && !current.favoriteTeas.includes(requestedTea)) {
        current.toggleFavoriteTea(requestedTea);
      }
    };
    if (kept) { saveTea(); return; }
    busy.current = true;
    void keepPayInvoice(slug, token)
      .then(result => {
        const current = useAppStore.getState();
        if (!userId || current.activeUserId !== userId || current.activeAccountId !== accountId) return;
        // Keeping the invoice grants receipt access. Queue its teas through the same
        // table-scoped save as the shop, respecting removals while the reply was in flight.
        const handled = new Set([...beforeKeep, ...current.favoriteTeas, ...pendingFavorites({ userId, accountId }).map(edit => edit.id)]);
        for (const tea of result.teas) {
          if (!handled.has(tea.product_id)) current.setFavoriteTea(tea.product_id, true);
        }
        setNotKept(result.not_kept.length ? notKeptLine(result.not_kept) : null);
        // A new account with no name took the first name on the invoice: greet them by it now.
        const person = useAppStore.getState().authUser;
        if (result.name && person && !person.name) useAppStore.getState().setAuthUser({ ...person, name: result.name });
        void queryClient.invalidateQueries({ queryKey: ['me', 'bought-teas'] });
        void queryClient.invalidateQueries({ queryKey: ['profile', slug, 'pay-access'] });
      })
      // Nothing to show: the save itself held, and the next save tries again.
      .catch(() => undefined)
      .finally(() => { busy.current = false; });
  };
  // Back from joining with the marker: finish the keep, once.
  const finished = useRef(false);
  useEffect(() => {
    if (finished.current || !signedIn || search.get(KEEP_PARAM) !== '1') return;
    finished.current = true;
    const next = new URLSearchParams(search);
    const requestedTea = next.get(KEEP_TEA_PARAM);
    next.delete(KEEP_PARAM);
    next.delete(KEEP_TEA_PARAM);
    setSearch(next, { replace: true });
    keep(requestedTea);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, search]);
  return { keep, notKept };
}

/** The one plain line for a line that has no tea behind it to keep. */
export function notKeptLine(names: readonly string[]): string {
  return `${names.join(' and ')} ${names.length === 1 ? 'is not a tea' : 'are not teas'} in the shop, so ${names.length === 1 ? 'it' : 'they'} cannot be kept.`;
}

/**
 * The one line under the invoice's total: where her teas live once kept and
 * the collection they came from.
 */
export function PayInvoiceAfter({ kept, collection, notKept = null }: {
  kept: boolean;
  /** A line that could not be kept, in one plain sentence. */
  notKept?: string | null;
  collection?: { title: string; path: string } | null;
}) {
  if (!kept && !collection && !notKept) return null;
  const quiet = 'tap-target inline-flex items-center gap-1 font-sans text-ui-12 text-tea-text-sec hover:text-tea-text';
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 md:px-6" data-testid="pay-after">
      {notKept && <p className="basis-full font-body text-ui-13 text-tea-text-sec" data-testid="pay-not-kept">{notKept}</p>}
      {kept ? (
        <Link to="/shop?bought=1" className={quiet} data-testid="pay-your-teas">Your teas <ArrowRight size={12} /></Link>
      ) : <span />}
      {collection && (
        <Link to={collection.path} className={quiet} data-testid="pay-collection-link">See {collection.title} <ArrowRight size={12} /></Link>
      )}
    </div>
  );
}

/** The short form of this invoice's address when it has one, else the address itself. */
export function invoiceLinkToSend(location: Pick<Location, 'href' | 'origin' | 'search'>): string {
  const search = new URLSearchParams(location.search);
  const path = invoiceShortPath(search.get('reference'), search.get('t'));
  return path ? `${shortLinkOrigin(location.origin)}${path}` : location.href;
}

/**
 * For the shop that sent it: the link to copy, sitting with the amount and
 * the reference it asks for (Adrian, 2026-11-27).
 */
export function PayInvoiceSend() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invoiceLinkToSend(window.location));
      setCopied(true);
    } catch { /* the address bar still has it */ }
  };
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-tea-border pt-2" data-testid="pay-yours-to-send">
      <span className="font-body text-ui-14 text-tea-text">This is your invoice to send.</span>
      <Button variant="plain" type="button" onClick={copy} className="btn-secondary tap-target shrink-0">
        {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Link copied' : 'Copy the link'}
      </Button>
    </div>
  );
}
