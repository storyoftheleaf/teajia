import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PaymentChooser } from '../components/profile/PaymentChooser';
import { PayInvoiceTeas } from '../components/profile/PayInvoiceTeas';
import { PayInvoiceGift } from '../components/profile/PayInvoiceGift';
import { PayInvoiceAfter, PayInvoiceSend, invoiceJoinPath, invoiceKeepTeas, useInvoiceKeep } from '../components/profile/PayInvoiceGuide';
import { PayInvoiceDiscount } from '../components/profile/PayInvoiceDiscount';
import { Button } from '../components/shared/Button';
import { MarkPaidButton } from '../components/shared/MarkPaidButton';
import { sentInvoicePath } from '../lib/sentPaths';
import { stampDay } from '../lib/serverStamp';
import { useStepParam } from '../hooks/useStepParam';
import { useReturnPlace } from '../hooks/useReturnPlace';
import type { InventoryItem } from '../types';
import { CurrencySelect } from '../components/shop/CurrencySelect';
import { authPagePath } from '../lib/authNavigation';
import { buildPaymentPageUrl, isTrackingTokenShaped, normalizeLocalAmount, parsePaymentContext, toPaymentOrderSummary } from '../components/profile/profileDomain';
import { firstName } from '../components/people/profileFormat';
import { GOLD_LINE_STYLE, GOLD_TEXT_ROW, GOLD_TEXT_STYLE } from '../components/people/immersive';
import { accountSlugFromPayUrl, recipientSlugFromPayUrl } from '../components/shared/paymentClaimDomain';
import { recallPayOrderToken } from '../components/shared/payOrderHandoff';
import { useAuth } from '../hooks/useAuth';
import { PayInvoicePaid } from '../components/profile/PayInvoicePaid';
import { formatRupiah } from '../lib/baliOrder';
import { useCheckoutHoldExpired } from '../components/shared/useCheckoutHoldExpired';
import { formatUsd } from '../components/shared/paymentClaimDomain';
import { api, ApiError, sessionReadyToSend } from '../lib/api';
import { classifyIncident } from '../lib/incidents';
import { shouldReportServiceIncident } from '../lib/serviceAvailability';
import { isPassingFailure, untilItLoads } from '../lib/keepTrying';

// /people/:slug/pay. Pay is private, and approval is permanent.
//
// The page asks the worker one question before it asks for a single transfer
// method: may this viewer open the sheet. Three answers open it, the
// contributor themselves, an account they approved, and whoever holds a share
// link (the `t` on the URL). Everyone else meets the gate: one action, ask the
// contributor, which needs an account so the request carries a name. Nothing
// with a bank number ever reaches a viewer the worker has not said yes to.
//
// Built to boards 1 and 3 of the Creator Profiles canvas: the sheet sits over
// the dimmed portrait, close on the left, the person's name across the top.

const SHARE_TOKEN_PARAM = 't';

export default function ProfilePaymentPage({ onAddToCart }: {
  /** The shop's own Add to cart, so a tea on the invoice can be bought again. */
  onAddToCart?: (item: InventoryItem, grams: number, totalUsd: number, seller?: { storeSlug: string; storeName: string }) => void;
} = {}) {
  const { slug = '' } = useParams<{ slug: string }>();
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const auth = useAuth();
  const queryClient = useQueryClient();
  const accountSlug = search.get('account') || search.get('store');
  const shareToken = search.get(SHARE_TOKEN_PARAM);
  // The receipt behind a sent order's page is a step, so Back returns to the teas.
  const [receiptStep, setReceiptStep] = useStepParam('receipt');
  const askOnArrival = search.get('ask') === '1';
  const context = parsePaymentContext(search);

  // Keyed on the viewer too: signing in changes the answer, and the page has
  // to notice without a reload.
  const viewerKey = auth.isAuthenticated ? auth.user?.email ?? 'signed-in' : 'signed-out';
  const methodsKey = ['profile', slug, 'public-payment-methods', accountSlug, context.amount, context.display, shareToken, viewerKey];
  // The worker checks the session on the pay read itself, so one that needs no
  // refresh is not first checked by a read of its own.
  const sessionUsable = auth.isSessionReady || sessionReadyToSend();
  // Never served stale: an approval can land a minute after the ask, and the
  // page must show the sheet on the next open. So this query is always fresh,
  // always refetched on mount, and (by 'pay-access' in the persister's
  // exclusion list) never written to disk. Found on the sandbox 2026-09-20.
  const accessQuery = useQuery({
    queryKey: ['profile', slug, 'pay-access', shareToken, viewerKey],
    queryFn: async () => {
      const answer = await api.people.getPayAccess(slug, search);
      // A link asking for its own currency a second time is not converted (parsePaymentContext
      // drops it), but the address went to the worker whole: leave that one to its own read.
      if (answer.payment && (context.display || !search.get('display'))) queryClient.setQueryData(methodsKey, answer.payment);
      return answer;
    },
    enabled: Boolean(slug) && sessionUsable,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: untilItLoads,
  });
  const access = accessQuery.data;
  useReturnPlace(Boolean(access?.invoice?.lines?.length));
  const { keep: keepInvoice, returning, notKept, retryKeep } = useInvoiceKeep({
    slug, token: shareToken, signedIn: access?.viewer.signed_in === true,
    kept: access?.invoice?.kept === true, lines: access?.invoice?.lines ?? [], yoursToSend: access?.invoice?.yours_to_send === true,
    hasInvoice: Boolean(access?.invoice),
  });
  const open = access?.access === 'open';

  // An invoice link carries the amount it was sent with. When the invoice has
  // changed since (a discount offered on it), what it owes now wins, so the
  // amount to send and the reference agree with the sheet.
  const bali = access?.invoice?.bali;
  const expired = useCheckoutHoldExpired(Date.parse(bali?.deadline ?? ''));
  const owedUsd = bali ? undefined : access?.invoice?.outstanding_usd;
  useEffect(() => {
    // Let the sign-in return remove its one-use Keep parameters first.
    // Replacing from the same URL twice would restore them on refresh.
    if (returning || owedUsd === undefined || owedUsd <= 0) return;
    if ((search.get('currency') ?? 'USD').toUpperCase() !== 'USD') return;
    const sent = Number(search.get('amount'));
    if (!search.get('amount') || Math.abs(sent - owedUsd) < 0.005) return;
    const next = new URLSearchParams(search);
    next.set('amount', owedUsd.toFixed(2));
    setSearch(next, { replace: true }); // history: refine
  }, [returning, owedUsd, search, setSearch]);

  // The amount and the customer's currency travel with the request, because the
  // conversion is the worker's to make: it holds the live rate table and the
  // hour it was refreshed, and a rate worked out on this side would be a second
  // opinion about money.
  const query = useQuery({
    queryKey: methodsKey,
    queryFn: () => api.profile.getPublicPaymentMethods(slug, accountSlug, { amount: context.amount, display: context.display, token: shareToken }),
    enabled: Boolean(slug) && open,
    refetchInterval: untilItLoads,
  });

  // What held the page up is written down once it opens, for the builder and
  // never on the page: a drop cannot be reported while it is happening.
  const heldUpBy = useRef<unknown>(null);
  const failure = accessQuery.error ?? query.error;
  const loaded = Boolean(access) && (!open || Boolean(query.data));
  useEffect(() => {
    if (failure && isPassingFailure(failure)) { heldUpBy.current = failure; return; }
    if (!loaded || !heldUpBy.current) return;
    const held = heldUpBy.current;
    heldUpBy.current = null;
    const incident = classifyIncident(held, { route: '/people/pay' });
    if (auth.isAuthenticated && shouldReportServiceIncident(held)) void api.incidents.report({ ...incident, severity: 'low' }).catch(() => {});
  }, [failure, loaded, auth.isAuthenticated]);
  const instructions = bali ? {
    amount: bali.state === 'quoted' && bali.total_idr != null ? String(bali.total_idr) : null,
    reference: access?.invoice?.invoice_number ?? null, currency: 'IDR', display: null, errors: [],
  } : context;
  const destination = buildPaymentPageUrl(slug, accountSlug, undefined, instructions);

  const ask = useMutation({
    mutationFn: () => api.people.requestPayAccess(slug),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', slug, 'pay-access'] });
      if (askOnArrival) {
        const next = new URLSearchParams(search);
        next.delete('ask');
        setSearch(next, { replace: true });
      }
    },
  });

  // Back from sign-in with ?ask=1: the person pressed Ask before they had an
  // account, so the request fires now, once, without another press.
  const askedOnArrival = useRef(false);
  useEffect(() => {
    if (!askOnArrival || askedOnArrival.current) return;
    if (!access || access.access !== 'gate' || !access.viewer.signed_in || access.viewer.request_status) return;
    askedOnArrival.current = true;
    ask.mutate();
  }, [askOnArrival, access, ask]);

  // The customer's own key, handed over in session storage by the order page
  // they came from and deliberately kept out of `context`. Every field in
  // `context` is rebuilt by buildPaymentPageUrl into the QR code and the "Copy
  // payment page link" button at the foot of this page, so a token living
  // there would be handed to whoever the customer shares the page with.
  const trackingToken = useMemo(() => recallPayOrderToken(context.reference), [context.reference]);
  const summaryQuery = useQuery({
    // Keyed on the reference, NEVER on the token: the query cache persists to
    // local storage. The reference identifies exactly one order.
    queryKey: ['profile-payment-order', context.reference],
    queryFn: () => api.inquiries.getByTrackingToken(trackingToken as string),
    enabled: open && isTrackingTokenShaped(trackingToken),
    retry: false,
    staleTime: 60_000,
  });
  const orderPayUrl = summaryQuery.data?.payment?.pay_url;
  const sameAccount = (accountSlugFromPayUrl(orderPayUrl) || null) === (accountSlug || null);
  const sameRecipient = (recipientSlugFromPayUrl(orderPayUrl) || null) === (slug || null);
  const summary = useMemo(
    () => (summaryQuery.data && sameAccount && sameRecipient
      ? toPaymentOrderSummary(summaryQuery.data, context.reference)
      : null),
    [summaryQuery.data, sameAccount, sameRecipient, context.reference],
  );

  const displayName = access?.contributor.display_name ?? query.data?.contributor.display_name ?? null;
  useEffect(() => { if (displayName) document.title = `Pay ${displayName} · Teajia`; }, [displayName]);

  // A page carrying somebody's order contents has no business in a search
  // index or a link preview cache; nor has one that reached a bank detail.
  useEffect(() => {
    if (!open) return;
    const tag = document.createElement('meta');
    tag.name = 'robots';
    tag.content = 'noindex';
    document.head.appendChild(tag);
    return () => { tag.remove(); };
  }, [open]);

  const profileHref = `/people/${encodeURIComponent(slug)}`;

  // Only a real answer takes the page away. A read that did not get through
  // keeps what is already open, or the outline while the page tries again.
  if (!sessionUsable) return <PaymentPageLoading />;
  if (accessQuery.isError && !isPassingFailure(accessQuery.error)) {
    return <Unavailable refusal={payRefusal(accessQuery.error)} onRetry={() => accessQuery.refetch()} message={accessQuery.error instanceof Error ? accessQuery.error.message : 'The payment page could not be loaded.'} />;
  }

  if (!access) return <PaymentPageLoading onRetry={() => { void accessQuery.refetch(); }} />;

  if (bali?.state === 'quoted' && (expired || !Number.isFinite(Date.parse(bali.deadline ?? '')) ||
      !Number.isSafeInteger(bali.total_idr) || bali.fare_idr === null || bali.total_idr !== bali.subtotal_idr + bali.fare_idr)) {
    return <Unavailable message="" refusal="Please contact the shop for a fresh quote before paying." onRetry={() => accessQuery.refetch()} />;
  }
  const first = firstName(access.contributor.display_name);

  // ── The gate ────────────────────────────────────────────────────────────
  if (!open) {
    // An address that carries an invoice number is an invoice somebody was
    // sent, with its key wrong or cut off. That is a broken link, not a
    // stranger asking for bank details, so it says so (Adrian, 2026-12-16).
    if (context.reference) {
      return (
        <Sheet portrait={access.contributor.portrait_url} closeHref={profileHref} testId="pay-link-not-opening">
          <h1 className="mt-2 font-display text-ui-26 leading-[1.1] text-tea-text">This invoice link is <span className="italic text-tea-readgold">not opening</span></h1>
          <p className="mt-2.5 max-w-[36ch] font-body text-ui-14 italic leading-[1.45] text-tea-text-sec">
            Ask {first} to send it again.
          </p>
        </Sheet>
      );
    }
    const requested = access.viewer.request_status === 'pending';
    const signedIn = access.viewer.signed_in;
    const returnTo = `${window.location.pathname}${search.toString() ? `?${search.toString()}${search.has('ask') ? '' : '&ask=1'}` : '?ask=1'}`;
    const onAsk = () => {
      if (!signedIn) {
        navigate(`/signin?returnTo=${encodeURIComponent(returnTo)}`);
        return;
      }
      ask.mutate();
    };
    return (
      <Sheet portrait={access.contributor.portrait_url} closeHref={profileHref} testId="pay-gate">
        <h1 className="mt-2 font-display text-ui-26 leading-[1.1] text-tea-text">I share my payment details <span className="italic text-tea-readgold">privately</span></h1>
        <p className="mt-2.5 max-w-[36ch] font-body text-ui-14 italic leading-[1.45] text-tea-text-sec">
          They go only to people I have sold tea to. Ask me once; from then on you can open them from my page.
        </p>
        {requested ? (
          <p className="mt-[22px] flex min-h-[52px] items-center border-b font-display text-ui-22 leading-none text-tea-text-dim" style={GOLD_LINE_STYLE} role="status" data-testid="pay-gate-asked">
            Asked. It opens here once I approve.
          </p>
        ) : (
          <button
            type="button"
            onClick={onAsk}
            disabled={ask.isPending}
            className={`${GOLD_TEXT_ROW} mt-[22px]`}
            style={GOLD_TEXT_STYLE}
            data-testid="pay-gate-ask"
          >
            {ask.isPending ? 'Asking' : `Ask ${first}`}
          </button>
        )}
        {ask.isError && (
          <p role="alert" className="mt-3 font-sans text-ui-12 text-tea-text-sec">{ask.error instanceof Error ? ask.error.message : 'The request could not be sent.'}</p>
        )}
        <p className="mt-3 font-sans text-ui-11 leading-[1.5] text-tea-text-dim">
          {signedIn
            ? 'Once I approve, it stays approved.'
            : 'You need an account so I know who is asking. Sign in or continue with Google first.'}
        </p>
      </Sheet>
    );
  }

  // ── The sheet ───────────────────────────────────────────────────────────
  if (query.isError && !isPassingFailure(query.error)) return <Unavailable refusal={payRefusal(query.error)} message={query.error instanceof Error ? query.error.message : 'The payment methods could not be loaded.'} onRetry={() => query.refetch()} />;
  if (!query.data) return <PaymentPageLoading onRetry={() => { void query.refetch(); }} />;
  const data = query.data;
  const associationRows = data.contributor.associations ?? [];
  const visibleCount = data.methods.filter(method => method.is_published).length;
  const waysLine = visibleCount === 1
    ? 'One way. It comes straight to me.'
    : visibleCount === 2
      ? 'Two ways. Both come straight to me.'
      : `${visibleCount} ways. All come straight to me.`;
  const heading = access.contributor.business_name
    ? <>For tea bought <span className="italic text-tea-readgold">at {access.contributor.business_name}</span></>
    : <>Pay <span className="italic text-tea-readgold">{access.contributor.display_name}</span></>;
  // An invoice is owed to one account, so its link offers no other while that
  // account has a way to pay: the other ones can be empty, a dead end.
  const settledAccount = Boolean(access.invoice) && visibleCount > 0;
  const accountLinks = !bali && !settledAccount && associationRows.length > 0 && (
    <nav aria-label="Payment account" className="mt-4 flex flex-wrap gap-2">
      <a href={(() => { const url = new URL(buildPaymentPageUrl(slug, null, 'https://teajia.com', context)); return `${url.pathname}${withToken(url.search, shareToken)}`; })()} className={`btn-chip tap-target${!accountSlug ? ' is-active' : ''}`}>Personal default</a>
      {associationRows.map(association => {
        const url = new URL(buildPaymentPageUrl(slug, association.account_slug, 'https://teajia.com', context));
        return <a key={association.account_id} href={`${url.pathname}${withToken(url.search, shareToken)}`} className={`btn-chip tap-target${accountSlug === association.account_slug ? ' is-active' : ''}`}>{association.account_name}</a>;
      })}
    </nav>
  );
  const chooser = (
    <PaymentChooser baliOrder={!!bali} contributorName={data.contributor.display_name} methods={data.methods} destination={destination} context={instructions} local={bali ? null : normalizeLocalAmount(data.context?.local)} accountName={data.account?.name} resolution={data.resolution} summary={bali ? null : summary}
      amountFoot={access.invoice?.yours_to_send ? <PayInvoiceSend invoiceNumber={access.invoice.invoice_number} /> : undefined} />
  );
  // The same quiet offer the collection link makes: an account is never
  // needed to read or pay, and joining brings them back to this page.
  const accountOffer = !access.viewer.signed_in && (
    <p className="mt-4 border-t border-tea-border pt-4 text-ui-13 text-tea-text-sec" data-testid="pay-account-offer">
      Want to keep this?{' '}
      <Link to={authPagePath('signup', `${window.location.pathname}${window.location.search}`)} className="relative text-tea-text underline before:absolute before:-inset-y-3 before:inset-x-0 before:content-['']  decoration-tea-border underline-offset-2 hover:text-tea-gold">Make a free account</Link>
      {' '}and your teas stay with you. You don’t need one to pay.
    </p>
  );

  // An invoice with its teas reads like a collection link (Adrian, 2026-11-27):
  // a short head, the shop's own tea rows from the first screen (full width,
  // so each keeps its line of description), and paying under them.
  const invoiceLines = access.invoice?.lines ?? [];
  if (invoiceLines.length > 0) {
    const sellerSlug = access.invoice?.shop_slug ?? null;
    const sellerName = access.invoice?.shop_name ?? access.contributor.display_name;
    const joinTeaser = { from: access.contributor.display_name, teas: invoiceKeepTeas(invoiceLines) };
    // Who it is to and the day it was written (Adrian, 2026-11-27).
    const invoiceTo = firstName(access.invoice?.customer_name ?? '') || null;
    const invoiceDate = stampDay(access.invoice?.date);
    const sentDay = stampDay(access.invoice?.sent?.at);
    // Paid in full, the same link is the buyer's receipt: it says so and asks for nothing.
    const receipt = access.invoice?.paid === true && !access.invoice?.yours_to_send;
    const joinPath = (mode: 'signup' | 'signin', productId?: string) => navigate(invoiceJoinPath(joinTeaser, mode, productId));
    // Paid and sent, the link is the buyer's own page for the teas (Adrian,
    // 2026-12-24): say it arrived, tell the shop what they found, have it again.
    const parcel = receipt && shareToken && access.invoice?.sent ? access.invoice : null;
    const addForSeller = sellerSlug && onAddToCart
      ? (item: InventoryItem, grams: number, total: number) => onAddToCart(item, grams, total, { storeSlug: sellerSlug, storeName: sellerName }) : undefined;
    if (parcel && !receiptStep) {
      return (
        <div className="mx-auto w-full max-w-6xl px-4 pb-nav-gap-lg pt-4 text-tea-text md:px-6 md:pt-8 lg:px-10" data-testid="pay-sheet">
          <PayInvoiceTeas lines={invoiceLines} bali={bali} invoiceNumber={parcel.invoice_number} sellerSlug={sellerSlug} onAddToCart={addForSeller}
            signedIn={access.viewer.signed_in} onJoin={mode => joinPath(mode)}
            parcel={{ slug, token: shareToken!, invoice: parcel, buyer: invoiceTo, seller: first, onReceipt: () => setReceiptStep('1'),
              onChanged: () => queryClient.invalidateQueries({ queryKey: ['profile', slug, 'pay-access'] }) }} />
          {notKept && <PayInvoiceAfter kept={false} notKept={notKept} retryKeep={retryKeep} />}
        </div>
      );
    }
    return (
      <div className="mx-auto w-full max-w-6xl px-4 pb-nav-gap-lg pt-3 text-tea-text md:px-6 md:pt-6 lg:px-10" data-testid="pay-sheet">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <nav aria-label="Where you are" className="flex flex-wrap items-center gap-x-2 gap-y-1 label-caps text-tea-text-sec">
            <a href={profileHref} className="tap-target hover:text-tea-text transition-colors">{access.contributor.display_name}</a>
            <span aria-hidden="true" className="text-tea-text-dim">/</span>
            {parcel ? <button type="button" onClick={() => setReceiptStep(null)} className="tap-target hover:text-tea-text transition-colors" data-testid="pay-receipt-back">Your teas</button> : <span>Your invoice</span>}
          </nav>
          {!bali && <CurrencySelect />}
        </div>
        {/* A short head (Adrian, 2026-12-16: the paid link was too tall): the
            caps line, then the heading with Log in to keep beside it, then
            one line for the day it was sent. */}
        <header className="rounded-md border border-tea-border bg-tea-elevated px-4 py-3 md:px-6 md:py-5">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            {access.invoice?.invoice_number && (
              <p className="label-caps min-w-0 text-balance break-words text-tea-gold" data-testid="pay-sheet-invoice">
                {[`Invoice ${access.invoice.invoice_number}`, invoiceTo && `To ${invoiceTo}`, invoiceDate].filter(Boolean).join(' · ')}
              </p>
            )}
            {!bali && access.invoice?.yours_to_send && shareToken && (access.invoice.settled ? (
              <span className="label-caps text-tea-text-sec" data-testid="pay-sheet-paid">Paid</span>
            ) : (
              <span className="flex flex-wrap items-center gap-2">
                {access.invoice.id && access.invoice.deletable && (
                  /* The delete itself is the Sales list's, with its one question. */
                  <Link to={sentInvoicePath(access.invoice.id, 'delete')} className="tap-target inline-flex items-center label-caps text-tea-text-sec hover:text-tea-text" data-testid="pay-sheet-delete">Delete</Link>
                )}
                <MarkPaidButton payLink={{ slug, token: shareToken }}
                  onPaid={() => queryClient.invalidateQueries({ queryKey: ['profile', slug, 'pay-access'] })} />
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <h1 className="min-w-0 text-balance break-words font-display text-ui-26 leading-[1.1] text-tea-text" data-testid={receipt ? 'pay-sheet-receipt' : undefined}>
              {receipt ? <>Paid to <span className="italic text-tea-readgold">{access.contributor.display_name}</span></> : bali && access.invoice?.claims_pending ? 'Payment reported' : heading}
            </h1>
            {!access.viewer.signed_in && (
              <Button variant="secondary" type="button" className="tap-target shrink-0" data-testid="pay-log-in-to-save"
                onClick={() => joinPath('signin')}>
                Log in to keep
              </Button>
            )}
          </div>
          {!bali && visibleCount > 0 && !receipt && <p className="mt-1.5 font-body text-ui-14 italic leading-[1.5] text-tea-text-sec">{waysLine}</p>}
          {/* Once the order is sent, the link says so, for a buyer who never made an account (Adrian, 2026-12-16). */}
          {sentDay && (
            <p className="mt-1 break-words font-body text-ui-13 lining-nums text-tea-text-sec" data-testid="pay-sheet-sent">
              {[(bali?.method === 'pickup' ? 'Picked up in Ubud on ' : 'Sent ') + sentDay, access.invoice?.sent?.tracking_number && `Tracking ${access.invoice.sent.tracking_number}`].filter(Boolean).join(' · ')}
            </p>
          )}
          <PayInvoiceGift from={firstName(access.contributor.display_name)} discount={access.invoice?.discount} />
        </header>
        <div className="mt-2">
          <PayInvoiceTeas lines={invoiceLines} bali={bali} invoiceNumber={access.invoice?.invoice_number ?? null} sellerSlug={sellerSlug}
            onAddToCart={addForSeller}
            onSave={access.invoice?.yours_to_send ? undefined : access.viewer.signed_in
              ? keepInvoice : productId => joinPath('signin', productId)}
            signedIn={access.viewer.signed_in}
            onJoin={mode => joinPath(mode)}
            discountEditor={access.invoice?.yours_to_send && access.invoice.discount_editable && shareToken ? (
              <PayInvoiceDiscount slug={slug} token={shareToken} percent={access.invoice.discount?.percent ?? null}
                onChanged={() => queryClient.invalidateQueries({ queryKey: ['profile', slug, 'pay-access'] })} />
            ) : undefined}
            discount={access.invoice?.discount ?? null}
            sums={access.invoice ?? null} outstandingUsd={access.invoice?.outstanding_usd} />
          <PayInvoiceAfter kept={access.invoice?.kept === true} notKept={notKept} retryKeep={retryKeep} collection={access.invoice?.collection ?? null} />
          {!receipt && (!bali || bali.state === 'quoted') && <section aria-label="Pay" className="mt-4 max-w-2xl">
            {accountLinks}
            {bali && !visibleCount ? <p className="text-ui-14 text-tea-text-sec">Contact the shop to arrange a rupiah transfer.</p>
              : (!bali || !access.invoice?.claims_pending) && <div className={accountLinks ? 'mt-4' : ''}>{chooser}</div>}
            {shareToken && !access.invoice?.yours_to_send && !access.invoice?.settled && visibleCount > 0 && (
              <PayInvoicePaid slug={slug} token={shareToken} seller={firstName(access.contributor.display_name) || access.contributor.display_name}
                key={bali?.revision} bali={bali} amountLabel={bali?.total_idr ? formatRupiah(bali.total_idr) : access.invoice?.outstanding_usd ? formatUsd(access.invoice.outstanding_usd) : null}
                pending={(access.invoice?.claims_pending ?? 0) > 0} />
            )}
          </section>}
        </div>
      </div>
    );
  }

  return (
    <Sheet portrait={access.contributor.portrait_url} closeHref={profileHref} testId="pay-sheet">
      <h1 className="mt-2 font-display text-ui-26 leading-[1.1] text-tea-text">{heading}</h1>
      {visibleCount > 0 && <p className="mt-2 font-body text-ui-13 italic leading-[1.45] text-tea-text-sec">{waysLine}</p>}
      {access.invoice?.invoice_number && (
        <p className="mt-1 font-body text-ui-13 italic leading-[1.45] text-tea-text-sec" data-testid="pay-sheet-invoice">Invoice {access.invoice.invoice_number}.</p>
      )}
      {accountLinks}
      <div className="mt-6">{chooser}</div>
      {accountOffer}
    </Sheet>
  );
}

// Keep the share token on the account-switch links, or switching stores would
// drop a link holder back at the gate.
function withToken(searchString: string, token: string | null): string {
  if (!token) return searchString;
  const params = new URLSearchParams(searchString);
  params.set(SHARE_TOKEN_PARAM, token);
  return `?${params.toString()}`;
}

// The sheet: the portrait dimmed behind, the panel rising from the bottom of
// the screen with the page ground behind it, and the close mark alone in the
// head (canvas version 25: no caps line across the top).
function Sheet({ portrait, closeHref, children, testId }: { portrait: string | null; closeHref: string; children: ReactNode; testId?: string }) {
  return (
    <div className="relative mx-auto min-h-screen w-full max-w-2xl pb-nav-gap-lg" data-testid={testId}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[320px] overflow-hidden bg-tea-bg">
        {portrait && <img src={portrait} alt="" className="h-full w-full object-cover opacity-35" />}
      </div>
      <section className="relative mt-[220px] border-t bg-tea-surface px-6 pb-8 pt-3" style={GOLD_LINE_STYLE}>
        <div className="flex min-h-tap items-center">
          <a href={closeHref} aria-label="Close" className="tap-target inline-flex h-11 w-11 items-center justify-start font-sans text-ui-22 text-tea-text-sec hover:text-tea-text">×</a>
        </div>
        {children}
      </section>
    </div>
  );
}

const STILL_OPENING_MS = 8_000;
// The outline, for as long as it takes: the page asks again by itself. After a
// while it says it is still opening, with a way to ask right now.
function PaymentPageLoading({ onRetry }: { onRetry?: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), STILL_OPENING_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="mx-auto w-full max-w-2xl pb-nav-gap-lg" data-testid="pay-opening">
      {slow && onRetry && (
        <p role="status" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-3 font-body text-ui-14 italic text-tea-text-sec">
          Still opening.
          <button type="button" onClick={onRetry} className="tap-target text-ui-13 not-italic text-tea-gold hover:text-tea-gold-lt">Try now</button>
        </p>
      )}
      <div className="animate-pulse"><div className="h-[220px] w-full bg-tea-surface" /><div className="mt-2 h-96 rounded-t-[12px] bg-tea-surface" /></div>
    </div>
  );
}
// A refusal the worker put into words (a cancelled order, one the store has
// not confirmed, an expired hold) is said as it is and has nothing to retry.
// A load that did not get through never comes here: the page keeps trying.
function Unavailable({ refusal, onRetry }: { message: string; refusal?: string | null; onRetry: () => void }) { return <div className="mx-auto w-full max-w-2xl px-4 py-20 pb-nav-gap-lg text-center md:px-6"><h1 className="font-display text-ui-26 text-tea-text">Payment page unavailable</h1><p role="alert" className="subtitle mt-3 text-tea-text-sec" data-testid="pay-unavailable-reason">{refusal || 'We could not load the payment page. Nothing has been changed.'}</p>{!refusal && <button type="button" onClick={onRetry} className="tap-target mt-5 text-ui-13 text-tea-gold hover:text-tea-gold-lt">Retry</button>}</div>; }
function payRefusal(error: unknown): string | null { return error instanceof ApiError && error.status === 409 && typeof error.data?.code === 'string' ? error.message : null; }
