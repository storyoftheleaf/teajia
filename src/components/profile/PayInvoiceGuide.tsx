import { pendingFavorites } from '../../lib/favoriteEdits';
import { orderTeaKey } from '../../../shared/orderAgain';
import { Button } from '../shared/Button';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, isTransientApiError } from '../../lib/api';
import { useLinkCopy } from '../../hooks/useLinkCopy';
import { ManualCopyLink } from '../shared/ManualCopyLink';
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

/** An invoice's lines as one row a tea and unit, two packs added up; `line` is the first of them. */
export function invoiceTeaTotals(lines: readonly PayLinkTeaLine[]) {
  const rows = new Map<string, { line: PayLinkTeaLine; quantity: number }>();
  for (const line of lines) {
    const key = `${orderTeaKey(line)}|${line.unit}`;
    const row = rows.get(key);
    if (row) row.quantity += line.quantity;
    else rows.set(key, { line, quantity: line.quantity });
  }
  return [...rows.values()];
}

// The teas as sign-up, sign-in and the tasting's join card show them: one row a tea, two packs of one tea added up.
export function invoiceKeepTeas(lines: readonly PayLinkTeaLine[]) {
  return invoiceTeaTotals(lines).map(({ line, quantity }) => ({
    name: line.name,
    amount: line.unit === 'g' ? `${quantity}g` : `${quantity} ${quantity === 1 ? 'piece' : 'pieces'}`,
  }));
}

/**
 * Keeping an invoice: it goes into the person's account, so its teas show as
 * theirs in the shop. There is no button for it (Adrian, 2026-11-27, "it is
 * simply the shop"): a signed-in buyer who opens the link keeps it by itself
 * (Adrian, 2026-12-27, "Make it automatic"), and saving any of its teas keeps
 * it too. Signed out, that save goes through joining, which shows the teas,
 * and the keep finishes by itself on the way back. The shop that sent the
 * invoice never keeps its own.
 */
export function useInvoiceKeep({ slug, token, signedIn, kept, lines, yoursToSend = false, hasInvoice = false }: {
  slug: string;
  token: string | null;
  signedIn: boolean;
  kept: boolean;
  lines: readonly PayLinkTeaLine[];
  yoursToSend?: boolean;
  /** An invoice stands behind this link, so opening it signed in keeps it. */
  hasInvoice?: boolean;
}) {
  const [search, setSearch] = useSearchParams();
  const userId = useAppStore(state => state.activeUserId);
  const accountId = useAppStore(state => state.activeAccountId);
  const scope = useMemo(() => ({ slug, token, userId, accountId }), [slug, token, userId, accountId]);
  const [notice, setNotice] = useState<{
    scope: typeof scope;
    text: string;
    failed?: boolean;
    retry?: readonly string[];
  } | null>(null);
  const queryClient = useQueryClient();
  const busy = useRef<typeof scope | null>(null);
  // A Keep they press while the opening keep is still on its way waits for it,
  // and goes ahead as their own Keep when opening did not keep the invoice.
  const openingBusy = useRef(false);
  const pressed = useRef<{ scope: typeof scope; requestedTea: string | null | undefined; preserve: readonly string[] } | null>(null);
  // `opened` is the keep made by itself on opening: nothing they did asked for
  // it, so a refusal or a line that cannot be kept says nothing, and the next
  // Keep they press tries again in the ordinary way.
  const run = (requestedTea: string | null | undefined, preserve: readonly string[], opened: boolean) => {
    if (!token || !signedIn || yoursToSend) return;
    if (busy.current === scope) {
      if (!opened && openingBusy.current) pressed.current = { scope, requestedTea, preserve };
      return;
    }
    // A signed-out Keep returns here before the tea has been saved. Save only
    // that line, independently of the invoice. A retry must respect later removals.
    const state = useAppStore.getState();
    if (!userId || state.activeUserId !== userId || state.activeAccountId !== accountId) return;
    if (requestedTea && lines.some(line => line.product_id === requestedTea) && !state.favoriteTeas.includes(requestedTea)) {
      state.setFavoriteTea(requestedTea, true);
    }
    if (kept) return;
    const beforeKeep = [...new Set([...preserve, ...useAppStore.getState().favoriteTeas])];
    busy.current = scope;
    openingBusy.current = opened;
    pressed.current = null;
    let saved = false;
    setNotice(null);
    void keepPayInvoice(slug, token, opened)
      .then(result => {
        const current = useAppStore.getState();
        if (busy.current !== scope || !userId || current.activeUserId !== userId || current.activeAccountId !== accountId) return;
        saved = true;
        // Keeping the invoice grants receipt access. Queue its teas through the same
        // table-scoped save as the shop, respecting removals while the reply was in flight.
        const handled = new Set([...beforeKeep, ...current.favoriteTeas, ...pendingFavorites({ userId, accountId }).map(edit => edit.id)]);
        for (const tea of result.teas) {
          if (!handled.has(tea.product_id)) current.setFavoriteTea(tea.product_id, true);
        }
        if (result.not_kept.length && (!opened || pressed.current?.scope === scope)) setNotice({ scope, text: notKeptLine(result.not_kept) });
        // A new account with no name took the first name on the invoice: greet them by it now.
        const person = useAppStore.getState().authUser;
        if (result.name && person && !person.name) useAppStore.getState().setAuthUser({ ...person, name: result.name });
        void queryClient.invalidateQueries({ queryKey: ['me', 'bought-teas'] });
        void queryClient.invalidateQueries({ queryKey: ['profile', slug, 'pay-access'] });
      })
      .catch(error => {
        if (busy.current !== scope || opened) return;
        // A forwarded link must never disclose who owns the invoice. Only a
        // temporary interruption can be retried, separately from the tea save.
        const retry = isTransientApiError(error) || (error instanceof ApiError && error.status === 409 && error.data?.retryable !== false
          && error.message === 'This invoice is being updated. Try again in a moment.');
        setNotice({
          scope, failed: true,
          text: retry ? 'We couldn’t confirm the invoice was saved.' : 'This invoice wasn’t added to your account.',
          retry: retry ? beforeKeep : undefined,
        });
      })
      .finally(() => {
        if (busy.current !== scope) return;
        busy.current = null;
        const waiting = pressed.current;
        pressed.current = null;
        if (opened && !saved && waiting?.scope === scope) run(waiting.requestedTea, waiting.preserve, false);
      });
  };
  const keep = (requestedTea?: string | null, preserve: readonly string[] = []) => run(requestedTea, preserve, false);
  // Back from joining with the marker: finish the keep, once.
  const finished = useRef<typeof scope | null>(null);
  const opened = useRef<typeof scope | null>(null);
  const returning = signedIn && search.get(KEEP_PARAM) === '1';
  useEffect(() => {
    if (finished.current === scope || !returning || !userId) return;
    finished.current = scope;
    // This is their own Keep. A second, silent one on opening would clear what it says when it fails.
    opened.current = scope;
    const next = new URLSearchParams(search);
    const requestedTea = next.get(KEEP_TEA_PARAM);
    next.delete(KEEP_PARAM);
    next.delete(KEEP_TEA_PARAM);
    setSearch(next, { replace: true });
    keep(requestedTea);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returning, search, scope, userId]);
  // Opened signed in: keep it, once for this person and link.
  useEffect(() => {
    if (opened.current === scope || !hasInvoice || !signedIn || kept || yoursToSend || returning || !token || !userId) return;
    opened.current = scope;
    run(null, [], true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasInvoice, signedIn, kept, yoursToSend, returning, token, userId, scope]);
  const shown = notice?.scope === scope && signedIn && !yoursToSend && !(kept && notice.failed) ? notice : null;
  return { keep, returning, notKept: shown?.text ?? null, retryKeep: shown?.retry ? () => keep(null, shown.retry) : undefined };
}

/** The one plain line for a line that has no tea behind it to keep. */
export function notKeptLine(names: readonly string[]): string {
  return `${names.join(' and ')} ${names.length === 1 ? 'is not a tea' : 'are not teas'} in the shop, so ${names.length === 1 ? 'it' : 'they'} cannot be kept.`;
}

/**
 * The one line under the invoice's total: where her teas live once kept and
 * the collection they came from.
 */
export function PayInvoiceAfter({ kept, collection, notKept = null, retryKeep }: {
  retryKeep?: () => void;
  kept: boolean;
  /** A line that could not be kept, in one plain sentence. */
  notKept?: string | null;
  collection?: { title: string; path: string } | null;
}) {
  if (!kept && !collection && !notKept) return null;
  const quiet = 'tap-target inline-flex items-center gap-1 font-sans text-ui-12 text-tea-text-sec hover:text-tea-text';
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 md:px-6" data-testid="pay-after">
      {notKept && (
        <div className="flex basis-full flex-wrap items-center justify-between gap-2">
          <p role="status" className="min-w-0 text-balance break-words font-body text-ui-13 text-tea-text-sec" data-testid="pay-not-kept">{notKept}</p>
          {retryKeep && <Button type="button" variant="secondary" className="tap-target" onClick={retryKeep}>Retry saving invoice</Button>}
        </div>
      )}
      {kept && (
        <Link to="/shop?bought=1" className={quiet} data-testid="pay-your-teas">Your teas <ArrowRight size={12} /></Link>
      )}
      {collection && (
        <Link to={collection.path} className={`${quiet} ml-auto`} data-testid="pay-collection-link">See {collection.title} <ArrowRight size={12} /></Link>
      )}
    </div>
  );
}

/** The short form of this invoice's address when it has one, else the address itself. */
export function invoiceLinkToSend(location: Pick<Location, 'href' | 'origin' | 'search'>, invoiceNumber?: string | null): string {
  const search = new URLSearchParams(location.search);
  const path = invoiceShortPath(invoiceNumber ?? search.get('reference'), search.get('t'));
  return path ? `${shortLinkOrigin(location.origin)}${path}` : location.href;
}

/**
 * For the shop that sent it: the link to copy, sitting with the amount and
 * the reference it asks for (Adrian, 2026-11-27).
 */
export function PayInvoiceSend({ invoiceNumber }: { invoiceNumber?: string | null }) {
  const url = invoiceLinkToSend(window.location, invoiceNumber);
  const { copy, copiedUrl, manualUrl } = useLinkCopy();
  const copied = copiedUrl === url;
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-tea-border pt-2" data-testid="pay-yours-to-send">
      <span className="font-body text-ui-14 text-tea-text">This is your invoice to send.</span>
      <Button variant="secondary" type="button" onClick={() => void copy(url)} className="tap-target shrink-0"
        icon={copied ? <Check size={13} /> : <Copy size={13} />}>
        {copied ? 'Link copied' : 'Copy the link'}
      </Button>
      {manualUrl === url && <ManualCopyLink url={url} privateLink />}
    </div>
  );
}
