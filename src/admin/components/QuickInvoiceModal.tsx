import React, { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { X, FileDown, Loader2, RotateCcw, Phone, Mail, MessageCircle, AtSign, Send, Lock, Hash, MessagesSquare, ChevronDown, ChevronLeft } from 'lucide-react';
import Fuse from 'fuse.js';
import { markInvoicePaid } from '../../lib/markPaidApi';
import { api, ApiError, AUTH_TOKEN_CHANGED_EVENT, getTokenClaims, isTokenScopedToAccount } from '../../lib/api';
import type { EligibleSalesProduct } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { Currency, InvoiceDisplayItem, Product, ContactChannel, ContactEntry } from '../types';
import { useRates } from '../hooks/useAdminData';
import { formatCurrency, productToInventoryItem } from '../utils';
import { teaAmountTotalUsd } from '../../lib/shopPurchase';
import { enteredNumber } from '../productUpdatePayload';
import { fmtShopPrice } from '../../utils/formatNumber';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { payLinkWhatsAppHref } from './OrderPayLink';
import { Button } from '../../components/shared/Button';
import { parseShortCode } from '../../lib/shortCodes';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useLinkCopy } from '../../hooks/useLinkCopy';
import { ManualCopyLink } from '../../components/shared/ManualCopyLink';
import { useStepParam } from '../../hooks/useStepParam';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { PickPhoto, TeaPickList, type PickAmounts } from '../../components/shared/TeaPickList';
import { pickKeys } from '../../components/shared/TeaPickDialog';
import { useAdminBack } from '../hooks/useAdminBack';
import { wholePieceOf } from '../../lib/teaPricing';
import { useSupplierCards } from './inventory/useSupplierCards';
import { amountWords, invoiceAmountTotal, spreadAmount } from './invoiceLineAmounts';
import { invoicePickTeas } from './invoicePickTeas';
import { startAmount } from '../../components/shared/teaPick';
import { InvoiceLineStrip } from './InvoiceLineStrip';
import { InvoiceWordsLine, InvoiceWordsSays } from './InvoiceWordsLine';
import { OpenInvoiceSheet, loadOpenableInvoices, type OpenableInvoice } from './OpenInvoiceSheet';
import { invoicePrefixOf } from './invoiceWords';
import { nextInvoiceNumber } from '../../lib/invoiceEditApi';
import { discountLinePercent } from '../../../shared/invoiceDiscountLine';
import { isInvoiceProduct } from './inventory/domain';

interface QuickLineItem {
  previousLineId?: string;
  localId: string;
  name: string;
  productId?: string;
  quantity: number;
  unit: 'g' | 'pcs';
  price: number | null;
  /**
   * A tea added from stock: `price` is its rate a gram and the line is priced
   * on the shop's curve, as the cart prices it (Adrian, 2026-11-29). Lines
   * typed by hand or carried over from an old invoice stay amount times price.
   */
  curve?: boolean;
  /** Already on an opened invoice before this visit. */
  saved?: boolean;
}

/** What one line costs, in USD: the shop's curve for a tea from stock, else amount times price. */
function lineTotalUsd(item: QuickLineItem, product: Product | undefined): number | null {
  if (item.price === null) return null;
  if (item.curve && item.unit === 'g' && product) return teaAmountTotalUsd(productToInventoryItem(product), item.price, item.quantity);
  return item.quantity * item.price;
}

interface SavedInvoice {
  invoiceNumber: string;
  share: (() => Promise<void>) | null;
}

const pendingInvoiceKeyName = (accountId: string) => `teajia:pending-invoice-create:${accountId}`;
function readPendingInvoiceKey(accountId: string | null): string | null {
  if (!accountId) return null;
  try { return localStorage.getItem(pendingInvoiceKeyName(accountId)); } catch { return null; }
}
function writePendingInvoiceKey(accountId: string, key: string | null): void {
  try {
    if (key) localStorage.setItem(pendingInvoiceKeyName(accountId), key);
    else localStorage.removeItem(pendingInvoiceKeyName(accountId));
  } catch { /* The in-memory key still protects retries in this tab. */ }
}

function clearPendingInvoiceKey(accountId: string, key: string | null): void {
  if (key && readPendingInvoiceKey(accountId) === key) writePendingInvoiceKey(accountId, null);
}

export type QuickInvoiceEligibilityStatus = 'loading' | 'ready' | 'error';
type LinkedQuickInvoiceItem = Pick<QuickLineItem, 'name' | 'productId' | 'quantity' | 'price'> & Partial<Pick<QuickLineItem,'unit'>>;

export interface EligibleQuickInvoiceSuggestion {
  productId: string;
  name: string;
  unit: 'g' | 'pcs';
  price: number | null;
  product: Product;
  eligibility: EligibleSalesProduct;
  /** "V1T2", or null for a tea with no code (found by name). */
  code: string | null;
  vendorCode: string | null;
  teaNumber: number | null;
  vendorName: string | null;
}

export function buildEligibleQuickInvoiceSuggestions(
  products: Product[],
  eligibleRows: EligibleSalesProduct[],
): EligibleQuickInvoiceSuggestion[] {
  const productsById = new Map(products.map(product => [product.id, product]));
  return eligibleRows.flatMap(eligibility => {
    const product = productsById.get(eligibility.product_id);
    // A Private tea is the owner's own cabinet and never goes on an invoice.
    if (!product || !isInvoiceProduct(product)) return [];
    const physicalUnit = product.type === 'Teaware' ? 'unit' : 'g';
    if ((eligibility.quantity_unit ?? 'g') !== physicalUnit || !Number.isFinite(eligibility.available_quantity) || eligibility.available_quantity < 0) return [];
    const price = product.fixedRetailPriceUSD ?? product.pricePerGramUSD;
    const code = eligibility.short_code ? parseShortCode(eligibility.short_code) : null;
    return [{
      productId: product.id,
      name: product.givenName || product.productName || eligibility.product_name,
      unit: (physicalUnit === 'unit' ? 'pcs' : 'g') as 'pcs' | 'g',
      price: price === null || !Number.isFinite(price) ? null : Math.max(price, eligibility.price_floor ?? 0),
      product,
      eligibility,
      code: code?.tea != null ? eligibility.short_code!.toUpperCase() : null,
      vendorCode: code?.vendor ?? null,
      teaNumber: code?.tea ?? null,
      vendorName: eligibility.vendor_name ?? null,
    }];
  });
}

export const quickInvoicePrefillPrice = (price: number | undefined, product?: Product): number | null =>
  price ?? product?.fixedRetailPriceUSD ?? product?.pricePerGramUSD ?? null;

function requiredInvoicePrice(price: number | null): number {
  if (price === null || !Number.isFinite(price)) throw new Error('Every item needs a valid price.');
  return price;
}

const compactNumber = (value: number) => Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));

export function quickInvoiceStockLabel(row: EligibleSalesProduct): string {
  const owner = row.owner_id ? (row.owner_name || 'Stock owner') : 'House stock';
  const unit = row.quantity_unit === 'unit' ? ' pieces' : 'g';
  const priceUnit = row.quantity_unit === 'unit' ? 'piece' : 'g';
  const floor = row.price_floor == null ? '' : ` · floor $${row.price_floor.toFixed(2)}/${priceUnit}`;
  return `${owner} · ${compactNumber(row.available_quantity)}${unit} available${floor}`;
}

export function validateQuickInvoiceLinkedItems(
  items: LinkedQuickInvoiceItem[],
  status: QuickInvoiceEligibilityStatus,
  eligibleRows: EligibleSalesProduct[],
): string | null {
  const linked = items.filter(item => item.productId);
  if (linked.length === 0) return null;
  if (status === 'loading') return 'Sales inventory is still loading. Retry before saving linked stock.';
  if (status === 'error') return 'Sales inventory could not be verified. Retry before saving linked stock.';

  const eligibleById = new Map(eligibleRows.map(row => [row.product_id, row]));
  for (const item of linked) {
    const row = eligibleById.get(item.productId!);
    if (!row) return `${item.name} is no longer eligible for linked stock. Choose an eligible product or remove the line.`;
    const pieces=row.quantity_unit==='unit';
    if (item.unit && item.unit !== (pieces?'pcs':'g')) return `${item.name} is counted in ${pieces?'pieces':'grams'}. Keep its linked stock unit unchanged.`;
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) return `${item.name} needs a positive quantity.`;
    if (pieces && !Number.isInteger(item.quantity)) return `${item.name} needs a whole number of pieces.`;
    if (item.price === null || !Number.isFinite(item.price) || item.price < 0) return `${item.name} needs a valid price.`;
    if (row.price_floor != null && item.price < row.price_floor) {
      return `${item.name} must be priced at $${row.price_floor.toFixed(2)}/${pieces?'piece':'g'} or above.`;
    }
  }

  const quantities = new Map<string, { name: string; quantity: number }>();
  for (const item of linked) {
    const current = quantities.get(item.productId!) || { name: item.name, quantity: 0 };
    current.quantity += item.quantity;
    quantities.set(item.productId!, current);
  }
  for (const [productId, total] of quantities) {
    const available = eligibleById.get(productId)!.available_quantity;
    if (total.quantity > available) {
      const unit = eligibleById.get(productId)!.quantity_unit === 'unit' ? ' pieces' : 'g';
      return `${total.name} has ${compactNumber(available)}${unit} available; this invoice links ${compactNumber(total.quantity)}${unit}.`;
    }
  }
  return null;
}

const CONTACT_ICONS: Record<ContactChannel, React.ElementType> = {
  phone: Phone, email: Mail, whatsapp: MessageCircle,
  wechat: MessagesSquare, line: Hash, instagram: AtSign,
  telegram: Send, signal: Lock, other: Hash, fax: Phone, facebook: AtSign, website: AtSign,
};

const CONTACT_LABELS: Record<ContactChannel, string> = {
  phone: 'Phone', email: 'Email', whatsapp: 'WA',
  wechat: 'WeChat', line: 'Line', instagram: 'IG',
  telegram: 'TG', signal: 'Signal', other: 'Other', fax: 'Fax', facebook: 'Facebook', website: 'Website',
};

interface QuickInvoiceModalPrefill {
  vendorName?: string;
  customerName?: string;
  currency?: Currency;
  shipping?: number;
  notes?: string;
  items?: Array<{ name: string; quantity?: number; unit?: 'g' | 'pcs'; productId?: string; price?: number }>;
}

interface QuickInvoiceModalProps {
  isOpen: boolean;
  /** Parents using local state also need to close it. A URL-driven draft closes with qi. */
  onClose?: () => void;
  onSuccess: () => void;
  products: Product[];
  showToast: (msg: string, type?: string) => void;
  prefill?: QuickInvoiceModalPrefill;
  /** A sale already made and paid for: saving it also marks it paid. A buyer with an email gets the receipt Mark paid always sends. */
  sale?: boolean;
}

const CURRENCIES: Currency[] = ['USD', 'NT', 'Yuan', 'IDR', 'JPY', 'MYR', 'HKD', 'AUD'];
const GRID_CURRENCIES = [{ id: 'USD', label: 'Dollars' }, { id: 'IDR', label: 'Rupiah' }] as const;

const newItem = (): QuickLineItem => ({
  localId: crypto.randomUUID(),
  name: '',
  quantity: 1,
  unit: 'g',
  price: 0,
});

/** The lines with exactly `amount` of a tea being added. */
function linesWithAmount(lines: QuickLineItem[], productId: string, amount: number): QuickLineItem[] {
  const mine = lines.filter(item => item.productId === productId && !item.saved);
  const spread = spreadAmount(mine.map(item => item.quantity), amount);
  const takes = new Map(mine.map((item, at) => [item.localId, spread[at]]));
  return lines.flatMap(item => {
    const take = takes.get(item.localId);
    return take === undefined ? [item] : take > 0 ? [{ ...item, quantity: take }] : [];
  });
}

/** The price a gram stored on the line, so amount times it is the line's total. */
function curvedPrice(item: QuickLineItem, product: Product | undefined): number {
  const price = requiredInvoicePrice(item.price);
  const total = lineTotalUsd(item, product);
  return item.curve && total !== null && item.quantity > 0 ? total / item.quantity : price;
}

function buildInvoiceCreatePayload(input: {
  customerQuery: string; customerId: string | undefined; currency: Currency;
  shipping: number; notes: string; lineItems: QuickLineItem[];
  productById: ReadonlyMap<string, Product>;
}) {
  return {
    invoice: {
      customer_name: input.customerQuery.trim() || 'Unknown',
      customer_id: input.customerId ?? null,
      display_currency: input.currency,
      shipping_cost_usd: input.shipping,
      status: 'Draft',
      notes: input.notes || null,
    },
    lineItems: input.lineItems.map(item => ({
      product_id: item.productId ?? null,
      custom_name: item.productId ? null : (item.name.trim() || 'Item'),
      quantity: item.quantity,
      quantity_unit: item.unit === 'pcs' ? 'unit' as const : 'g' as const,
      price_at_sale: curvedPrice(item, input.productById.get(item.productId ?? '')),
    })),
  };
}

export const QuickInvoiceModal: React.FC<QuickInvoiceModalProps> = ({
  isOpen, onClose, onSuccess, products, showToast, prefill, sale = false,
}) => {
  const { data: rates = [] } = useRates();
  const activeAccountId = useAppStore(state => state.activeAccountId);
  const activeUserId = useAppStore(state => state.activeUserId);

  const [customers, setCustomers] = useState<any[]>([]);
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerId, setCustomerId] = useState<string | undefined>();
  const [customerInfo, setCustomerInfo] = useState<any | null>(null);
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const customerRef = useRef<HTMLDivElement>(null);

  const [lineItems, setLineItems] = useState<QuickLineItem[]>([newItem()]);
  const [currency, setCurrency] = useState<Currency>('USD');
  const [shipping, setShipping] = useState(0);
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [savedInvoice, setSavedInvoice] = useState<SavedInvoice | null>(null);
  const [creationUnconfirmed, setCreationUnconfirmed] = useState(false);
  const [recoveringCreate, setRecoveringCreate] = useState(false);
  const [recoveryRevision, setRecoveryRevision] = useState(0);
  const [pendingCreateKey, setPendingCreateKey] = useState<string | null>(null);
  const pendingPayloadRef = useRef<ReturnType<typeof buildInvoiceCreatePayload> | null>(null);
  const pendingPdfRef = useRef<{ items: QuickLineItem[]; currency: Currency; shipping: number; notes: string } | null>(null);
  const savedInvoiceRef = useRef<SavedInvoice | null>(null);
  // Kept for a retry, so a sale recovered after a lost answer is still marked paid.
  const saveAsPaidRef = useRef(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [readyToSend, setReadyToSend] = useState<{ number: string; to: string; url: string | null; whatsapp: string | null; totalUsd: number | null; error: string | null } | null>(null);
  const { copy, copiedUrl, manualUrl, reset: resetCopy } = useLinkCopy();
  const draftDialog = useFocusTrap(isOpen && !savedInvoice && !readyToSend, { visibleOnly: true });
  const savedDialog = useFocusTrap(isOpen && !!savedInvoice && !readyToSend, { visibleOnly: true });
  const sendDialog = useFocusTrap(isOpen && !!readyToSend, { visibleOnly: true });
  // The invoice's number: the next one for a new invoice, or the opened invoice's own.
  const [nextNumber, setNextNumber] = useState<string | null>(null);
  const [opened, setOpened] = useState<OpenableInvoice | null>(null);
  const [openingInvoice, setOpeningInvoice] = useState(false);
  const [openLine, setOpenLine] = useState<string | null>(null);
  const [openSheet, setOpenSheet] = useStepParam('invoice_open');
  const [more, setMore] = useStepParam('invoice_more');
  // On a phone the invoice itself is a second page behind Review; a wide screen shows both.
  const [page, setPage] = useStepParam('invoice_page', prefill?.items?.length ? 'review' : 'teas');
  // A save that may not have landed is answered on the invoice, so a phone opens there.
  const reviewing = page === 'review' || creationUnconfirmed;
  const fromTeas = (useLocation().state as { invoiceFromTeas?: boolean } | null)?.invoiceFromTeas === true;
  const stepBack = useAdminBack();
  const supplierCard = useSupplierCards();
  const [, setSearchParams] = useSearchParams();
  const [typedWhatsapp, setTypedWhatsapp] = useState('');
  const [loadingRepeat, setLoadingRepeat] = useState(false);
  const [eligibleProducts, setEligibleProducts] = useState<EligibleSalesProduct[]>([]);
  const [eligibilityStatus, setEligibilityStatus] = useState<QuickInvoiceEligibilityStatus>('loading');
  const [eligibilityAccountId, setEligibilityAccountId] = useState<string | null>(null);
  const [salesValidationError, setSalesValidationError] = useState<string | null>(null);
  const [tokenRevision, setTokenRevision] = useState(0);
  const eligibilityRequestRef = useRef(0);
  const draftViewRevision = useRef(0);

  // A new editor or authenticated scope must ignore completions from the previous view.
  useLayoutEffect(() => () => { draftViewRevision.current += 1; }, [activeAccountId, activeUserId, isOpen]);

  const captureDraftView = () => {
    const view = draftViewRevision.current;
    const userId = getTokenClaims()?.sub ?? null;
    return () => draftViewRevision.current === view
      && useAppStore.getState().activeAccountId === activeAccountId
      && isTokenScopedToAccount(activeAccountId, userId);
  };

  const nameInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const latestAddedItemId = useRef<string | null>(null);

  const tokenScoped = isTokenScopedToAccount(activeAccountId);
  const scopedEligibleProducts = eligibilityAccountId === activeAccountId ? eligibleProducts : [];
  const scopedEligibilityStatus: QuickInvoiceEligibilityStatus = eligibilityAccountId === activeAccountId
    ? eligibilityStatus
    : 'loading';

  const eligibleSuggestions = useMemo(
    () => buildEligibleQuickInvoiceSuggestions(products, scopedEligibleProducts),
    [products, scopedEligibleProducts],
  );
  const verifiedEligibleProducts = useMemo(
    () => eligibleSuggestions.map(suggestion => suggestion.eligibility),
    [eligibleSuggestions],
  );

  const customerFuse = useMemo(() => new Fuse(customers, {
    keys: ['name', 'company'],
    threshold: 0.35,
    ignoreLocation: true,
  }), [customers]);

  const productById = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const suggestionById = useMemo(() => new Map(eligibleSuggestions.map(s => [s.productId, s])), [eligibleSuggestions]);
  const eligibleById = useMemo(
    () => new Map(verifiedEligibleProducts.map(row => [row.product_id, row])),
    [verifiedEligibleProducts],
  );

  const customerSuggestions = useMemo(() => {
    if (!customerQuery.trim()) return customers.slice(0, 8);
    return customerFuse.search(customerQuery).map(r => r.item).slice(0, 8);
  }, [customerQuery, customerFuse, customers]);

  useEffect(() => {
    if (!isOpen) return;
    savedInvoiceRef.current = null;
    setReadyToSend(null);
    resetCopy();
    setSaving(false);
    setSavedInvoice(null);
    setCreationUnconfirmed(false);
    pendingPayloadRef.current = null;
    pendingPdfRef.current = null;
    saveAsPaidRef.current = false;
    setShareError(null);
    // Apply prefill if provided, otherwise reset to defaults
    if (prefill) {
      if (prefill.customerName || prefill.vendorName) setCustomerQuery(prefill.customerName || prefill.vendorName || '');
      if (prefill.items && prefill.items.length > 0) {
        setLineItems(prefill.items.map((item) => {
          const product = item.productId ? products.find(p => p.id === item.productId) : undefined;
          const isTeaware = product?.type === 'Teaware';
          return {
            localId: crypto.randomUUID(),
            name: item.name,
            productId: item.productId,
            quantity: item.quantity ?? (isTeaware ? 1 : 10),
            unit: product ? (isTeaware ? 'pcs' : 'g') : item.unit ?? 'g',
            price: quickInvoicePrefillPrice(item.price, product),
          };
        }));
      } else {
        setLineItems([]);
      }
      setCurrency(prefill.currency ?? 'USD');
      setShipping(prefill.shipping ?? 0);
      setNotes(prefill.notes ?? '');
    } else {
      setLineItems([]);
      setCustomerQuery('');
      setCurrency('USD');
      setShipping(0);
      setNotes('');
    }
    setCustomerId(undefined);
    setCustomerInfo(null);
    setSalesValidationError(null);
    setOpened(null);
    setOpenLine(null);
    setNextNumber(null);
    api.customers.list('customer').then(setCustomers).catch(() => {});
    nextInvoiceNumber().then(found => setNextNumber(found.number)).catch(() => {});
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen || !activeAccountId || !tokenScoped) return;
    const key = readPendingInvoiceKey(activeAccountId);
    setPendingCreateKey(key);
    setRecoveringCreate(Boolean(key));
    if (!key) return;
    let cancelled = false;
    const inDraftView = captureDraftView();
    api.invoices.findCreateRequest(key).then(found => {
      if (cancelled || !inDraftView()) return;
      clearPendingInvoiceKey(activeAccountId, key);
      setPendingCreateKey(null);
      const saved = { invoiceNumber: found.invoice_number, share: null };
      savedInvoiceRef.current = saved;
      setSavedInvoice(saved);
      onSuccess();
      showToast(`Invoice ${found.invoice_number} was saved.`, 'success');
    }).catch(() => {
      if (!cancelled && inDraftView()) setCreationUnconfirmed(true);
    }).finally(() => {
      if (!cancelled && inDraftView()) setRecoveringCreate(false);
    });
    return () => { cancelled = true; };
  }, [isOpen, activeAccountId, activeUserId, tokenScoped, recoveryRevision]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadEligibleProducts = async (accountId: string | null) => {
    const requestId = ++eligibilityRequestRef.current;
    setEligibleProducts([]);
    setEligibilityAccountId(accountId);
    setEligibilityStatus('loading');
    if (!accountId) {
      setEligibilityStatus('error');
      return;
    }
    if (!isTokenScopedToAccount(accountId)) return;
    try {
      const rows = await api.sales.eligibleProducts();
      if (eligibilityRequestRef.current !== requestId
        || useAppStore.getState().activeAccountId !== accountId
        || !isTokenScopedToAccount(accountId)) return;
      setEligibleProducts(rows);
      setEligibilityStatus('ready');
      setSalesValidationError(null);
    } catch (error) {
      if (eligibilityRequestRef.current !== requestId
        || useAppStore.getState().activeAccountId !== accountId
        || !isTokenScopedToAccount(accountId)) return;
      setEligibleProducts([]);
      setEligibilityStatus('error');
    }
  };

  useEffect(() => {
    const handleTokenChange = () => setTokenRevision(revision => revision + 1);
    window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, handleTokenChange);
    return () => window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, handleTokenChange);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadEligibleProducts(activeAccountId);
    return () => { eligibilityRequestRef.current += 1; };
  }, [isOpen, activeAccountId, tokenRevision]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (customerRef.current && !customerRef.current.contains(e.target as Node)) {
        setCustomerPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Auto-focus newly added item name field
  useEffect(() => {
    if (latestAddedItemId.current) {
      const ref = nameInputRefs.current[latestAddedItemId.current];
      if (ref) ref.focus();
      latestAddedItemId.current = null;
    }
  });

  if (!isOpen) return null;

  const subtotal = lineItems.reduce<number | null>((sum, item) => {
    const line = lineTotalUsd(item, productById.get(item.productId ?? ''));
    return sum === null || line === null ? null : sum + line;
  }, 0);
  const total = subtotal === null ? null : subtotal + shipping;

  const updateItem = (localId: string, patch: Partial<QuickLineItem>) => {
    setSalesValidationError(null);
    setLineItems(prev => prev.map(i => i.localId === localId ? { ...i, ...patch } : i));
  };

  const removeItem = (localId: string) => {
        setLineItems(prev => prev.filter(i => i.localId !== localId));
  };

  // The grid and the words line put a whole line on at once; the same tea at
  // the same price grows its line rather than starting another.
  const addFromField = (suggestion: EligibleQuickInvoiceSuggestion, quantity?: number) => {
    const left = suggestion.eligibility.available_quantity;
    const amount = quantity ?? startAmount({ unit: suggestion.unit, left });
    setSalesValidationError(null);
    setLineItems(prev => {
      const same = prev.find(item => item.productId === suggestion.productId && item.price === suggestion.price && item.curve && !item.saved);
      if (same) return prev.map(item => item === same ? { ...item, quantity: item.quantity + amount } : item);
      return [...prev, {
        localId: crypto.randomUUID(), name: suggestion.name, productId: suggestion.productId,
        unit: suggestion.unit, price: suggestion.price, quantity: amount, curve: true,
      }];
    });
  };
  const addByHand = (name: string, quantity = 1, price: number | null = null) => {
    const item: QuickLineItem = { ...newItem(), name, unit: 'pcs', quantity, price };
    if (!name) { latestAddedItemId.current = item.localId; setOpenLine(item.localId); }
    setLineItems(prev => [...prev, item]);
  };
  // What the list shows and changes is what is being added now; a line already
  // saved on an opened invoice is changed on the invoice itself.
  const amountOn = (productId: string) => lineItems.reduce((sum, item) => item.productId === productId && !item.saved ? sum + item.quantity : sum, 0);
  const setAmountOn = (productId: string, amount: number) => {
    const suggestion = suggestionById.get(productId);
    if (!suggestion) return;
    if (!lineItems.some(item => item.productId === productId && !item.saved)) { if (amount > 0) addFromField(suggestion, amount); return; }
    setSalesValidationError(null);
    setLineItems(prev => linesWithAmount(prev, productId, amount));
  };

  // Opening an unpaid invoice by its number: its lines come in as they are,
  // and what is added now goes onto it, keeping its number and its pay link.
  const openInvoice = async (invoice: OpenableInvoice) => {
    setOpeningInvoice(true);
    try {
      const rows = await api.invoices.getItems(invoice.id) as any[];
      setOpened(invoice);
      setCustomerQuery(invoice.customer_name);
      setCustomerId(invoice.customer_id ?? undefined);
      setCustomerInfo(null);
      if (invoice.display_currency && (CURRENCIES as string[]).includes(invoice.display_currency)) setCurrency(invoice.display_currency as Currency);
      setShipping(invoice.shipping_cost_usd ?? 0);
      setNotes(invoice.notes ?? '');
      setOpenLine(null);
      setSalesValidationError(null);
      setLineItems(rows.filter(row => discountLinePercent(row) === null).map(row => ({
        localId: crypto.randomUUID(),
        previousLineId: row.id,
        name: row.product_id ? (row.given_name || row.product_name || row.custom_name || '') : (row.custom_name || ''),
        productId: row.product_id ?? undefined,
        quantity: Number(row.quantity),
        unit: row.quantity_unit === 'unit' ? 'pcs' as const : 'g' as const,
        price: row.price_at_sale == null ? null : Number(row.price_at_sale),
        saved: true,
      })));
    } catch {
      showToast(`Invoice ${invoice.invoice_number} could not be opened`, 'error');
    } finally {
      setOpeningInvoice(false);
    }
  };
  const openInvoiceByNumber = async (number: string) => {
    try {
      const found = (await loadOpenableInvoices()).find(invoice => invoice.invoice_number.toUpperCase() === number.toUpperCase());
      if (found) await openInvoice(found);
      else showToast(`${number} is not an unpaid invoice that can be added to`, 'error');
    } catch {
      showToast('The invoices could not load', 'error');
    }
  };
  const startNew = () => {
    setOpened(null);
    setLineItems([]);
    setCustomerQuery('');
    setCustomerId(undefined);
    setCustomerInfo(null);
    setShipping(0);
    setNotes('');
    setOpenLine(null);
  };
  // Closing the sheet takes its places out of the address too.
  const close = () => {
    draftViewRevision.current += 1;
    setSearchParams(current => {
      const out = new URLSearchParams(current);
      [...pickKeys('invoice'), 'qi', 'invoice_page', 'invoice_open', 'invoice_more'].forEach(key => out.delete(key));
      return out;
    // history: refine
    }, { replace: true });
    onClose?.();
  };

  const onDialogKey = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing || openSheet === '1') return;
    event.stopPropagation();
    if (customerPickerOpen && customerSuggestions.length && customerRef.current?.contains(event.target as Node)) {
      setCustomerPickerOpen(false);
      return;
    }
    if (!saving && !recoveringCreate && !openingInvoice) close();
  };

  const pickCustomer = (customer: any) => {
    setCustomerQuery(customer.name);
    setCustomerId(customer.id);
    setCustomerInfo({
      ...customer,
      contacts: typeof customer.contacts === 'string'
        ? (() => { try { return JSON.parse(customer.contacts || '[]'); } catch { return []; } })()
        : (customer.contacts || []),
    });
    if (customer.preferredCurrency && customer.preferredCurrency !== 'UNK') {
      setCurrency(customer.preferredCurrency as Currency);
    }
    setCustomerPickerOpen(false);
  };

  const handleRepeatLastOrder = async () => {
    if (!customerId) return;
    setLoadingRepeat(true);
    try {
      const invoices = await api.invoices.list(50) as any[];
      const lastInvoice = invoices.find(inv => inv.customer_id === customerId && !inv.deleted_at);
      if (!lastInvoice) {
        showToast('No previous orders found for this customer', 'error');
        return;
      }
      const items = await api.invoices.getItems(lastInvoice.id) as any[];
      if (!items.length) {
        showToast('Previous order has no items', 'error');
        return;
      }
      const mapped: QuickLineItem[] = items.map((item: any) => {
        const product = item.product_id ? products.find(p => p.id === item.product_id) : undefined;
        const name = item.product_id
          ? (item.given_name || item.product_name || item.custom_name || '')
          : (item.custom_name || '');
        const unit: 'g' | 'pcs' = item.quantity_unit === 'unit' ? 'pcs' : item.quantity_unit === 'g' ? 'g' : product?.type === 'Teaware' ? 'pcs' : 'g';
        return {
          localId: crypto.randomUUID(),
          name,
          productId: item.product_id ?? undefined,
          quantity: item.quantity,
          unit,
          price: item.price_at_sale,
        };
      });
      setLineItems(mapped);
      showToast(`Copied ${mapped.length} item${mapped.length !== 1 ? 's' : ''} from previous order`, 'success');
    } catch {
      showToast('Could not load previous order', 'error');
    } finally {
      setLoadingRepeat(false);
    }
  };

  const buildPayload = () => buildInvoiceCreatePayload({ customerQuery, customerId, currency, shipping, notes, lineItems, productById });

  // Adding to an opened invoice: every line goes back in one replace, so the
  // invoice keeps its number and its pay link, and the edit lands on its timeline.
  const saveToOpened = async (thenSend: boolean, sendTab: Window | null) => {
    if (!opened || saving) return;
    if (lineItems.some(item => !item.name.trim())) { sendTab?.close(); showToast('All items need a name', 'error'); return; }
    if (lineItems.some(item => !Number.isFinite(item.quantity) || item.quantity <= 0 || item.price === null || !Number.isFinite(item.price) || item.price < 0)) {
      sendTab?.close(); showToast('Enter a positive quantity and a valid price for each item.', 'error'); return;
    }
    const linkedValidation = validateQuickInvoiceLinkedItems(lineItems.filter(item => !item.saved), scopedEligibilityStatus, verifiedEligibleProducts);
    if (linkedValidation) { sendTab?.close(); setSalesValidationError(linkedValidation); showToast(linkedValidation, 'error'); return; }
    const inDraftView = captureDraftView();
    if (!inDraftView()) { sendTab?.close(); return; }
    setSaving(true);
    try {
      const payload = buildPayload();
      await api.invoices.updateItems(opened.id, {
        lineItems: payload.lineItems.map((line, index) => ({
          ...line, previous_line_id: lineItems[index].previousLineId,
        })),
        ...(opened.quote_before_payment ? {} : { shipping_cost_usd: shipping }), notes,
        ...(customerQuery.trim() && customerQuery.trim() !== opened.customer_name ? { customer_name: customerQuery.trim() } : {}),
      });
      if (!inDraftView()) { sendTab?.close(); return; }
      onSuccess();
      if (opened.quote_before_payment) {
        sendTab?.close();
        showToast(`Draft ${opened.invoice_number} updated. Review shipping in Orders.`, 'success');
        close();
        return;
      }
      const share = await api.invoices.mintPayLink(opened.id).catch(() => null);
      if (!inDraftView()) { sendTab?.close(); return; }
      if (thenSend && share) {
        const href = `https://wa.me/${(share.customer_whatsapp || typedWhatsapp || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(invoiceMessage(share.url))}`;
        if (sendTab) sendTab.location.href = href; else window.location.href = href;
        close();
        return;
      }
      sendTab?.close();
      showToast(`Invoice ${opened.invoice_number} saved.`, 'success');
      setReadyToSend({ number: opened.invoice_number, to: customerQuery.trim() || opened.customer_name, url: share?.url ?? null, whatsapp: share?.customer_whatsapp ?? null, totalUsd: total, error: share ? null : 'The pay link could not be made.' });
    } catch (err) {
      sendTab?.close();
      if (inDraftView()) showToast(`Invoice ${opened.invoice_number} could not be saved: ${err instanceof Error ? err.message : 'unknown error'}`, 'error');
    } finally {
      if (inDraftView()) setSaving(false);
    }
  };

  const handleSave = async (withPdf = false, thenSend = false, sendTab: Window | null = null) => {
    if (opened) return saveToOpened(thenSend, sendTab);
    if (saving || recoveringCreate || savedInvoiceRef.current) return;
    const retry = creationUnconfirmed && pendingPayloadRef.current && pendingCreateKey;
    if (creationUnconfirmed && !retry) return;
    if (!retry && !customerQuery.trim()) {
      showToast('Add a customer name', 'error');
      return;
    }
    if (!retry && lineItems.length === 0) {
      showToast('Add a tea first', 'error');
      return;
    }
    if (!retry && lineItems.some(i => !i.name.trim())) {
      showToast('All items need a name', 'error');
      return;
    }
    if (!retry && lineItems.some(item=>!Number.isFinite(item.quantity)||item.quantity<=0||item.price===null||!Number.isFinite(item.price)||item.price<0)) {
      showToast('Enter a positive quantity and a valid price for each item.', 'error'); return;
    }
    const linkedValidation = retry ? null : validateQuickInvoiceLinkedItems(lineItems, scopedEligibilityStatus, verifiedEligibleProducts);
    if (linkedValidation) {
      setSalesValidationError(linkedValidation);
      showToast(linkedValidation, 'error');
      return;
    }
    const inDraftView = captureDraftView();
    if (!activeAccountId || !inDraftView()) { sendTab?.close(); return; }
    const payload = retry ? pendingPayloadRef.current! : buildPayload();
    const key = retry ? pendingCreateKey! : crypto.randomUUID();
    pendingPayloadRef.current = payload;
    if (!retry) pendingPdfRef.current = { items: lineItems.map(item => ({ ...item })), currency, shipping, notes };
    setPendingCreateKey(key);
    writePendingInvoiceKey(activeAccountId, key);
    setSaving(true);
    let created: { id?: string; invoice_number: string };
    try {
      created = await api.invoices.create(payload.invoice, payload.lineItems, key);
    } catch (err: any) {
      if (!inDraftView()) { sendTab?.close(); return; }
      const confirmedRefusal = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429;
      if (confirmedRefusal) {
        clearPendingInvoiceKey(activeAccountId, key);
        setPendingCreateKey(null);
        pendingPayloadRef.current = null;
        pendingPdfRef.current = null;
        setCreationUnconfirmed(false);
        showToast(`Invoice creation failed: ${err.message}`, 'error');
      } else {
        setCreationUnconfirmed(true);
        showToast('Invoice save could not be confirmed. Retry the same request to recover it.', 'error');
      }
      setSaving(false);
      return;
    }
    if (!inDraftView()) { sendTab?.close(); return; }
    clearPendingInvoiceKey(activeAccountId, key);
    setPendingCreateKey(null);
    setCreationUnconfirmed(false);

    const pdfSnapshot = pendingPdfRef.current!;
    const pdfItems: InvoiceDisplayItem[] = pdfSnapshot.items.map(li => ({
      productId: li.productId,
      customName: li.productId ? undefined : (li.name.trim() || 'Item'),
      quantity: li.quantity,
      unit: li.unit,
      priceAtSale: curvedPrice(li, productById.get(li.productId ?? '')),
      product: li.productId ? productById.get(li.productId) : undefined,
    }));
    const saved: SavedInvoice = {
      invoiceNumber: created.invoice_number,
      share: () => generatePdf(created.invoice_number, payload.invoice.customer_name, pdfItems, pdfSnapshot, inDraftView),
    };
    savedInvoiceRef.current = saved;
    setSavedInvoice(saved);
    onSuccess();
    if (thenSend) {
      // The pay link is the invoice: mint it and open the chat with the
      // message exactly as the form showed it.
      const to = payload.invoice.customer_name;
      try {
        const share = await api.invoices.mintPayLink(created.id ?? '');
        if (!inDraftView()) { sendTab?.close(); return; }
        const href = `https://wa.me/${(share.customer_whatsapp || typedWhatsapp || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(invoiceMessage(share.url))}`;
        if (sendTab) sendTab.location.href = href; else window.location.href = href;
        setSaving(false);
        close();
      } catch (err) {
        sendTab?.close();
        if (!inDraftView()) return;
        setReadyToSend({ number: created.invoice_number, to, url: null, whatsapp: null, totalUsd: null, error: err instanceof Error ? err.message : 'The pay link could not be made.' });
        setSaving(false);
      }
      return;
    }
    if (saveAsPaidRef.current) {
      saveAsPaidRef.current = false;
      try {
        await markInvoicePaid(created.id ?? '', crypto.randomUUID());
        onSuccess();
        if (inDraftView()) showToast(`Sale ${created.invoice_number} saved and paid.`, 'success');
      } catch {
        if (inDraftView()) showToast(`${created.invoice_number} is saved, but not marked paid yet. Mark it paid in Sales.`, 'error');
      }
      if (!inDraftView()) return;
    } else showToast(`Invoice ${created.invoice_number} created.`, 'success');
    if (!withPdf) {
      setSaving(false);
      close();
      return;
    }
    try {
      await saved.share?.();
      if (inDraftView()) close();
    } catch (err: any) {
      if (!inDraftView()) return;
      const message = err?.name === 'AbortError'
        ? 'Sharing was cancelled.'
        : `PDF or sharing failed: ${err?.message || 'Unknown error'}`;
      setShareError(message);
      showToast(`Invoice ${created.invoice_number} was saved. ${message}`, 'error');
    } finally {
      if (inDraftView()) setSaving(false);
    }
  };

  const retryShare = async () => {
    const saved = savedInvoiceRef.current;
    const inDraftView = captureDraftView();
    if (!saved?.share || saving || !inDraftView()) return;
    setSaving(true);
    setShareError(null);
    try {
      await saved.share();
      if (inDraftView()) close();
    } catch (err: any) {
      if (!inDraftView()) return;
      const message = err?.name === 'AbortError'
        ? 'Sharing was cancelled.'
        : `PDF or sharing failed: ${err?.message || 'Unknown error'}`;
      setShareError(message);
      showToast(`Invoice ${saved.invoiceNumber} was saved. ${message}`, 'error');
    } finally {
      if (inDraftView()) setSaving(false);
    }
  };

  const generatePdf = async (
    invoiceNumber: string, customerName: string, items: InvoiceDisplayItem[],
    snapshot: { currency: Currency; shipping: number; notes: string }, inDraftView: () => boolean,
  ) => {
    const { pdf } = await import('@react-pdf/renderer');
    const { InvoicePdfDocument } = await import('./InvoicePdf');
    const doc = React.createElement(InvoicePdfDocument, {
      invoiceNumber,
      customerName,
      cart: items,
      rates,
      currency: snapshot.currency,
      shipping: snapshot.shipping,
      notes: snapshot.notes || undefined,
    });
    const blob = await pdf(doc as any).toBlob();
    if (!inDraftView()) return;
    const fileName = `teajia-invoice-${invoiceNumber}.pdf`.replace(/\s+/g, '-');
    if (navigator.share && navigator.canShare?.({ files: [new File([blob], fileName, { type: 'application/pdf' })] })) {
      await navigator.share({ files: [new File([blob], fileName, { type: 'application/pdf' })], title: 'Teajia Invoice' });
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fileName; a.click();
      URL.revokeObjectURL(url);
    }
  };

  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const firstNameFor = customerQuery.trim().split(/\s+/)[0] || '';
  const linesSaid = lineItems.filter(item => item.name.trim()).map(item => (item.unit === 'pcs'
    ? `${item.quantity > 1 ? `${item.quantity} × ` : ''}${item.name.trim()}`
    : `${item.quantity} g ${item.name.trim()}`)).join(', ');
  const totalSaid = total === null ? null : formatCurrency(total, currency, rates);
  // Dollars or Rupiah in one tap (Adrian, 2026-12-18); the list's prices follow. The
  // other currencies stay under "Currency, shipping, notes".
  const asRate = (usd: number) => formatCurrency(usd, currency, rates, { rate: true }).replace(/^[A-Z]{3}\s/, '');
  const pickTeas = invoicePickTeas(eligibleSuggestions, supplierCard, asRate);
  const pickAmounts: PickAmounts = {
    on: amountOn,
    set: (tea, amount) => setAmountOn(tea.id, amount),
    price: (tea, amount) => {
      // A tea already being added is priced by its own lines, whose price may have been changed.
      const mine = linesWithAmount(lineItems, tea.id, amount).filter(item => item.productId === tea.id && !item.saved);
      const suggestion = suggestionById.get(tea.id);
      const usd = mine.length
        ? mine.reduce<number | null>((sum, item) => { const line = lineTotalUsd(item, productById.get(tea.id)); return sum === null || line === null ? null : sum + line; }, 0)
        : !suggestion || suggestion.price === null ? null : invoiceAmountTotal(suggestion, suggestion.price, amount);
      if (usd === null) return null;
      // The currency is chosen above the list, so its code is not said on every row.
      return currency === 'USD' ? fmtShopPrice(usd) : formatCurrency(usd, currency, rates).replace(/^[A-Z]{3}\s/, '');
    },
    whole: tea => {
      const product = productById.get(tea.id);
      const grams = wholePieceOf(product?.form, product?.pieceWeightG)?.grams;
      return grams && product?.form ? { grams, word: product.form.toLowerCase() } : undefined;
    },
    note: tea => {
      const saved = lineItems.reduce((sum, item) => item.productId === tea.id && item.saved ? sum + item.quantity : sum, 0);
      return saved > 0 ? `${amountWords(saved, tea.unit)} on it` : null;
    },
  };
  function invoiceMessage(url: string) {
    return `${firstNameFor ? `${firstNameFor}, here` : 'Here'} is your tea${linesSaid ? `: ${linesSaid}` : ''}.${totalSaid ? ` ${totalSaid}.` : ''} Pay here: ${url}`;
  }
  const hasWhatsapp = Boolean(customerInfo?.whatsapp);

  if (readyToSend) return (
    <div className="fixed inset-0 z-modal flex items-end sm:items-center justify-center bg-tea-bg/80 p-4">
      <div ref={sendDialog} onKeyDown={onDialogKey} role="dialog" aria-modal="true" aria-label="Ready to send" data-testid="invoice-ready-to-send" className="w-full max-w-md max-h-full overflow-y-auto break-words rounded-xl border border-tea-border bg-tea-surface p-6 pb-nav-gap shadow-2xl">
        <p className="label-caps text-tea-gold">Invoice {readyToSend.number} saved</p>
        <h2 className={`${TYPOGRAPHY_CLASSES.h3} mt-1 text-tea-text`}>
          Send it to {readyToSend.to}{readyToSend.totalUsd != null ? ` · $${readyToSend.totalUsd.toFixed(2)}` : ''}
        </h2>
        {readyToSend.url ? (
          <>
            <p className="mt-2 text-ui-14 text-tea-text-sec">The pay link shows the teas, the total and how to pay.</p>
            <a
              href={payLinkWhatsAppHref(readyToSend.url, readyToSend.number, readyToSend.whatsapp)}
              target="_blank"
              rel="noreferrer"
              data-testid="invoice-send-whatsapp"
              className="btn-primary btn-primary-lg mt-5 flex w-full items-center justify-center gap-2"
            >
              <MessageCircle size={16} aria-hidden /> Send on WhatsApp
            </a>
            {!readyToSend.whatsapp && <p className="mt-2 text-ui-12 text-tea-text-sec">No WhatsApp number on file, so you pick the chat.</p>}
          </>
        ) : (
          <p role="alert" className="mt-3 text-ui-14 text-tea-text-sec">{readyToSend.error} The invoice is saved in Orders.</p>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Button variant="quiet" type="button" onClick={() => { setReadyToSend(null); close(); }}>Done</Button>
          {readyToSend.url && (
            <Button variant="quiet" type="button" onClick={() => { if (readyToSend.url) void copy(readyToSend.url); }}>
              {copiedUrl === readyToSend.url ? 'Link copied' : 'Copy link'}
            </Button>
          )}
        </div>
        {manualUrl && manualUrl === readyToSend.url && <ManualCopyLink url={manualUrl} privateLink className="mt-3" />}
      </div>
    </div>
  );

  if (savedInvoice) return (
    <div className="fixed inset-0 z-modal flex items-end sm:items-center justify-center bg-tea-bg/80 p-4">
      <div ref={savedDialog} onKeyDown={onDialogKey} role="dialog" aria-modal="true" aria-label="Invoice saved" className="w-full max-w-md max-h-full overflow-y-auto break-words rounded-xl border border-tea-border bg-tea-surface p-6 pb-nav-gap shadow-2xl">
        <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>Invoice {savedInvoice.invoiceNumber} was saved</h2>
        <p role={shareError ? 'alert' : 'status'} className="mt-3 text-ui-14 text-tea-text-sec">{shareError || (savedInvoice.share ? 'Ready to share. Retrying will share this invoice without creating another.' : 'Recovered after the page reloaded. You can find it in Orders.')}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={close} className="min-h-tap px-4 text-ui-14 text-tea-text-sec hover:text-tea-text">Done</button>
          {savedInvoice.share && <button type="button" onClick={() => void retryShare()} disabled={saving} className="btn-primary btn-primary-lg">{saving ? 'Sharing…' : 'Retry sharing'}</button>}
        </div>
      </div>
    </div>
  );

  const number = opened?.invoice_number ?? nextNumber;
  const prefix = invoicePrefixOf(number);
  const freshCount = lineItems.filter(item => !item.saved).length;
  const contacts: ContactEntry[] = !customerInfo ? [] : customerInfo.contacts?.length > 0
    ? customerInfo.contacts
    : [
        ...(customerInfo.phone    ? [{ channel: 'phone'    as ContactChannel, handle: customerInfo.phone    }] : []),
        ...(customerInfo.whatsapp ? [{ channel: 'whatsapp' as ContactChannel, handle: customerInfo.whatsapp }] : []),
        ...(customerInfo.email    ? [{ channel: 'email'    as ContactChannel, handle: customerInfo.email    }] : []),
      ];
  const stockLineFor = (item: QuickLineItem): string | undefined => {
    if (!item.productId || item.saved) return undefined;
    if (scopedEligibilityStatus === 'loading') return 'Checking stock';
    if (scopedEligibilityStatus === 'error') return 'Stock unavailable until teas load again';
    return eligibleById.has(item.productId) ? undefined : 'Not available from stock. Remove this line or add it by hand.';
  };
  const CAPS = 'text-ui-10 uppercase tracking-[0.2em]';

  const wordsProps = {
    teas: eligibleSuggestions, prefix, onAddTea: addFromField, onAddByHand: addByHand,
    onOpenInvoice: (found: string) => void openInvoiceByNumber(found),
  };
  const grams = lineItems.reduce((sum, item) => item.unit === 'g' ? sum + item.quantity : sum, 0);
  const onlyTea = lineItems.every(item => item.unit === 'g');
  const lineCount = lineItems.length === 0 ? 'Nothing on it yet'
    : `${lineItems.length} ${onlyTea ? (lineItems.length === 1 ? 'tea' : 'teas') : lineItems.length === 1 ? 'line' : 'lines'}`;

  // The teas to pick from, and the invoice (Adrian, 2026-12-23). A wide screen
  // holds both, the invoice on the right; a phone has the teas with what is on
  // the invoice in a bar under the thumb, and Review opens the invoice.
  return (
    <div
      className="fixed inset-0 z-modal flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md animate-in fade-in duration-300"
      onClick={e => { if (e.target === e.currentTarget) close(); }}
    >
      <div ref={draftDialog} onKeyDown={onDialogKey} role="dialog" aria-modal="true" aria-label={opened ? `Invoice ${opened.invoice_number}` : sale ? 'Record a sale' : 'New invoice'} data-page={reviewing ? 'review' : 'teas'}
        className="surface-warm bg-tea-bg w-full max-w-xl lg:max-w-[1440px] shadow-2xl relative flex flex-col h-[100dvh] sm:h-[88vh] sm:rounded-xl sm:overflow-hidden lg:grid lg:h-[92vh] lg:w-[96vw] lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_minmax(0,1fr)_auto] animate-in slide-in-from-bottom-8 sm:slide-in-from-bottom-0 duration-300">

        {/* Head: who it is for, and the number, which opens another invoice */}
        <header className="pt-status sm:pt-1.5 shrink-0 border-b border-tea-border px-4 pb-1.5 lg:col-start-2 lg:row-start-1 lg:border-l lg:bg-tea-surface" data-testid="invoice-head">
          <div className="flex items-center gap-1.5">
            <Button variant="icon" aria-label="Close" className="-ml-2.5 shrink-0" onClick={close}><X size={18} /></Button>
            <div ref={customerRef} className="relative min-w-0 flex-1">
              <p className={`${CAPS} text-tea-gold`}>{opened ? 'Adding to an unpaid invoice' : `${sale ? 'A sale' : 'New invoice'} · ${today}`}</p>
              <input
                type="text"
                value={customerQuery}
                onChange={e => {
                  setCustomerQuery(e.target.value);
                  setCustomerId(undefined);
                  setCustomerInfo(null);
                  setCustomerPickerOpen(true);
                }}
                onFocus={() => setCustomerPickerOpen(true)}
                placeholder="For whom?"
                aria-label="Customer name"
                className="w-full min-h-tap border-0 bg-transparent p-0 font-display text-ui-24 font-medium leading-tight text-tea-text outline-none focus:ring-0 focus:!shadow-none focus:!outline-none placeholder:text-tea-text-dim"
              />
              {customerPickerOpen && customerSuggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-tea-elevated border border-tea-border rounded-md shadow-2xl z-20 max-h-56 overflow-y-auto custom-scrollbar">
                  {customerSuggestions.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onMouseDown={() => pickCustomer(c)}
                      className="w-full min-h-tap text-left px-4 py-2.5 hover:bg-tea-surface transition-colors flex justify-between items-center gap-3"
                    >
                      <span className="min-w-0">
                        <span className="text-ui-14 text-tea-text">{c.name}</span>
                        {c.company && <span className="text-ui-12 text-tea-text-sec ml-2">{c.company}</span>}
                      </span>
                      {c.preferredCurrency && c.preferredCurrency !== 'UNK' && (
                        <span className="text-ui-10 text-tea-text-dim shrink-0">{c.preferredCurrency}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Button variant="plain" onClick={() => setOpenSheet('1')} disabled={openingInvoice}
              aria-label={number ? `Invoice ${number}. Add to another invoice` : 'Add to another invoice'} data-testid="invoice-number"
              className="btn-secondary shrink-0">
              {openingInvoice ? <Loader2 size={14} className="animate-spin" /> : <span className="num text-ui-13 font-medium tabular-nums text-tea-text">{number ?? 'Number'}</span>}
              <ChevronDown size={12} aria-hidden />
            </Button>
          </div>
        </header>

        {/* The teas */}
        <div className={`${reviewing ? 'hidden' : 'flex'} min-h-0 flex-1 flex-col lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:flex`} data-testid="invoice-teas">
          {scopedEligibilityStatus === 'loading' && <p role="status" className="px-4 pt-3 font-body text-ui-13 italic text-tea-text-sec">Loading teas</p>}
          {scopedEligibilityStatus === 'error' && (
            <div className="flex items-center justify-between gap-2 px-4 pt-3">
              <p role="alert" className="font-body text-ui-13 italic text-tea-text-sec">Teas could not load</p>
              <Button variant="quiet" size="sm" onClick={() => void loadEligibleProducts(activeAccountId)}>Retry</Button>
            </div>
          )}
          {scopedEligibilityStatus === 'ready' && (
            <TeaPickList teas={pickTeas} param="invoice" amounts={pickAmounts}
              typed={(text, clear) => <InvoiceWordsSays {...wordsProps} text={text} onDone={clear} notInList />} />
          )}
        </div>

        {/* On a phone: what is on it, the total, and the way to the invoice */}
        {!reviewing && (
          <div className="shrink-0 px-[var(--bottom-nav-side)] pb-nav-dock pt-2 lg:hidden">
            <div className="nav-capsule paper-surface flex items-center gap-3 px-4" data-testid="invoice-plate">
              {lineItems.length > 0 && (
                <span className="flex shrink-0 [&>*+*]:-ml-2 [&>*+*]:ring-2 [&>*+*]:ring-tea-bg [&>.tea-pick-photo]:h-9 [&>.tea-pick-photo]:w-9" aria-hidden>
                  {lineItems.slice(-2).map(item => {
                    const product = productById.get(item.productId ?? '');
                    return <PickPhoto key={item.localId} tea={{ photo: product?.imageUrl, chineseName: product?.chineseName, unit: item.unit }} />;
                  })}
                </span>
              )}
              <p className="min-w-0 flex-1 truncate text-ui-13 text-tea-text-sec"><span className={lineItems.length ? 'text-tea-text' : ''}>{lineCount}</span>{grams > 0 && ` · ${amountWords(grams, 'g')}`}</p>
              {lineItems.length > 0 && <strong className="shrink-0 font-body text-ui-18 font-medium text-tea-gold-lt">{formatCurrency(total, currency, rates)}</strong>}
              <Button variant="secondary" size="lg" className="tap-target shrink-0" data-testid="invoice-review"
                onClick={() => setPage('review', { state: { invoiceFromTeas: true } })}>Review</Button>
            </div>
          </div>
        )}

        {/* The invoice */}
        <div className={`${reviewing ? 'block' : 'hidden'} overflow-y-auto overscroll-contain custom-scrollbar flex-1 min-h-0 px-4 pb-4 lg:col-start-2 lg:row-start-2 lg:block lg:border-l lg:border-tea-border lg:bg-tea-surface`} data-testid="invoice-side">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <span className="-ml-2 lg:hidden"><Button variant="quiet" size="sm" className="tap-target" icon={<ChevronLeft size={14} />}
              onClick={() => { if (fromTeas) stepBack(); else setPage('teas'); }}>Teas</Button></span>
            <CapsTabs ariaLabel="Invoice currency" tabs={GRID_CURRENCIES} active={currency as (typeof GRID_CURRENCIES)[number]['id']} onChange={next => setCurrency(next)} />
          </div>

          {(customerInfo || (customerQuery.trim() && !hasWhatsapp && !opened) || customerId) && (
            <div className="pt-2 space-y-1.5">
              {customerInfo && contacts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {contacts.map((c, i) => {
                    const Icon = CONTACT_ICONS[c.channel] ?? Hash;
                    return (
                      <span key={i} className="flex items-center gap-1 text-ui-10 text-tea-text-sec bg-tea-surface border border-tea-border rounded-full px-2 py-0.5">
                        <Icon size={10} className="shrink-0" />
                        <span className="text-tea-text-dim">{CONTACT_LABELS[c.channel] ?? 'Other'}</span>
                        <span className="text-tea-text">{c.handle}</span>
                      </span>
                    );
                  })}
                </div>
              )}
              {customerQuery.trim() && !hasWhatsapp && !opened && (
                <input
                  type="tel"
                  value={typedWhatsapp}
                  onChange={e => setTypedWhatsapp(e.target.value)}
                  placeholder="WhatsApp number (optional)"
                  aria-label="WhatsApp number"
                  className="w-full min-h-tap border-0 border-b border-tea-border bg-transparent px-0 text-ui-16 sm:text-ui-14 text-tea-text outline-none focus:border-tea-gold focus:ring-0 placeholder:text-tea-text-dim"
                />
              )}
              {customerId && !opened && (
                <Button variant="quiet" size="sm" onClick={handleRepeatLastOrder} disabled={loadingRepeat}
                  icon={loadingRepeat ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}>
                  Repeat last order
                </Button>
              )}
            </div>
          )}

          {lineItems.length > 0 && (
            <section data-testid="invoice-lines">
              <p className={`${CAPS} pb-1 pt-3 text-tea-text-sec`}>On the invoice</p>
              <div className="-mx-4 h-px bg-tea-gold/20" aria-hidden />
              {lineItems.map(item => (
                <InvoiceLineStrip
                  key={item.localId}
                  name={item.name}
                  quantity={item.quantity}
                  unit={item.unit}
                  price={item.price}
                  total={lineTotalUsd(item, productById.get(item.productId ?? ''))}
                  linked={item.productId && !item.saved ? suggestionById.get(item.productId) : undefined}
                  curve={Boolean(item.curve)}
                  stockLine={stockLineFor(item)}
                  isNew={Boolean(opened) && !item.saved}
                  open={openLine === item.localId}
                  onToggle={() => setOpenLine(openLine === item.localId ? null : item.localId)}
                  onName={item.productId ? undefined : name => updateItem(item.localId, { name })}
                  onQuantity={quantity => updateItem(item.localId, { quantity })}
                  onPrice={price => updateItem(item.localId, { price })}
                  onRemove={() => { removeItem(item.localId); setOpenLine(null); }}
                />
              ))}
              {salesValidationError && <p role="alert" className="mt-2 text-ui-12 text-tea-text-sec">{salesValidationError}</p>}
            </section>
          )}

          {lineItems.length === 0 && <p className="border-t border-tea-border pt-4 font-body text-ui-15 text-tea-text-sec">Nothing on it yet</p>}

          {/* Currency, shipping, notes and the message, folded until wanted */}
          <div className="mt-5 border-t border-tea-border">
            <Button variant="plain" aria-expanded={more === '1'} className="flex w-full min-h-tap items-center justify-between text-left"
              // history: refine
              onClick={() => setMore(more === '1' ? null : '1', { refine: true })}>
              <span className={`${CAPS} text-tea-text-sec`}>{opened?.quote_before_payment ? 'Currency, notes' : 'Currency, shipping, notes'}</span>
              <span className="num text-ui-12 text-tea-text-dim">{currency}{shipping > 0 || (opened?.quote_before_payment && opened.shipping_cost_usd !== null) ? ` · $${shipping} shipping` : ''}</span>
            </Button>
            {more === '1' && (
              <div className="space-y-5 pb-2">
                <div className="flex flex-wrap gap-1.5">
                  {CURRENCIES.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCurrency(c)}
                      className={`btn-chip ${currency === c ? 'is-active' : ''}`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                {!opened?.quote_before_payment && <label className="flex items-center justify-between gap-3">
                  <span className="text-ui-13 text-tea-text-sec">Shipping (USD)</span>
                  <span className="relative w-24">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-tea-text-dim text-ui-12 pointer-events-none">$</span>
                    <input
                      type="number" min={0} step={0.01} inputMode="decimal"
                      value={shipping}
                      onChange={e => setShipping(enteredNumber(e.target.value) ?? 0)}
                      className="w-full min-h-tap bg-tea-surface border border-tea-border rounded-md pl-6 pr-2 text-ui-16 sm:text-ui-13 text-tea-text outline-none focus:border-tea-gold num text-right"
                    />
                  </span>
                </label>}
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  rows={2}
                  aria-label="Notes"
                  placeholder="Notes for this invoice"
                  className="w-full bg-transparent border-0 border-b border-tea-border pb-2 text-ui-16 sm:text-ui-14 text-tea-text outline-none focus:border-tea-gold transition-colors resize-none placeholder:italic placeholder:text-tea-text-dim"
                />
                {!opened?.quote_before_payment && <div className="rounded-md border border-tea-border bg-tea-surface px-4 py-3" data-testid="invoice-live-message">
                  <p className="label-caps text-tea-text-sec">{firstNameFor ? `What ${firstNameFor} gets` : 'Who is it for?'}</p>
                  {firstNameFor && (
                    <p className="mt-1 text-ui-14 text-tea-text">
                      {invoiceMessage('')}<span className="text-tea-gold">teajia.com/i/…</span>
                    </p>
                  )}
                </div>}
              </div>
            )}
          </div>
        </div>

        {/* Foot: the words line, the total and Send, under the thumb */}
        <footer className={`${reviewing ? 'block' : 'hidden'} shrink-0 border-t border-tea-border bg-tea-bg px-4 pt-1 pb-nav-dock lg:col-start-2 lg:row-start-3 lg:block lg:border-l lg:bg-tea-surface lg:pb-3`} data-testid="invoice-foot">
          <InvoiceWordsLine {...wordsProps} />
          {creationUnconfirmed && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <p role="alert" className="text-ui-13 text-tea-text-sec">
                {pendingPayloadRef.current ? 'The invoice may have saved. Retry this request to recover its original number.' : 'Checking the saved request did not confirm an invoice. Check Orders before starting another.'}
              </p>
              {pendingPayloadRef.current ? (
                <Button size="sm" onClick={() => handleSave(false)} disabled={saving || recoveringCreate}>Retry save</Button>
              ) : <>
                <Button variant="quiet" size="sm" disabled={recoveringCreate} onClick={() => setRecoveryRevision(revision => revision + 1)}>Check again</Button>
                <Button variant="quiet" size="sm" disabled={recoveringCreate} onClick={() => {
                  if (activeAccountId) clearPendingInvoiceKey(activeAccountId, pendingCreateKey);
                  setPendingCreateKey(null);
                  setCreationUnconfirmed(false);
                }}>Start new invoice</Button>
              </>}
            </div>
          )}
          <div className="flex items-center gap-3 pt-2">
            <span className="shrink-0">
              <span className={`block ${CAPS} text-tea-text-sec`}>{opened?.quote_before_payment && opened.shipping_cost_usd === null ? 'Before shipping' : lineCount}</span>
              <span className="block font-display text-ui-24 leading-none tabular-nums text-tea-text" data-testid="invoice-total">
                {formatCurrency(total, currency, rates)}
              </span>
            </span>
            {opened?.quote_before_payment ? (
              <Button className="min-w-0 flex-1 btn-words" disabled={lineItems.length === 0} loading={saving}
                onClick={() => void saveToOpened(false, null)}>Save to {opened.invoice_number}</Button>
            ) : sale && !opened ? (
              <Button className="min-w-0 flex-1 btn-words" disabled={recoveringCreate || creationUnconfirmed || !firstNameFor || lineItems.length === 0} loading={saving}
                onClick={() => { saveAsPaidRef.current = true; void handleSave(false); }} data-testid="invoice-save-as-paid">
                Save as paid
              </Button>
            ) : (
              <Button className="min-w-0 flex-1 btn-words" disabled={recoveringCreate || creationUnconfirmed || !firstNameFor || (opened ? freshCount === 0 && lineItems.length === 0 : lineItems.length === 0)} loading={saving}
                onClick={() => {
                  // Open the tab inside the tap, so a pop-up blocker allows it.
                  const tab = window.open('', '_blank');
                  void handleSave(false, true, tab);
                }}
                data-testid="invoice-save-and-send" icon={<MessageCircle size={14} />}>
                {firstNameFor ? `Send to ${firstNameFor}` : 'Send on WhatsApp'}
              </Button>
            )}
          </div>
          {!creationUnconfirmed && !opened?.quote_before_payment && (
            <div className="flex flex-wrap items-center gap-x-4">
              <Button variant="quiet" size="sm" onClick={() => { saveAsPaidRef.current = false; if (opened) void saveToOpened(false, null); else void handleSave(false); }} disabled={saving || recoveringCreate}>
                {opened ? `Save to ${opened.invoice_number}` : 'Save draft'}
              </Button>
              {!opened && (
                <Button variant="quiet" size="sm" onClick={() => { saveAsPaidRef.current = false; void handleSave(true); }} disabled={saving || recoveringCreate} icon={<FileDown size={14} />}>
                  PDF
                </Button>
              )}
            </div>
          )}
        </footer>
      </div>

      <OpenInvoiceSheet
        isOpen={openSheet === '1'}
        onClose={() => setOpenSheet(null)}
        prefix={prefix}
        openNumber={opened?.invoice_number ?? null}
        onOpen={invoice => void openInvoice(invoice)}
        onStartNew={startNew}
      />
    </div>
  );
};
