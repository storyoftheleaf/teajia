import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { sameTeaName } from '../../../shared/catalog/teaIdentity';
import { currentOrderVia, forgetOrderVia } from '../../lib/orderVia';
import type { CartItem as PublicCartItem } from '../../types';
import type { Currency } from '../../admin/types';
import { useRates } from '../../admin/hooks/useRates';
import { formatOrderAmount } from '../../lib/orderMoney';
import { cartLineKey, lineKeyOf, useAppStore } from '../../lib/store';
import { QRCodeSVG } from 'qrcode.react';
import { buildOrderMessage, buildWhatsAppUrl } from '../../lib/whatsapp';
import { internationalWhatsAppNumber } from '../../lib/whatsappContact';
import { resolveContactChannels } from '../../lib/contact';
import { useShopPrice } from '../shop/shopPrice';
import { useCartCatalogue } from '../../hooks/useCartCatalogue';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { WHATSAPP_UPDATES_DEFAULT, WhatsAppUpdatesConsent, updateEmailError, updateEmailForRequest } from './WhatsAppUpdatesConsent';
import { isoCurrencyCode, rateToUsd } from '../../lib/currency';
import { BALI_PICKUP_REQUEST, baliPriceIdr, formatRupiah, type BaliMethod } from '../../lib/baliOrder';
import { GO_SEND_AREAS, goSendArea } from '../../lib/goSendAreas';
import { dialCountryForTable } from '../../lib/dialCodes';
import { formatPersonalTeaMoney } from '../../lib/personalTeaMoney';
import { Button } from './Button';
import { Modal } from './Modal';
import { Icons } from '../Icons';
import { CartItemRow, type CartRowFocus } from './CartItem';
import { api, ApiError, getTokenClaims } from '../../lib/api';
import { useMyTeaCredit } from '../../hooks/useMyTeaCredit';
import { formatCredit, hostCreditApi, type TeaCreditUse } from '../../lib/hostCreditApi';
import { receiptItems } from '../../lib/orderTrackingDomain';
import { createHumanOrderRef, createInquiryPayloadKey, createTrackingToken, matchesPendingGuestBuyer, validateStoreCart } from '../../lib/publicCartDomain';
import { checkoutDestination, checkoutDetailsStorageKey, isUsDelivery, readCheckoutDetails, validateCheckoutDetails, type CheckoutDetails, type DeliveryChoice, type ReplyChannel } from '../../lib/checkoutDetails';
import { readRecentOrderRequests, rememberRecentOrderRequest, recentOrderRequestPath, type RecentOrderRequest } from '../../lib/recentOrderRequests';
import { PhoneNumberInput } from './PhoneNumberInput';
import { tileFill } from './tileFill';
import { twoPlaceOrder } from '../../lib/twoPlaceTea';

export interface PublicCartProps {
  storeSlug: string;
  storeName: string;
  cart: PublicCartItem[];
  /** The other orders in the cart, one for each seller, to move between. */
  orders?: React.ReactNode;
  onRemoveItem: (lineKey: string) => void;
  onUpdateQuantity: (lineKey: string, grams: number) => void;
  onUpdatePacks: (lineKey: string, packs: number) => void;
  onAddItem: (item: PublicCartItem) => void;
  isOpen: boolean;
  whatsappNumber?: string;
  contactEmail?: string;
  canBePaid?: boolean;
  checkoutState?: 'loading' | 'error' | 'ready';
  onRetryStore?: () => void;
  onSavingChange?: (saving: boolean) => void;
  onClose?: () => void;
}

type SavedOrder = {
  request: RecentOrderRequest;
  storeName: string;
  whatsappNumber?: string;
  items: PublicCartItem[];
  total: string;
  message: string;
  remembered: boolean;
  invoiceNumber?: string;
  paymentDeadline?: string;
  shippingTotal?: string;
  shippingQuoteRequested?: boolean;
  quoteBeforePayment: boolean;
  checkExistingOrder: boolean;
  baliMethod?: BaliMethod;
  baliRate?: number;
  /** The customer chose WhatsApp for our reply, not email. */
  viaWhatsApp: boolean;
  credit?: { userId: string; invoiceId?: string; request?: TeaCreditUse };
};

function receiptNextStep(order: SavedOrder): string {
  if (order.paymentDeadline) {
    if (order.shippingQuoteRequested && !order.shippingTotal) {
      return 'Shipping is quoted and charged separately later.';
    }
    return 'Open your order to pay securely and follow its payment status.';
  }
  if (order.checkExistingOrder) return 'Open your private order page to check the current status and balance.';
  if (order.baliMethod === 'gosend') return 'We’ll check the route in Gojek. Open your order to see the fare and confirm the total before you pay.';
  if (order.baliMethod === 'pickup') return BALI_PICKUP_REQUEST;
  if (order.quoteBeforePayment) return 'We’ll check stock and confirm shipping. Once we accept your order, we’ll reserve it for 24 hours.';
  return 'We’ll confirm your tea first.';
}

function receiptTotalLabel(order: SavedOrder): string {
  if (order.shippingTotal) return 'Total with shipping';
  if (order.baliMethod === 'pickup') return 'Total · free pickup';
  if (order.paymentDeadline || order.baliMethod === 'gosend') return 'Tea subtotal';
  return order.items.every(item => item.category === 'tea') ? 'Tea subtotal estimate' : 'Tea & teaware subtotal estimate';
}

const PENDING_KEY = 'teajia_pendingOrderRequest';

const BALI_COUNTRY = dialCountryForTable({ country: 'ID' });
const DELIVERY_TILES: [DeliveryChoice | 'elsewhere', string, string][] = [
  ['bali-gosend', 'GoSend in Bali', 'GoSend in Bali'],
  ['bali-pickup', 'Pickup', 'Pickup by arrangement in Bali'],
  ['international', 'US shipping', 'US shipping quoted before payment'],
  ['elsewhere', 'Somewhere else', 'Somewhere else ask us first'],
];
const REPLY_TILES = [['whatsapp', 'WhatsApp'], ['website', 'Email']] as const;
const deliveryTile = (on: boolean) => `relative flex items-center justify-center min-h-tap cursor-pointer ${tileFill(on)}`;
const checkoutTile = (on: boolean) => `relative flex flex-col justify-center gap-0.5 min-h-[52px] px-3 py-2.5 cursor-pointer ${
  tileFill(on)
}`;

type CheckoutUpdates = { whatsappConsent: boolean; updateEmail: string };
const DEFAULT_CHECKOUT_UPDATES: CheckoutUpdates = { whatsappConsent: WHATSAPP_UPDATES_DEFAULT, updateEmail: '' };

type PendingOrder = {
  ref: string;
  trackingToken: string;
  payloadKey: string;
  creditUserId?: string;
  creditChoiceUncertain?: boolean;
  rejected?: boolean;
  updates?: CheckoutUpdates;
};
type CreditChoice = { userId: string; storeSlug: string; requested: boolean };

function pendingOrderStorageKey(storeSlug: string, userId: string | null): string {
  return PENDING_KEY + ':' + JSON.stringify([storeSlug, userId]);
}

function readPendingOrder(key: string, userId: string | null): PendingOrder | null {
  try {
    const scoped = sessionStorage.getItem(key);
    const pending = JSON.parse(scoped ?? sessionStorage.getItem(PENDING_KEY) ?? 'null');
    if (!scoped && (pending?.creditUserId ?? null) !== userId) return null;
    if (typeof pending?.payloadKey === 'string' && /^[A-Za-z0-9_-]{43}$/.test(pending.trackingToken) && /^TJ-\d{8}-[A-F0-9]{8}$/.test(pending.ref)) {
      const { updates } = pending;
      return {
        ...pending,
        updates: typeof updates?.whatsappConsent === 'boolean' && typeof updates.updateEmail === 'string' ? updates : undefined,
      };
    }
  } catch { /* In-memory retry remains available. */ }
  return null;
}

function clearPendingOrder(key: string, userId: string | null, trackingToken: string) {
  try {
    if (readPendingOrder(key, userId)?.trackingToken !== trackingToken) return;
    sessionStorage.removeItem(key);
    const legacy = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null');
    if (legacy?.trackingToken === trackingToken) sessionStorage.removeItem(PENDING_KEY);
  } catch { /* Storage is optional. */ }
}

async function payloadKeyWithAddress(cartKey: string, address: string): Promise<string> {
  if (!address) return cartKey;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(address))).join(',');
  return JSON.stringify([cartKey, digest]);
}

async function requestCheckoutCredit(invoiceId: string, userId: string): Promise<TeaCreditUse | undefined> {
  const { activeAccountId, activeUserId } = useAppStore.getState();
  if (activeUserId !== userId) return;
  try {
    const used = await hostCreditApi.useOnOrder(invoiceId, `checkout-${invoiceId}`, { accountId: activeAccountId, userId });
    return used.request;
  } catch { /* Checkout can complete while its separate credit request is unconfirmed. */ }
}

export const PublicCart: React.FC<PublicCartProps> = ({ storeSlug, storeName, cart, orders, onRemoveItem, onUpdateQuantity, onUpdatePacks, onAddItem, isOpen, whatsappNumber, contactEmail, canBePaid, checkoutState = 'ready', onRetryStore, onSavingChange, onClose }) => {
  const navigate = useNavigate();
  const [placedOrder, setPlacedOrder] = useState<SavedOrder | null>(null);
  const items = placedOrder?.items ?? cart;
  const isFixedPackOrder = items.some(item => item.exactPackPriceUsd != null);
  const isBaliStore = storeSlug === 'teajia-bali' && !isFixedPackOrder;
  const dryTeaOnly = items.every(item => item.category === 'tea');
  const currency = useAppStore(state => state.currency);
  const activeUserId = useAppStore(state => state.activeUserId);
  const detailKey = checkoutDetailsStorageKey(activeUserId);
  const pendingKey = pendingOrderStorageKey(storeSlug, activeUserId);
  const [entered, setDetails] = useState(() => readCheckoutDetails(isBaliStore, activeUserId, currency));
  const catalogue = useCartCatalogue(storeSlug, isOpen && cart.length > 0);
  // A tea kept in two places decides where its order can go: a whole cake ships, a part is handed over in Bali.
  const twoPlace = useMemo(() => twoPlaceOrder(cart.map(item => ({
    id: item.id, packGrams: item.packGrams ?? item.quantityGrams, packs: item.packs ?? 1, pieceGrams: item.wholePieceGrams,
    stockG: catalogue?.find(entry => entry.id === item.id)?.stock_g,
  }))), [cart, catalogue]);
  const details: CheckoutDetails = entered.delivery !== 'international' && (!isBaliStore || twoPlace.goes === 'ships')
    ? { ...entered, delivery: 'international' }
    : twoPlace.goes === 'bali' && entered.delivery === 'international' ? { ...entered, delivery: 'bali-pickup' }
    : entered.delivery === 'bali-gosend' && !dryTeaOnly ? { ...entered, delivery: 'bali-pickup' } : entered;
  // Somewhere the shop does not ship to yet: the order goes to the shop as a
  // question on WhatsApp, and nothing is saved until the shop has answered.
  const [elsewhereChosen, setElsewhere] = useState(false);
  const elsewhere = elsewhereChosen && twoPlace.goes !== 'bali';
  const [elsewhereCountry, setElsewhereCountry] = useState('');
  const account = useAppStore(state => state.authUser);
  const [replyChoice, setReplyChoice] = useState<'whatsapp' | 'website' | null>(() => (details.contact.includes('@') ? 'website' : null));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isPersisting, setIsPersisting] = useState(false);
  const [recentRequests, setRecentRequests] = useState(() => readRecentOrderRequests(storeSlug, undefined, activeUserId));
  const [showQr, setShowQr] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [undoItem, setUndoItem] = useState<PublicCartItem | null>(null);
  const [pendingAttempt, setPendingAttempt] = useState(() => ({
    key: pendingKey, value: readPendingOrder(pendingKey, activeUserId),
  }));
  const pendingOrder = pendingAttempt.key === pendingKey
    ? pendingAttempt.value : readPendingOrder(pendingKey, activeUserId);
  const [editedUpdates, setEditedUpdates] = useState<{ key: string; value: CheckoutUpdates } | null>(null);
  const updates = editedUpdates?.key === pendingKey ? editedUpdates.value : pendingOrder?.updates ?? DEFAULT_CHECKOUT_UPDATES;
  const { whatsappConsent, updateEmail } = updates;
  const editUpdates = (change: Partial<CheckoutUpdates>) => {
    setEditedUpdates({ key: pendingKey, value: { ...updates, ...change } });
  };
  const [isRetryingCredit, setIsRetryingCredit] = useState(false);
  const saving = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const focusInvalidOnSubmit = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [undoFocused, setUndoFocused] = useState(false);
  const setCurrency = useAppStore(s => s.setCurrency);
  const clearPublicCart = useAppStore(s => s.clearPublicCart);
  useEffect(() => {
    if (!isPersisting || !onSavingChange) return;
    onSavingChange(true);
    return () => onSavingChange(false);
  }, [isPersisting, onSavingChange]);

  // The basket is kept in the browser: price it again from today's catalogue each time it opens.
  const repricePublicCart = useAppStore(s => s.repricePublicCart);
  const [repricedIds, setRepricedIds] = useState<string[]>([]);
  useEffect(() => {
    // A refresh must not replace the submitted basket while we await the
    // receipt. On failure, apply the new prices before the buyer retries.
    if (!catalogue || saving.current || isPersisting) return;
    const moved = repricePublicCart(catalogue);
    if (moved.length) setRepricedIds(previous => [...new Set([...previous, ...moved])]);
  }, [catalogue, repricePublicCart, isPersisting]);
  const shopPrice = useShopPrice();
  const { data: rates = [], refetch: refreshRates } = useRates();
  const queryClient = useQueryClient();
  const channels = resolveContactChannels({ whatsappNumber: isFixedPackOrder ? undefined : whatsappNumber, email: contactEmail, message: '' });
  const receiptWhatsApp = placedOrder?.whatsappNumber;
  const askElsewhere = isBaliStore && !!channels.whatsapp && !!whatsappNumber;
  const elsewhereMessage = [
    `Hi, I am in ${elsewhereCountry.trim() || 'another country'} and would like to order from ${storeName}:`,
    ...cart.map(item => `- ${item.name}${item.category === 'tea' ? `, ${(item.packs ?? 1) > 1 ? `${item.packs} × ` : ''}${item.packGrams ?? item.quantityGrams} g` : ''}`),
    'Can it be sent here?',
  ].join('\n');
  const channel: ReplyChannel = replyChoice === 'website' || !channels.whatsapp ? 'website' : 'whatsapp';
  const subtotal = useMemo(() => cart.reduce((total, item) => total + item.totalPrice, 0), [cart]);
  const paymentUnavailable = isFixedPackOrder && canBePaid === false;
  const unavailable = checkoutState !== 'ready' || paymentUnavailable || Boolean(twoPlace.problem);
  /* The shop keys yuan and Taiwan dollars as 'Yuan' and 'NT'; an order names
     its money by ISO code, which is what the server checks for. Sending the
     shop key refused every order placed in yuan with "Currency must be a
     three-letter code", and the error sat off screen, so the button looked dead. */
  const destination = checkoutDestination(details, isBaliStore);
  const baliMethod = placedOrder ? placedOrder.baliMethod : elsewhere ? undefined : destination.bali_method;
  const area = baliMethod === 'gosend' ? goSendArea(details.baliArea) : undefined;
  const baliRate = (placedOrder ? placedOrder.baliRate : rateToUsd(rates, 'IDR')) ?? NaN;
  const orderCurrency = baliMethod ? 'IDR' : isFixedPackOrder ? 'USD' : isoCurrencyCode(shopPrice.code);
  // Round each catalogue line before adding, as the shop will save it.
  const formatTotal = baliMethod ? (usd: number) => formatRupiah(baliPriceIdr(usd, baliRate))
    : isFixedPackOrder ? (usd: number) => formatPersonalTeaMoney(usd, orderCurrency) : shopPrice.total;
  const baliSubtotal = baliMethod ? cart.reduce((sum, item) => sum + baliPriceIdr(item.totalPrice, baliRate), 0) : undefined;
  const cartSubtotal = baliSubtotal === undefined ? formatTotal(subtotal) : formatRupiah(baliSubtotal);
  const quoteBeforePayment = isBaliStore && !elsewhere && isUsDelivery(details);
  // Launch 5: a signed-in host with credit in this shop gets one plain choice.
  // The worker decides the amount; closed or signed out, nothing is asked.
  const teaCredit = useMyTeaCredit(isOpen ? storeSlug : undefined);
  const creditAvailable = teaCredit.data?.store_available ?? 0;
  const [creditChoice, setCreditChoice] = useState<CreditChoice | null>(null);
  const [addressedPayload, setAddressedPayload] = useState<{ cartKey: string; address: string; key: string } | null>(null);
  const location = destination.customer_location;
  const contact = details.contact.trim();
  const deliveryAddress = destination.delivery_address ?? '';
  const cartKey = useMemo(() => createInquiryPayloadKey({
    storeSlug, name: details.name, contact, location, notes: details.notes, cart, totalUsd: subtotal, currency: orderCurrency,
  }), [storeSlug, details.name, contact, location, details.notes, cart, subtotal, orderCurrency]);
  const pendingCreditForUser = !!activeUserId && pendingOrder?.creditUserId === activeUserId;
  const currentPayload = !deliveryAddress ? cartKey
    : addressedPayload?.cartKey === cartKey && addressedPayload.address === deliveryAddress ? addressedPayload.key : null;
  const restoreCredit = pendingCreditForUser && pendingOrder.payloadKey === currentPayload;
  const creditApplies = teaCredit.enabled && !!activeUserId && cart.some(item => item.category === 'tea');
  // Requesting credit holds it immediately, even on a retry with a saved choice.
  const eligibleForCredit = creditApplies && !quoteBeforePayment && !baliMethod;
  const offerCredit = eligibleForCredit && (creditAvailable > 0 || restoreCredit);
  const explicitCreditChoice = creditChoice?.userId === activeUserId && creditChoice.storeSlug === storeSlug
    ? creditChoice.requested : undefined;
  const useCredit = explicitCreditChoice ?? restoreCredit;

  useEffect(() => {
    if (!pendingCreditForUser || !deliveryAddress) return;
    let current = true;
    payloadKeyWithAddress(cartKey, deliveryAddress).then(key => {
      if (current) setAddressedPayload({ cartKey, address: deliveryAddress, key });
    }).catch(() => { /* Submission still reports any fingerprint failure. */ });
    return () => { current = false; };
  }, [pendingCreditForUser, cartKey, deliveryAddress]);

  // A signed-in guest is not asked what the account already knows: her name, and the way to reach her
  // (email for a reply on the website, her saved number for WhatsApp). Both stay editable.
  const accountContact = channel === 'website' ? account?.email ?? '' : account?.phone ?? '';
  useEffect(() => {
    if (!account) return;
    setDetails(previous => (previous.name.trim() && previous.contact.trim() ? previous : {
      ...previous,
      name: previous.name.trim() ? previous.name : account.name ?? '',
      contact: previous.contact.trim() ? previous.contact : accountContact,
    }));
  }, [account, accountContact]);

  // Reopening before the closing fade ends reuses this component. Show
  // completed orders in Recent requests, just as a fresh mount would.
  useLayoutEffect(() => {
    if (isOpen) setPlacedOrder(null);
    else setShowQr(false);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) setRecentRequests(readRecentOrderRequests(storeSlug, undefined, activeUserId));
  }, [isOpen, storeSlug, activeUserId]);

  useEffect(() => {
    const { address: _privateAddress, dropoff: _privateDropoff, ...savedDetails } = details;
    // A choice the cake forced is not the buyer's own, so it is never remembered.
    if (twoPlace.goes) savedDetails.delivery = entered.delivery;
    try {
      if (Object.entries(savedDetails).some(([key, value]) => key !== 'delivery' && value.trim())) localStorage.setItem(detailKey, JSON.stringify(savedDetails));
      else localStorage.removeItem(detailKey);
    } catch { /* Storage is optional: it must never block an order. */ }
  }, [details, detailKey, twoPlace.goes, entered.delivery]);

  useEffect(() => {
    if (!undoItem || undoFocused || isPersisting) return;
    const timeout = setTimeout(() => setUndoItem(null), 10000);
    return () => clearTimeout(timeout);
  }, [undoItem, undoFocused, isPersisting]);

  useEffect(() => {
    if (!isOpen) return;
    const current = document.activeElement;
    if (checkoutError && !isPersisting && (current === document.body || current === titleRef.current)) {
      submitRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen, checkoutError, isPersisting]);

  useEffect(() => {
    // A newly added basket is independent of the receipt currently on screen.
    if (placedOrder && cart.length > 0) setPlacedOrder(null);
  }, [cart, placedOrder]);

  const showingReceipt = !!placedOrder;
  useEffect(() => {
    if (!isOpen) return;
    if (showingReceipt && scrollRef.current) scrollRef.current.scrollTop = 0;
    // The panel receives focus before this lazy content is necessarily ready.
    // Leave anyone who already started editing where they are.
    const frame = requestAnimationFrame(() => {
      if (showingReceipt) titleRef.current?.focus({ preventScroll: true });
      else if (closeRef.current?.closest('[role="dialog"]') === document.activeElement) {
        closeRef.current.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, showingReceipt]);

  // Move once as the validation result is rendered. A later animation frame
  // could focus a different input after the buyer already started correcting it.
  useLayoutEffect(() => {
    if (!focusInvalidOnSubmit.current) return;
    focusInvalidOnSubmit.current = false;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const updateDetail = (field: keyof CheckoutDetails, value: string) => {
    setDetails(previous => ({ ...previous, [field]: value }));
    setErrors(previous => ({ ...previous, [field]: '' }));
    setCheckoutError(null);
  };

  // A change of pack size can remount a row or merge it with another pack.
  // Follow the resulting line, unless the reader already moved elsewhere.
  const focusPack = (item: PublicCartItem, grams: number, focus: CartRowFocus = 'selected') => {
    const key = cartLineKey(item.id, grams);
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const row = formRef.current?.querySelector(`[data-cart-line="${CSS.escape(key)}"]`);
      const selector = {
        selected: 'button[aria-pressed="true"], button[aria-expanded="true"]',
        other: 'button[aria-expanded]',
        firstStep: '.checkout-stepper button:enabled',
        lastStep: '.checkout-stepper button:enabled:last-of-type',
      }[focus];
      (row?.querySelector<HTMLElement>(selector) ?? row?.querySelector<HTMLElement>('h3 a'))?.focus();
    });
  };

  const removeItem = (lineKey: string, byKeyboard: boolean) => {
    setUndoItem(cart.find(item => lineKeyOf(item) === lineKey) || null);
    onRemoveItem(lineKey);
    if (byKeyboard) requestAnimationFrame(() => {
      if (document.activeElement === document.body) undoRef.current?.focus();
    });
  };

  const submitOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving.current || placedOrder || elsewhere) return;
    if (unavailable) { setCheckoutError(twoPlace.problem ?? (paymentUnavailable ? 'This seller cannot accept payment right now.' : 'We could not check the shop. Please retry.')); return; }
    if (baliMethod && !Number.isSafeInteger(baliSubtotal)) {
      const refreshed = await refreshRates();
      setCheckoutError(rateToUsd(refreshed.data ?? [], 'IDR')
        ? 'Review the rupiah total before sending your request.' : 'The rupiah price is unavailable. Try again shortly.');
      return;
    }
    const nextErrors = validateCheckoutDetails(details, channel, isBaliStore);
    const requestWhatsApp = channel === 'whatsapp' && whatsappConsent;
    if (channel === 'whatsapp' && internationalWhatsAppNumber(details.contact)?.slice(1) === whatsappNumber?.replace(/\D/g, '')) nextErrors.contact = 'Enter your own WhatsApp number, rather than the store’s number.';
    const emailError = channel === 'whatsapp' ? updateEmailError(whatsappConsent, updateEmail) : null;
    if (emailError) nextErrors.updateEmail = emailError;
    const hasErrors = Object.keys(nextErrors).length > 0;
    focusInvalidOnSubmit.current = hasErrors;
    setErrors(nextErrors);
    if (hasErrors) return;
    const validation = validateStoreCart(cart);
    if (!validation.ok || validation.storeSlug !== storeSlug) { setCheckoutError('Please review your basket. Each request must contain items from one shop.'); return; }

    const isCurrentBasket = () => {
      const state = useAppStore.getState();
      return state.activeUserId === activeUserId && state.publicCart === cart &&
        (getTokenClaims()?.sub ?? null) === activeUserId;
    };
    let prior: PendingOrder | null = null;
    let pending: PendingOrder | null = null;
    saving.current = true;
    // Move focus before disabling the form. WebKit can drop it to the
    // document after a disabled control's effects have already run.
    titleRef.current?.focus({ preventScroll: true });
    setIsPersisting(true);
    setCheckoutError(null);
    try {
      const payloadKey = await payloadKeyWithAddress(cartKey, deliveryAddress);
      if (!isCurrentBasket()) return;
      if (pendingOrder && (activeUserId || pendingOrder.payloadKey === payloadKey || matchesPendingGuestBuyer(pendingOrder.payloadKey, cartKey))) {
        prior = pendingOrder;
      }
      const sameRequest = prior?.payloadKey === payloadKey;
      const priorCredit = sameRequest && prior?.creditUserId === activeUserId;
      const wantsCredit = (explicitCreditChoice ?? priorCredit) && (creditAvailable > 0 || priorCredit);
      const creditUserId = eligibleForCredit && activeUserId && wantsCredit ? activeUserId : undefined;
      // The same checkout keeps both its order identity and the buyer's choice.
      const updateEmailAddress = channel === 'whatsapp' ? updateEmailForRequest(whatsappConsent, updateEmail) : undefined;
      const identity: PendingOrder = {
        ref: prior?.ref ?? createHumanOrderRef(),
        trackingToken: prior?.trackingToken ?? createTrackingToken(),
        payloadKey,
        creditUserId,
        updates: channel === 'whatsapp' ? { whatsappConsent, updateEmail: updateEmailAddress ?? '' } : undefined,
      };
      // Reuse the token when editing an attempt whose response may have been lost.
      // A later conflict cannot identify which previous version requested credit.
      pending = {
        ...identity,
        creditChoiceUncertain: prior && !prior.rejected
          ? prior.creditChoiceUncertain || prior.creditUserId !== creditUserId : undefined,
      };
      setPendingAttempt({ key: pendingKey, value: pending });
      try { sessionStorage.setItem(pendingKey, JSON.stringify(pending)); } catch { /* Keep the identity in memory for retry. */ }
      const via = currentOrderVia();
      const result = await api.inquiries.create({
        tracking_token: identity.trackingToken,
        ref_number: identity.ref,
        store_slug: storeSlug,
        customer_name: details.name.trim(),
        customer_contact: contact,
        whatsapp_confirmation_consent: requestWhatsApp,
        update_email: updateEmailAddress,
        ...destination,
        expected_subtotal_idr: baliSubtotal,
        notes: details.notes.trim() || undefined,
        items_json: JSON.stringify(cart),
        total_estimate_usd: subtotal,
        currency: orderCurrency,
        source: 'website',
        via,
      }, activeUserId);
      const trackingUrl = `${window.location.origin}/order/${result.tracking_token}`;
      const savedItems: PublicCartItem[] = result.invoice_items
        ? receiptItems(cart, result.invoice_items).map(item => ({ ...item, storeSlug, storeName }))
        : [...cart];
      const savedSubtotal = result.total_estimate_usd ?? savedItems.reduce((sum, item) => sum + item.totalPrice, 0);
      const savedMethod = result.bali?.method ?? baliMethod;
      const shipping = savedMethod ? undefined : result.shipping_checkout ?? result.shipping_quote;
      const total = shipping ? savedSubtotal + shipping.shipping_usd : savedSubtotal;
      // A replay may already have a reservation, including an older tea-only order.
      const paymentDeadline = savedMethod ? undefined : result.checkout_payment_deadline ?? result.shipping_checkout?.payment_deadline ?? result.pickup_payment_deadline;
      // A completed, cancelled or expired order is neither a new request nor a fresh hold.
      const checkExistingOrder = savedMethod ? result.bali?.state !== 'requested'
        : result.idempotent === true && quoteBeforePayment && !paymentDeadline && !result.shipping_quote_requested;
      // The catalogue rounds up to whole dollars. A saved shipping charge can include cents.
      const receiptTotal = (usd: number) => quoteBeforePayment && shipping && !Number.isInteger(usd)
        ? formatOrderAmount(usd, orderCurrency, rates) : formatTotal(usd);
      // An order replay can be the first chance to submit the credit choice.
      // The credit route independently returns the same request for this invoice key.
      const credit = creditUserId && !savedMethod ? {
        userId: creditUserId,
        invoiceId: result.invoice_id,
        request: result.invoice_id ? await requestCheckoutCredit(result.invoice_id, creditUserId) : undefined,
      } : undefined;
      // Keep a location pin out of URLs. The private page holds the actual
      // order and the shop's reply, including when updates are switched off.
      const orderMessage = savedMethod
        ? `Hi, I’d like to discuss ${savedMethod === 'gosend' ? 'GoSend in Bali' : 'pickup in Ubud'} for order ${result.ref_number}.\n${trackingUrl}`
        : buildOrderMessage({
          type: 'inquiry', ref: result.ref_number, invoiceNumber: result.invoice_number, trackingUrl,
          customerName: details.name.trim(), customerContact: contact, customerLocation: location,
          notes: details.notes.trim(), currency: orderCurrency,
          items: savedItems.map(item => ({ name: item.name, variant: item.variant && !sameTeaName(item.variant, item.name) ? item.variant : undefined, quantity: item.packGrams ?? item.quantityGrams, packs: item.packs ?? 1, unit: item.category === 'tea' ? 'g' : ' pcs', price: formatTotal(item.totalPrice / (item.packs ?? 1)), total: formatTotal(item.totalPrice) })),
          subtotal: receiptTotal(savedSubtotal), total: receiptTotal(total),
          shipping: quoteBeforePayment && shipping ? receiptTotal(shipping.shipping_usd) : undefined,
        });
      const request: RecentOrderRequest = { trackingToken: result.tracking_token, reference: result.ref_number, storeSlug, createdAt: new Date().toISOString() };
      const remembered = rememberRecentOrderRequest(request, undefined, activeUserId);
      clearPendingOrder(pendingKey, activeUserId, identity.trackingToken);
      if (!isCurrentBasket()) return;
      if (via && currentOrderVia() === via) forgetOrderVia();
      setEditedUpdates(null);
      setPlacedOrder({
        request, storeName, whatsappNumber: channels.whatsapp ? whatsappNumber : undefined,
        items: savedItems, total: savedMethod ? formatRupiah(result.bali?.subtotal_idr ?? NaN) : receiptTotal(total),
        message: orderMessage, remembered, invoiceNumber: result.invoice_number,
        paymentDeadline, checkExistingOrder, quoteBeforePayment: quoteBeforePayment && !checkExistingOrder && !paymentDeadline && !shipping,
        shippingQuoteRequested: result.shipping_quote_requested, shippingTotal: shipping ? receiptTotal(shipping.shipping_usd) : undefined,
        baliMethod: savedMethod, baliRate: result.bali?.rate, viaWhatsApp: channel !== 'website', credit,
      });
      setPendingAttempt({ key: pendingKey, value: null });
      setCreditChoice(null);
      setRecentRequests(readRecentOrderRequests(storeSlug, undefined, activeUserId));
      setUndoItem(null);
      clearPublicCart();
      try { sessionStorage.removeItem('teajia_cartState'); } catch { /* Best effort. */ }
    } catch (error) {
      if (!isCurrentBasket()) return;
      if (baliMethod && error instanceof ApiError && error.status === 409 && error.data?.code === 'bali_price_changed') {
        await Promise.all([refreshRates(), queryClient.invalidateQueries({ queryKey: ['products', 'public'] })]);
        if (isCurrentBasket()) setCheckoutError(error.message);
        return;
      }
      if (prior && error instanceof ApiError && error.status === 409 && error.message === 'Tracking token conflict') {
        try {
          const saved = await api.inquiries.getByTrackingToken(prior.trackingToken);
          if (!isCurrentBasket()) return;
          if (saved) {
            const invoiceId = saved.order?.invoice_id ?? saved.invoice_id;
            if (invoiceId && !baliMethod && !saved.order?.bali && !quoteBeforePayment && !saved.order?.quote_before_payment && activeUserId && prior.creditUserId === activeUserId && !prior.rejected && !prior.creditChoiceUncertain && explicitCreditChoice !== false) {
              await requestCheckoutCredit(invoiceId, activeUserId);
              if (!isCurrentBasket()) return;
            }
            const request = { trackingToken: prior.trackingToken, reference: saved.ref_number, storeSlug, createdAt: saved.created_at };
            rememberRecentOrderRequest(request, undefined, activeUserId);
            clearPendingOrder(pendingKey, activeUserId, prior.trackingToken);
            setPendingAttempt({ key: pendingKey, value: null });
            onClose?.();
            navigate(recentOrderRequestPath(request));
            return;
          }
        } catch {
          if (isCurrentBasket()) setCheckoutError('We could not check your earlier request. Please retry.');
          return;
        }
      }
      if (pending && (!prior || prior.rejected) && error instanceof ApiError && [400, 401, 403, 404, 422, 429].includes(error.status)) {
        const rejected = { ...pending, rejected: true };
        setPendingAttempt({ key: pendingKey, value: rejected });
        try { sessionStorage.setItem(pendingKey, JSON.stringify(rejected)); } catch { /* Keep the identity in memory for retry. */ }
      }
      setCheckoutError(error instanceof Error ? error.message : 'We could not save your request. Your basket is still here. Please retry.');
    } finally {
      saving.current = false;
      setIsPersisting(false);
    }
  };

  const receiptCredit = placedOrder?.credit?.userId === activeUserId ? placedOrder?.credit : undefined;
  const creditAmount = receiptCredit?.request && formatCredit(receiptCredit.request.amount, receiptCredit.request.currency);
  const receiptMessage = (placedOrder?.message ?? '') + (receiptCredit?.request?.status === 'declined' ? ''
    : creditAmount ? `\n\nI asked to use ${creditAmount} of my tea credit on this order.`
      : receiptCredit ? '\n\nI would like to use my tea credit on this order.' : '');

  const retryCredit = async () => {
    if (isRetryingCredit || !receiptCredit?.invoiceId) return;
    const { invoiceId, userId } = receiptCredit;
    setIsRetryingCredit(true);
    try {
      const request = await requestCheckoutCredit(invoiceId, userId);
      if (request) setPlacedOrder(order => order?.credit?.invoiceId === invoiceId
        ? { ...order, credit: { userId, invoiceId, request } } : order);
    } finally {
      setIsRetryingCredit(false);
    }
  };

  const copyReceipt = async () => {
    if (!placedOrder) return;
    try { await navigator.clipboard.writeText(receiptMessage); setCopyStatus('Order details and tracking link copied.'); }
    catch { setCopyStatus('Could not copy. Open your order-status page and bookmark it instead.'); }
  };

  const field = (key: 'name' | 'contact' | 'location' | 'country' | 'state' | 'postcode' | 'address' | 'dropoff', label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <div className="space-y-1">
      <label className="block font-body text-ui-13 text-tea-text-sec" htmlFor={`checkout-${key}`}>{label}</label>
      <input id={`checkout-${key}`} name={key} value={details[key]} onChange={event => updateDetail(key, event.target.value)} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `checkout-${key}-error` : hint ? `checkout-${key}-hint` : undefined} className="checkout-input" {...props} />
      {hint && <p id={`checkout-${key}-hint`} className="font-body text-ui-13 text-tea-text-sec">{hint}</p>}
      {errors[key] && <p id={`checkout-${key}-error`} role="alert" className="font-body text-ui-14 text-tea-error">{errors[key]}</p>}
    </div>
  );

  return <>
    {/* One row: close on the left (the panel rule), the name, the currency.
        The close used to sit on a row of its own above this one. */}
    <div className="flex items-center gap-2 pl-2 pr-4 min-h-[52px] shrink-0">
      <button ref={closeRef} type="button" onClick={onClose} aria-label="Close cart" className="min-w-tap min-h-tap flex items-center justify-center text-tea-text-sec hover:text-tea-text transition-colors">
        <Icons.Close className="w-5 h-5" />
      </button>
      <h2 ref={titleRef} tabIndex={-1} className="min-w-0 mr-auto font-display text-ui-22 leading-none text-tea-text">{placedOrder ? 'Request received' : 'Your order'}</h2>
      {!placedOrder && !isFixedPackOrder && !baliMethod && <select aria-label="Currency" value={shopPrice.code} onChange={event => setCurrency(event.target.value as Currency)} disabled={isPersisting} className="checkout-currency">
        {shopPrice.currencyCodes.map(code => <option key={code} value={code}>{code}</option>)}
      </select>}
    </div>
    <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto tea-card-scroll px-4 pt-1 pb-6">
      {orders && <div className="mb-5">{orders}</div>}
      {placedOrder ? <section className="space-y-7" aria-label="Order request confirmation">
        {/* The saved order in the cart's own vocabulary: the same tea rows, the
            same figures, the same footer button. It used to switch to plain
            paragraphs and bordered rows, so the moment the order was sent it
            stopped looking like the thing the reader had just built. */}
        <div role="status" className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="min-w-0 break-words font-display text-ui-26 leading-tight text-tea-text">
              {placedOrder.paymentDeadline ? 'Your order is reserved.' : placedOrder.storeName}
            </p>
            {placedOrder.invoiceNumber && <p className="min-w-0 break-words num text-ui-13 text-tea-text-sec">
              {placedOrder.paymentDeadline || placedOrder.checkExistingOrder ? 'Invoice' : 'Order'} {placedOrder.invoiceNumber}
            </p>}
          </div>
          <p className="font-body text-ui-13 leading-relaxed text-tea-text-sec">{receiptNextStep(placedOrder)}</p>
          {receiptCredit && <div aria-live="polite">
            {receiptCredit.request ? <p className="font-body text-ui-13 leading-relaxed text-tea-text-sec">
              {receiptCredit.request.status === 'approved' ? `The shop approved ${creditAmount} of tea credit on this order.`
                : receiptCredit.request.status === 'declined' ? 'The shop declined the tea credit request for this order.'
                  : `You asked to use ${creditAmount} of your tea credit. The shop will look it over and confirm it with you.`}
            </p> : <>
              <p className="font-body text-ui-13 leading-relaxed text-tea-text-sec">We could not confirm your tea credit request. You can ask the shop about it.</p>
              {receiptCredit.invoiceId && <Button type="button" variant="quiet" size="sm" disabled={isRetryingCredit} onClick={() => void retryCredit()}>{isRetryingCredit ? 'Checking your tea credit…' : 'Retry tea credit request'}</Button>}
            </>}
          </div>}
        </div>
        <div className="space-y-4">
          {placedOrder.items.map(item => <div key={lineKeyOf(item)} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0">
              <span className="block font-display text-ui-22 leading-tight text-tea-text">{item.name}</span>
              <span className="num text-ui-13 text-tea-text-sec">{item.category === 'tea' ? `${(item.packs ?? 1) > 1 ? `${item.packs} × ` : ''}${item.packGrams ?? item.quantityGrams}g` : `${item.quantityGrams} pieces`}</span>
            </span>
            <span className="num text-ui-17 text-tea-text shrink-0">{formatTotal(item.totalPrice)}</span>
          </div>)}
          {placedOrder.shippingTotal && <div className="flex items-baseline justify-between gap-3">
            <span className="font-body text-ui-13 text-tea-text-sec">US shipping</span>
            <span className="num text-ui-17 text-tea-text">{placedOrder.shippingTotal}</span>
          </div>}
          <div className="flex items-baseline justify-between gap-3 pt-3 border-t border-tea-border">
            <span className="font-body text-ui-13 text-tea-text-sec">{receiptTotalLabel(placedOrder)}</span>
            <span className="num text-ui-20 text-tea-text">{placedOrder.total}</span>
          </div>
          {!placedOrder.checkExistingOrder && <p className="font-body text-ui-13 text-tea-text-sec">{placedOrder.paymentDeadline
            ? `Pay by ${new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Makassar' }).format(new Date(placedOrder.paymentDeadline))} Bali time to keep your reservation.`
            : baliMethod ? 'Nothing is due now.'
            : placedOrder.quoteBeforePayment ? 'Nothing is due now. You’ll pay once, including shipping.'
            : placedOrder.shippingQuoteRequested ? 'Pay for your tea first. Shipping is quoted and charged separately later.' : placedOrder.shippingTotal ? 'Shipping is quoted. We’ll confirm availability with you before payment.' : 'Shipping is arranged personally. No payment has been taken.'}</p>}
        </div>
        {receiptWhatsApp && placedOrder.viaWhatsApp && !placedOrder.paymentDeadline && <section className="space-y-2" aria-label="Discuss your saved order">
          <h3 className={`${T.h3} text-tea-text`}>On WhatsApp</h3>
          <p className="font-body text-ui-13 leading-relaxed text-tea-text-sec">{baliMethod
            ? 'Open WhatsApp and tap Send to share your order link with the shop.'
            : 'We’ll write to your number. To start sooner, open WhatsApp with the button below and tap Send. The message carries your order and its link; nothing is sent until you tap Send.'}</p>
          <button type="button" className="checkout-text-action text-ui-13 [@media(pointer:coarse)]:!hidden" onClick={() => setShowQr(true)} aria-haspopup="dialog">Scan with your phone</button>
          <div onKeyDown={event => {
            // Escape belongs to the code dialog, leaving the receipt open.
            if (event.key === 'Escape') { event.stopPropagation(); setShowQr(false); }
          }}>
            <Modal isOpen={isOpen && showQr} onClose={() => setShowQr(false)} title="Open WhatsApp">
              <div className="p-5 flex flex-col items-center gap-3">
                <QRCodeSVG value={buildWhatsAppUrl(receiptWhatsApp, `Hi, I would like to discuss invoice ${placedOrder.invoiceNumber || placedOrder.request.reference}. Order ${placedOrder.request.reference}. Details: ${window.location.origin}${recentOrderRequestPath(placedOrder.request)}`)} size={176} includeMargin bgColor="#ffffff" fgColor="#000000" aria-label="Scan to open WhatsApp with this invoice link" />
                <p className="font-body text-ui-13 text-tea-text-sec">Scan with your phone, then tap Send. Keep this code private.</p>
              </div>
            </Modal>
          </div>
        </section>}
        <section className="space-y-2" aria-label="Your order page">
          <h3>
            <a className="checkout-text-action max-w-full flex-wrap gap-x-3 text-ui-15 text-tea-text" href={recentOrderRequestPath(placedOrder.request)} onClick={onClose}>
              <span>View order status</span>
              <span className="min-w-0 break-words num text-ui-13 text-tea-text-sec">{placedOrder.request.reference}</span>
            </a>
          </h3>
          <p className="font-body text-ui-13 leading-relaxed text-tea-text-sec">Keep your private order-status link. {placedOrder.remembered ? 'Find it in this browser’s cart under Recent requests.' : 'This browser could not save it, so bookmark the page.'}</p>
          <button type="button" onClick={copyReceipt} className="checkout-text-action text-ui-13">{baliMethod ? 'Copy order reference and link' : 'Copy order details and link'}</button>
          {copyStatus && <p role="status" className="font-body text-ui-13 text-tea-text-sec">{copyStatus}</p>}
        </section>
      </section> : <>
        {undoItem && <div className="flex flex-wrap items-baseline justify-between gap-x-3 mb-2" role="status">
          <span className="min-w-0 break-words font-body text-ui-13 text-tea-text-sec">{undoItem.name} is out of your order.</span>
          <button ref={undoRef} type="button" disabled={isPersisting}
            onFocus={() => setUndoFocused(true)}
            onBlur={() => setUndoFocused(false)}
            onClick={event => {
              onAddItem(undoItem);
              setUndoItem(null);
              setUndoFocused(false);
              if (event.detail === 0) focusPack(undoItem, undoItem.packGrams ?? undoItem.quantityGrams);
            }}
            className="checkout-text-action text-ui-13 text-tea-gold-lt">Put it back</button>
        </div>}
        {cart.length === 0 ? <div className="py-10 space-y-4">
          <p className={`${T.body} text-tea-text`}>Your basket is empty.</p>
          <a href={storeSlug === 'teajia-bali' ? '/shop' : `/store/${encodeURIComponent(storeSlug)}`} onClick={onClose} className="checkout-text-action">Browse the teas</a>
        </div> : <form id="checkout-form" ref={formRef} onSubmit={submitOrder} noValidate>
          <fieldset disabled={isPersisting} className={`min-w-0 ${baliMethod ? 'space-y-3' : 'space-y-5'}`}>
            <legend className="sr-only">Your tea selection and delivery details</legend>
            {isFixedPackOrder && <p className="mb-3 text-ui-13 text-tea-text-sec">Order from {storeName}</p>}
            <div className="space-y-7 !mt-0">{cart.map(item => <CartItemRow
              key={lineKeyOf(item)} item={item} priceChanged={repricedIds.includes(item.id)} stockGrams={catalogue?.find(entry => entry.id === item.id)?.stock_g}
              formatLocalPrice={baliMethod ? formatTotal : undefined}
              onRemove={removeItem} onUpdatePacks={onUpdatePacks} onNavigate={onClose}
              onUpdateQuantity={(key, grams, focus) => {
                onUpdateQuantity(key, grams);
                if (focus) focusPack(item, grams, focus);
              }}
            />)}</div>
            {unavailable && !twoPlace.problem && <div role="status" className={`${T.bodyLight} text-tea-text bg-tea-surface p-3`}>
              <p>{paymentUnavailable ? 'This seller cannot accept payment right now.' : checkoutState === 'loading' ? 'Checking the shop’s ordering details…' : 'We could not check the shop. Your basket is safe.'}</p>
              {checkoutState === 'error' && onRetryStore && <button type="button" onClick={onRetryStore} className="checkout-text-action">Retry shop details</button>}
            </div>}
            <fieldset className="min-w-0 space-y-3">
              <legend className={`${T.h3} text-tea-text`}>Receiving</legend>
              {isBaliStore && <div className={`grid gap-1 ${askElsewhere ? 'grid-cols-2' : 'grid-cols-3'}`}>
                {DELIVERY_TILES.map(([value, main, label]) => {
                  if (value === 'elsewhere' && !askElsewhere) return null;
                  const selected = value === (elsewhere ? 'elsewhere' : details.delivery);
                  const inBali = value === 'bali-gosend' || value === 'bali-pickup';
                  const disabled = (value === 'bali-gosend' && !dryTeaOnly) || (twoPlace.goes === 'ships' && inBali) || (twoPlace.goes === 'bali' && !inBali);
                  return <label key={value} className={deliveryTile(selected)}>
                    <input type="radio" name="delivery" value={value} aria-label={label} disabled={disabled} checked={selected} onChange={() => {
                      setElsewhere(value === 'elsewhere');
                      if (value !== 'elsewhere') updateDetail('delivery', value);
                      setErrors({});
                      setCheckoutError(null);
                    }} className="absolute inset-0 m-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed" />
                    <span className={`font-body text-ui-14 leading-tight ${disabled ? 'text-tea-text-dim' : ''}`}>{!askElsewhere && value === 'bali-gosend' ? 'GoSend' : main}</span>
                  </label>;
                })}
              </div>}
              {isBaliStore && !dryTeaOnly && <p className={`${T.bodyLight} text-tea-text-sec`}>GoSend is for dry tea only. You can pick up teaware in Ubud.</p>}
              {(twoPlace.goes || twoPlace.problem) && <p role="status" className={`${T.bodyLight} text-tea-text-sec`}>{twoPlace.problem ?? (twoPlace.goes === 'ships'
                ? 'Your cake ships on its own from Hong Kong.'
                : 'Your tea comes from the open cake in Bali, so it stays in Bali.')}</p>}
              {elsewhere ? <div className="space-y-3">
                <div className="space-y-1">
                  <label className="block font-body text-ui-13 text-tea-text-sec" htmlFor="checkout-elsewhere-country">Where are you?</label>
                  <input id="checkout-elsewhere-country" value={elsewhereCountry} onChange={event => setElsewhereCountry(event.target.value)} autoComplete="country-name" maxLength={80} placeholder="Country" className="checkout-input" />
                </div>
                <p className="font-body text-ui-13 leading-relaxed text-tea-text-sec">{twoPlace.goes === 'ships' ? 'Ask us on WhatsApp for the shipping cost to you from Hong Kong.' : 'Ask us on WhatsApp if we can send this order to you.'}</p>
              </div> : <>
              {baliMethod === 'gosend' ? <>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 font-body text-ui-13">
                    <label className="text-tea-text-sec" htmlFor="checkout-bali-area">Delivery area</label>
                    <output id="checkout-estimate" htmlFor="checkout-bali-area" aria-label="GoSend estimate" className="num text-ui-15 text-tea-text">
                      {area?.estimateIdr != null && `About ${formatRupiah(area.estimateIdr)}`}
                    </output>
                  </div>
                  <select id="checkout-bali-area" className="checkout-input" value={details.baliArea}
                    onChange={event => updateDetail('baliArea', event.target.value)} required
                    aria-invalid={!!errors.baliArea} aria-describedby={errors.baliArea ? 'checkout-area-error' : 'checkout-estimate'}>
                    <option value="" disabled>Choose your area</option>
                    {GO_SEND_AREAS.map(({ location, name }) => <option key={location} value={location}>{name}</option>)}
                  </select>
                  {errors.baliArea && <p id="checkout-area-error" role="alert" className="font-body text-ui-14 text-tea-error">{errors.baliArea}</p>}
                </div>
                {field('dropoff', 'Bali address or map pin', { autoComplete: 'off', maxLength: 500, placeholder: 'Street address or map link' })}
              </> : baliMethod === 'pickup' ? null : isBaliStore ? <>
                {field('address', 'Street address and apartment', { autoComplete: 'street-address', maxLength: 500 })}
                {field('location', 'City', { autoComplete: 'address-level2' })}
                <div className="grid grid-cols-2 gap-3">
                  {field('state', 'State', { autoComplete: 'address-level1', placeholder: 'California' })}
                  {field('postcode', 'ZIP code', { autoComplete: 'postal-code' })}
                </div>
              </> : <>
                {field('location', isUsDelivery(details) ? 'City and state' : 'Town or city', { autoComplete: 'address-level2' })}
                {field('country', 'Country', { autoComplete: 'country-name' })}
                {field('postcode', isUsDelivery(details) ? 'ZIP code' : 'Postcode (optional)', { autoComplete: 'postal-code' })}
                {field('address', 'Street address (optional)', { autoComplete: 'street-address', maxLength: 500 })}
              </>}
              <p className="font-body text-ui-13 leading-relaxed text-tea-text-sec">{isFixedPackOrder ? 'The seller confirms your order before you pay. Shipping is quoted separately.'
                : baliMethod === 'gosend' ? area?.estimateIdr === null
                  ? 'We’ll check delivery to your address and confirm the total before you pay.'
                  : 'We’ll confirm the GoSend fare and total before you pay.'
                : baliMethod === 'pickup' ? 'Free pickup in Ubud. You can pay in cash when you collect.'
                : quoteBeforePayment ? 'Once we confirm shipping and accept your order, we’ll hold your items for 24 hours. You’ll pay for everything together.'
                : 'Pay for your tea first. Shipping is quoted and charged separately later.'}</p>
              </>}
            </fieldset>
            {!elsewhere && <>
            {channels.whatsapp && <fieldset className="space-y-3 min-w-0">
              <legend className={`${T.h3} text-tea-text`}>How we reply</legend>
              <div className="grid gap-1 grid-cols-2">
                {REPLY_TILES.map(([value, main]) => <label key={value} className={deliveryTile(channel === value)}>
                  <input type="radio" name="reply-channel" value={value} aria-label={main} checked={channel === value} onChange={() => { if (value !== channel) updateDetail('contact', value === 'website' ? account?.email ?? '' : account?.phone ?? ''); setReplyChoice(value); editUpdates({ whatsappConsent: WHATSAPP_UPDATES_DEFAULT }); setErrors({}); }} className="absolute inset-0 m-0 w-full h-full opacity-0 cursor-pointer" />
                  <span className="font-body text-ui-15 leading-tight">{main}</span>
                </label>)}
              </div>
              {!baliMethod && <p className="font-body text-ui-13 leading-relaxed text-tea-text-sec">{channel === 'whatsapp' ? 'We’ll write to you at this number on WhatsApp.' : 'We’ll reply by email. No message app opens.'}</p>}
            </fieldset>}
            {quoteBeforePayment && creditApplies && creditAvailable > 0 && <p className={`${T.bodyLight} text-tea-text-sec`}>
              You have {formatCredit(creditAvailable)} in tea credit. After we accept, request it in Your Table under Tea credit before paying.
            </p>}
            {offerCredit && <label className={checkoutTile(useCredit)}>
              <input type="checkbox" name="use-tea-credit" checked={useCredit} onChange={event => { if (activeUserId) setCreditChoice({ userId: activeUserId, storeSlug, requested: event.target.checked }); }} className="absolute inset-0 m-0 w-full h-full opacity-0 cursor-pointer" />
              <span className="font-body text-ui-15 leading-tight">Use my tea credit on this order</span>{' '}
              <span className="font-body text-ui-12 leading-tight text-tea-text-sec">{restoreCredit ? 'Your choice from the previous attempt is saved.' : `You have ${formatCredit(creditAvailable)}. The shop approves it by hand.`}</span>
            </label>}
            {field('name', 'Your name', { autoComplete: 'name' })}
            {channel === 'website'
              ? field('contact', 'Your email address', {
                  type: 'email', inputMode: 'email', autoComplete: 'email', placeholder: 'you@example.com',
                }, channels.whatsapp ? undefined : 'We’ll reply by email.')
              : <div className="space-y-1">
                  <label className="block font-body text-ui-13 text-tea-text-sec" htmlFor="checkout-contact">Your WhatsApp number</label>
                  <PhoneNumberInput key={baliMethod ? 'bali' : 'postal'} openOn={baliMethod ? BALI_COUNTRY : undefined} id="checkout-contact" value={details.contact} onChange={whole => updateDetail('contact', whole)} label="Your WhatsApp number"
                    invalid={!!errors.contact} describedBy={errors.contact ? 'checkout-contact-error' : undefined} />
                  {errors.contact && <p id="checkout-contact-error" role="alert" className="font-body text-ui-14 text-tea-error">{errors.contact}</p>}
                </div>}
            {channel === 'whatsapp' && contact && <WhatsAppUpdatesConsent storeName={storeName} localOrder={!!baliMethod} quoteBeforePayment={quoteBeforePayment} consent={whatsappConsent} onConsent={whatsappConsent => editUpdates({ whatsappConsent })} email={updateEmail} onEmail={updateEmail => { editUpdates({ updateEmail }); setErrors(previous => ({ ...previous, updateEmail: '' })); }} error={errors.updateEmail} />}
            <div className="space-y-1">
              <label htmlFor="checkout-notes" className="block font-body text-ui-13 text-tea-text-sec">Add a note (optional)</label>
              <textarea id="checkout-notes" aria-label="Order note" value={details.notes} onChange={event => updateDetail('notes', event.target.value)} className="checkout-input block" rows={baliMethod ? 1 : 2} />
            </div>
            </>}
          </fieldset>
        </form>}
        {recentRequests.length > 0 && <section aria-label="Recent requests" className="mt-8 flex flex-wrap items-baseline gap-x-3"><h3 className="font-body text-ui-13 text-tea-text-sec">Recent requests</h3>{recentRequests.map(request => <a key={request.trackingToken} href={recentOrderRequestPath(request)} onClick={onClose} className="checkout-text-action num text-ui-13 break-all">{request.reference}</a>)}</section>}
      </>}
    </div>
    {/* No bottom-bar clearance here: the app hides the bottom bar while the
        cart is open, so reserving its 80px left a band of empty panel under
        the button. The panel itself keeps the safe-area inset. */}
    <div className="bg-tea-surface shrink-0"><div className="px-4 py-3 space-y-2">
      {/* A failed save is said beside the button that was pressed. It used to
          print at the top of the scrolling list, which is off screen by the
          time a reader reaches the button, so pressing it looked like nothing. */}
      {checkoutError && <p role="alert" className="font-body text-ui-13 leading-snug text-tea-text bg-tea-elevated px-3 py-2">{checkoutError}</p>}
      {placedOrder?.paymentDeadline ? <a href={recentOrderRequestPath(placedOrder.request)} onClick={onClose} className="btn-primary btn-primary-lg w-full">View order and pay</a>
        : placedOrder ? receiptWhatsApp && placedOrder.viaWhatsApp && !placedOrder.paymentDeadline
        ? <a className="btn-primary btn-primary-lg w-full whitespace-nowrap btn-words" href={buildWhatsAppUrl(receiptWhatsApp, receiptMessage)} target="_blank" rel="noopener noreferrer">Discuss this order on WhatsApp</a>
        : <Button fullWidth onClick={onClose}>Continue browsing</Button> : cart.length > 0 ? <>
        {baliMethod ? <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span className="font-body text-ui-14 text-tea-text-sec">{baliMethod === 'gosend' ? 'Subtotal' : 'Total'} <span className="num text-ui-15 sm:text-ui-17 text-tea-text">{cartSubtotal}</span></span>
            <span className="font-body text-ui-14 text-tea-text-sec">Due now <span className="num text-ui-15 sm:text-ui-17 text-tea-gold-lt">{formatRupiah(0)}</span></span>
          </div>
          {isPersisting ? <span role="status" className="font-body text-ui-15 text-tea-text">Saving request…</span>
            : <Button ref={submitRef} type="submit" form="checkout-form" fullWidth disabled={unavailable}>
              {baliMethod === 'gosend' ? 'Request a quote' : 'Request pickup'}
            </Button>}
        </div> : <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <div className="flex flex-auto flex-col gap-1">
            <span className="num whitespace-nowrap text-ui-26 leading-none text-tea-text"><span className="sr-only">{dryTeaOnly ? 'Tea subtotal' : 'Tea & teaware subtotal'} </span>{cartSubtotal}</span>
            <span className="font-body text-ui-11 leading-none text-tea-text-sec">{elsewhere ? 'We answer on WhatsApp' : quoteBeforePayment ? 'Subtotal · nothing due now' : 'Shipping charged later'}</span>
          </div>
          {elsewhere && askElsewhere && !twoPlace.problem
            ? <a className="btn-primary btn-words btn-sm grow shrink-0" href={buildWhatsAppUrl(whatsappNumber!, elsewhereMessage)} target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a>
            : isPersisting
            ? <span role="status" className="font-body text-ui-15 text-tea-text">Saving request…</span>
            : <Button ref={submitRef} type="submit" form="checkout-form" size="sm" className="btn-words grow shrink-0" disabled={unavailable}>Place order request</Button>}
        </div>}
      </> : <Button variant="secondary" fullWidth onClick={onClose}>Continue browsing</Button>}
    </div></div>
  </>;
};
