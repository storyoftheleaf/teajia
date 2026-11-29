import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, Plus, Trash2, Search, FileDown, Loader2, RotateCcw, Phone, Mail, MessageCircle, AtSign, Send, Lock, Hash, MessagesSquare } from 'lucide-react';
import Fuse from 'fuse.js';
import { api, ApiError, AUTH_TOKEN_CHANGED_EVENT, isTokenScopedToAccount } from '../../lib/api';
import type { EligibleSalesProduct } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { isStoredTeaType } from '../../wisdom/vocabulary';
import { Currency, InvoiceDisplayItem, Product, ContactChannel, ContactEntry } from '../types';
import { useRates } from '../hooks/useAdminData';
import { formatCurrency } from '../utils';
import { enteredNumber } from '../productUpdatePayload';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { useUxUpgrade } from '../../lib/uxPreviewVariant';
import { payLinkWhatsAppHref } from './OrderPayLink';
import { Button } from '../../components/shared/Button';
import { parseShortCode } from '../../lib/shortCodes';
import { InvoiceAddField } from './InvoiceAddField';
import { InvoiceLineRow } from './InvoiceLineRow';

interface QuickLineItem {
  localId: string;
  name: string;
  productId?: string;
  quantity: number;
  unit: 'g' | 'pcs';
  price: number | null;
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
    if (!product || product.status !== 'Active' || (!isStoredTeaType(product.type) && product.type !== 'Teaware')) return [];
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
      code: code?.tea != null ? `${code.vendor}T${code.tea}` : null,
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
  onClose: () => void;
  onSuccess: () => void;
  products: Product[];
  showToast: (msg: string, type?: string) => void;
  prefill?: QuickInvoiceModalPrefill;
}

const CURRENCIES: Currency[] = ['USD', 'NT', 'Yuan', 'IDR', 'JPY', 'MYR', 'HKD', 'AUD'];

const newItem = (): QuickLineItem => ({
  localId: crypto.randomUUID(),
  name: '',
  quantity: 1,
  unit: 'g',
  price: 0,
});

function buildInvoiceCreatePayload(input: {
  customerQuery: string; customerId: string | undefined; currency: Currency;
  shipping: number; notes: string; lineItems: QuickLineItem[];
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
      price_at_sale: requiredInvoicePrice(item.price),
    })),
  };
}

const ordinal = (n: number) => String(n).padStart(2, '0');

export const QuickInvoiceModal: React.FC<QuickInvoiceModalProps> = ({
  isOpen, onClose, onSuccess, products, showToast, prefill,
}) => {
  const { data: rates = [] } = useRates();
  const activeAccountId = useAppStore(state => state.activeAccountId);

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

  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [productQuery, setProductQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [saving, setSaving] = useState(false);
  const [savedInvoice, setSavedInvoice] = useState<SavedInvoice | null>(null);
  const [creationUnconfirmed, setCreationUnconfirmed] = useState(false);
  const [recoveringCreate, setRecoveringCreate] = useState(false);
  const [recoveryRevision, setRecoveryRevision] = useState(0);
  const [pendingCreateKey, setPendingCreateKey] = useState<string | null>(null);
  const pendingPayloadRef = useRef<ReturnType<typeof buildInvoiceCreatePayload> | null>(null);
  const pendingPdfRef = useRef<{ items: QuickLineItem[]; currency: Currency; shipping: number; notes: string } | null>(null);
  const savedInvoiceRef = useRef<SavedInvoice | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  // UX preview upgrade 1: saving goes straight to the pay link, ready to send.
  const sendStep = useUxUpgrade(1);
  const [readyToSend, setReadyToSend] = useState<{ number: string; to: string; url: string | null; whatsapp: string | null; totalUsd: number | null; error: string | null } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [addFieldFocused, setAddFieldFocused] = useState(false);
  const [typedWhatsapp, setTypedWhatsapp] = useState('');
  const [loadingRepeat, setLoadingRepeat] = useState(false);
  const [eligibleProducts, setEligibleProducts] = useState<EligibleSalesProduct[]>([]);
  const [eligibilityStatus, setEligibilityStatus] = useState<QuickInvoiceEligibilityStatus>('loading');
  const [eligibilityAccountId, setEligibilityAccountId] = useState<string | null>(null);
  const [eligibilityError, setEligibilityError] = useState<string | null>(null);
  const [salesValidationError, setSalesValidationError] = useState<string | null>(null);
  const [tokenRevision, setTokenRevision] = useState(0);
  const eligibilityRequestRef = useRef(0);

  const nameInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const latestAddedItemId = useRef<string | null>(null);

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

  const productFuse = useMemo(() => new Fuse(eligibleSuggestions, {
    keys: ['name'],
    threshold: 0.35,
    ignoreLocation: true,
  }), [eligibleSuggestions]);

  const customerFuse = useMemo(() => new Fuse(customers, {
    keys: ['name', 'company'],
    threshold: 0.35,
    ignoreLocation: true,
  }), [customers]);

  const productSuggestions = useMemo(() => {
    if (scopedEligibilityStatus !== 'ready') return [];
    if (!productQuery.trim()) return eligibleSuggestions.slice(0, 6);
    return productFuse.search(productQuery).map(r => r.item).slice(0, 6);
  }, [scopedEligibilityStatus, eligibleSuggestions, productQuery, productFuse]);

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
    setSavedInvoice(null);
    setCreationUnconfirmed(false);
    pendingPayloadRef.current = null;
    pendingPdfRef.current = null;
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
        setLineItems(sendStep ? [] : [newItem()]);
      }
      setCurrency(prefill.currency ?? 'USD');
      setShipping(prefill.shipping ?? 0);
      setNotes(prefill.notes ?? '');
    } else {
      setLineItems(sendStep ? [] : [newItem()]);
      setCustomerQuery('');
      setCurrency('USD');
      setShipping(0);
      setNotes('');
    }
    setCustomerId(undefined);
    setCustomerInfo(null);
    setActiveItemId(null);
    setSalesValidationError(null);
    api.customers.list('customer').then(setCustomers).catch(() => {});
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen || !activeAccountId) return;
    const key = readPendingInvoiceKey(activeAccountId);
    setPendingCreateKey(key);
    if (!key) return;
    let cancelled = false;
    setRecoveringCreate(true);
    api.invoices.findCreateRequest(key).then(found => {
      if (cancelled) return;
      writePendingInvoiceKey(activeAccountId, null);
      setPendingCreateKey(null);
      const saved = { invoiceNumber: found.invoice_number, share: null };
      savedInvoiceRef.current = saved;
      setSavedInvoice(saved);
      onSuccess();
      showToast(`Invoice ${found.invoice_number} was saved.`, 'success');
    }).catch(() => {
      if (!cancelled) setCreationUnconfirmed(true);
    }).finally(() => {
      if (!cancelled) setRecoveringCreate(false);
    });
    return () => { cancelled = true; };
  }, [isOpen, activeAccountId, recoveryRevision]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadEligibleProducts = async (accountId: string | null) => {
    const requestId = ++eligibilityRequestRef.current;
    setEligibleProducts([]);
    setEligibilityAccountId(accountId);
    setEligibilityStatus('loading');
    setEligibilityError(null);
    if (!accountId) {
      setEligibilityStatus('error');
      setEligibilityError('Choose an account before linking stock.');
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
      setEligibilityError(error instanceof Error ? error.message : 'Eligible sales inventory could not be loaded.');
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

  const subtotal = lineItems.reduce<number | null>((sum, item) => sum === null || item.price === null ? null : sum + item.quantity * item.price, 0);
  const total = subtotal === null ? null : subtotal + shipping;

  const updateItem = (localId: string, patch: Partial<QuickLineItem>) => {
    setSalesValidationError(null);
    setLineItems(prev => prev.map(i => i.localId === localId ? { ...i, ...patch } : i));
  };

  const removeItem = (localId: string) => {
    if (lineItems.length <= 1 && !sendStep) {
      showToast('Invoice must have at least one item', 'error');
      return;
    }
    setLineItems(prev => prev.filter(i => i.localId !== localId));
  };

  const addItem = () => {
    const item = newItem();
    latestAddedItemId.current = item.localId;
    setLineItems(prev => [...prev, item]);
  };

  // Preview upgrade 1: the add field puts a whole line on at once.
  const addFromField = (suggestion: EligibleQuickInvoiceSuggestion, quantity?: number) => {
    const left = suggestion.eligibility.available_quantity;
    const grams = quantity ?? (suggestion.unit === 'pcs' ? 1 : Math.min(50, left));
    setSalesValidationError(null);
    setLineItems(prev => [...prev, {
      localId: crypto.randomUUID(), name: suggestion.name, productId: suggestion.productId,
      unit: suggestion.unit, price: suggestion.price, quantity: grams,
    }]);
  };
  const addByHand = (name: string) => {
    const item: QuickLineItem = { ...newItem(), name, unit: 'pcs', price: null };
    latestAddedItemId.current = item.localId;
    setLineItems(prev => [...prev, item]);
  };
  const suggestionById = useMemo(() => new Map(eligibleSuggestions.map(s => [s.productId, s])), [eligibleSuggestions]);
  const onInvoiceIds = useMemo(() => new Set(lineItems.flatMap(i => i.productId ? [i.productId] : [])), [lineItems]);

  const pickProduct = (item: QuickLineItem, suggestion: EligibleQuickInvoiceSuggestion) => {
    updateItem(item.localId, {
      name: suggestion.name,
      productId: suggestion.productId,
      unit: suggestion.unit,
      price: suggestion.price,
      quantity: suggestion.unit === 'pcs' ? 1 : sendStep ? 50 : 10,
    });
    setActiveItemId(null);
    setProductQuery('');
    setHighlightedIndex(-1);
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

  const buildPayload = () => buildInvoiceCreatePayload({ customerQuery, customerId, currency, shipping, notes, lineItems });

  const handleSave = async (withPdf = false, thenSend = false, sendTab: Window | null = null) => {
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
    if (!activeAccountId) return;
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
      const confirmedRefusal = err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429;
      if (confirmedRefusal) {
        writePendingInvoiceKey(activeAccountId, null);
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
    writePendingInvoiceKey(activeAccountId, null);
    setPendingCreateKey(null);
    setCreationUnconfirmed(false);

    const pdfSnapshot = pendingPdfRef.current!;
    const pdfItems: InvoiceDisplayItem[] = pdfSnapshot.items.map(li => ({
      productId: li.productId,
      customName: li.productId ? undefined : (li.name.trim() || 'Item'),
      quantity: li.quantity,
      unit: li.unit,
      priceAtSale: requiredInvoicePrice(li.price),
      product: li.productId ? products.find(p => p.id === li.productId) : undefined,
    }));
    const saved: SavedInvoice = {
      invoiceNumber: created.invoice_number,
      share: () => generatePdf(created.invoice_number, payload.invoice.customer_name, pdfItems, pdfSnapshot),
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
        const href = `https://wa.me/${(share.customer_whatsapp || typedWhatsapp || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(invoiceMessage(share.url))}`;
        if (window.location.pathname.startsWith('/ux-preview')) {
          sendTab?.close();
          showToast(`Saved ${created.invoice_number}. WhatsApp would open now to ${to}, with the message as shown.`, 'success');
        } else if (sendTab) sendTab.location.href = href; else window.location.href = href;
        setSaving(false);
        onClose();
      } catch (err) {
        sendTab?.close();
        setReadyToSend({ number: created.invoice_number, to, url: null, whatsapp: null, totalUsd: null, error: err instanceof Error ? err.message : 'The pay link could not be made.' });
        setSaving(false);
      }
      return;
    }
    showToast(`Invoice ${created.invoice_number} created.`, 'success');
    if (!withPdf) {
      setSaving(false);
      onClose();
      return;
    }
    try {
      await saved.share?.();
      onClose();
    } catch (err: any) {
      const message = err?.name === 'AbortError'
        ? 'Sharing was cancelled.'
        : `PDF or sharing failed: ${err?.message || 'Unknown error'}`;
      setShareError(message);
      showToast(`Invoice ${created.invoice_number} was saved. ${message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const retryShare = async () => {
    const saved = savedInvoiceRef.current;
    if (!saved?.share || saving) return;
    setSaving(true);
    setShareError(null);
    try {
      await saved.share();
      onClose();
    } catch (err: any) {
      const message = err?.name === 'AbortError'
        ? 'Sharing was cancelled.'
        : `PDF or sharing failed: ${err?.message || 'Unknown error'}`;
      setShareError(message);
      showToast(`Invoice ${saved.invoiceNumber} was saved. ${message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const generatePdf = async (invoiceNumber: string, customerName: string, items: InvoiceDisplayItem[], snapshot: { currency: Currency; shipping: number; notes: string }) => {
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

  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const firstNameFor = customerQuery.trim().split(/\s+/)[0] || '';
  const linesSaid = lineItems.filter(item => item.name.trim()).map(item => (item.unit === 'pcs'
    ? `${item.quantity > 1 ? `${item.quantity} × ` : ''}${item.name.trim()}`
    : `${item.quantity} g ${item.name.trim()}`)).join(', ');
  const totalSaid = total === null ? null : formatCurrency(total, currency, rates);
  function invoiceMessage(url: string) {
    return `${firstNameFor ? `${firstNameFor}, here` : 'Here'} is your tea${linesSaid ? `: ${linesSaid}` : ''}.${totalSaid ? ` ${totalSaid}.` : ''} Pay here: ${url}`;
  }
  const hasWhatsapp = Boolean(customerInfo?.whatsapp);

  if (readyToSend) return (
    <div className="fixed inset-0 z-modal flex items-end sm:items-center justify-center bg-tea-bg/80 p-4">
      <div role="dialog" aria-modal="true" aria-label="Ready to send" data-testid="invoice-ready-to-send" className="w-full max-w-md rounded-xl border border-tea-border bg-tea-surface p-6 pb-nav-gap shadow-2xl">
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
          <Button variant="quiet" type="button" onClick={() => { setReadyToSend(null); onClose(); }}>Done</Button>
          {readyToSend.url && (
            <Button variant="quiet" type="button" onClick={() => {
              void navigator.clipboard?.writeText(readyToSend.url ?? '').then(() => setLinkCopied(true)).catch(() => undefined);
            }}>{linkCopied ? 'Link copied' : 'Copy link'}</Button>
          )}
        </div>
      </div>
    </div>
  );

  if (savedInvoice) return (
    <div className="fixed inset-0 z-modal flex items-end sm:items-center justify-center bg-tea-bg/80 p-4">
      <div role="dialog" aria-modal="true" aria-label="Invoice saved" className="w-full max-w-md rounded-xl border border-tea-border bg-tea-surface p-6 pb-nav-gap shadow-2xl">
        <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>Invoice {savedInvoice.invoiceNumber} was saved</h2>
        <p role={shareError ? 'alert' : 'status'} className="mt-3 text-ui-14 text-tea-text-sec">{shareError || (savedInvoice.share ? 'Ready to share. Retrying will share this invoice without creating another.' : 'Recovered after the page reloaded. You can find it in Orders.')}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className="min-h-tap px-4 text-ui-14 text-tea-text-sec hover:text-tea-text">Done</button>
          {savedInvoice.share && <button type="button" onClick={() => void retryShare()} disabled={saving} className="btn-primary btn-primary-lg">{saving ? 'Sharing…' : 'Retry sharing'}</button>}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-modal flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md animate-in fade-in duration-300"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-tea-bg w-full max-w-xl shadow-2xl relative flex flex-col max-h-[96vh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-xl animate-in slide-in-from-bottom-8 sm:slide-in-from-bottom-0 duration-300">

        {/* Header */}
        <div className="px-6 pt-5 pb-0 shrink-0">
          <div className="flex items-center justify-between">
            <button
              onClick={onClose}
              className="text-tea-text-sec hover:text-tea-text transition-colors"
              aria-label="Close"
            >
              <X size={18} />
            </button>
            <p className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-dim">{today}</p>
          </div>

          <div className="mt-4 mb-5">
            <h2 className="font-serif text-ui-26 leading-tight text-tea-text">New Invoice</h2>
            <p className="text-xs text-tea-text-sec mt-1 tracking-wide">Teajia · Draft</p>
          </div>

          {/* Gold hairline */}
          <div className="h-px bg-tea-gold/20" />
        </div>

        {/* Body */}
        <div className="overflow-y-auto overscroll-contain custom-scrollbar flex-1">
          <div className="px-6 py-5 space-y-7">

            {/* Customer, labeled "For" */}
            <div ref={customerRef} className="relative">
              <label className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec mb-2 block">For</label>
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-tea-text-sec pointer-events-none" />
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
                  placeholder="Name or search existing customer…"
                  className="w-full bg-tea-surface border border-tea-border rounded-xl pl-9 pr-3 py-2.5 text-sm text-tea-text outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40 focus:border-tea-gold/50 transition-colors placeholder:text-tea-text-dim"
                />
              </div>

              {sendStep && customerQuery.trim() && !hasWhatsapp && (
                <input
                  type="tel"
                  value={typedWhatsapp}
                  onChange={e => setTypedWhatsapp(e.target.value)}
                  placeholder="WhatsApp number (optional)"
                  aria-label="WhatsApp number"
                  className="mt-2 w-full bg-tea-surface border border-tea-border rounded-xl px-3 py-2.5 text-sm text-tea-text outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40 placeholder:text-tea-text-dim"
                />
              )}

              {/* Linked customer confirmation */}
              {customerInfo && (
                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-serif text-sm text-tea-text">{customerInfo.name}</span>
                    {customerInfo.company && (
                      <span className="text-xs text-tea-text-sec">· {customerInfo.company}</span>
                    )}
                    {customerInfo.preferredCurrency && customerInfo.preferredCurrency !== 'UNK' && (
                      <span className="text-ui-10 text-tea-gold bg-tea-gold/10 px-2 py-0.5 rounded-full">
                        prefers {customerInfo.preferredCurrency}
                      </span>
                    )}
                  </div>
                  {/* Contact chips */}
                  {(() => {
                    const contacts: ContactEntry[] = customerInfo.contacts?.length > 0
                      ? customerInfo.contacts
                      : [
                          ...(customerInfo.phone    ? [{ channel: 'phone'    as ContactChannel, handle: customerInfo.phone    }] : []),
                          ...(customerInfo.whatsapp ? [{ channel: 'whatsapp' as ContactChannel, handle: customerInfo.whatsapp }] : []),
                          ...(customerInfo.email    ? [{ channel: 'email'    as ContactChannel, handle: customerInfo.email    }] : []),
                        ];
                    if (contacts.length === 0) return null;
                    return (
                      <div className="flex flex-wrap gap-1.5">
                        {contacts.map((c, i) => {
                          const Icon = CONTACT_ICONS[c.channel] ?? Hash;
                          const label = CONTACT_LABELS[c.channel] ?? 'Other';
                          return (
                            <span key={i} className="flex items-center gap-1 text-ui-10 text-tea-text-sec bg-tea-surface border border-tea-border rounded-full px-2 py-0.5">
                              <Icon size={10} className="shrink-0" />
                              <span className="text-tea-text-dim">{label}</span>
                              <span className="text-tea-text">{c.handle}</span>
                            </span>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              {customerId && (
                <button
                  onClick={handleRepeatLastOrder}
                  disabled={loadingRepeat}
                  className="mt-2.5 flex items-center gap-1.5 text-xs text-tea-text-sec hover:text-tea-text transition-colors disabled:opacity-40"
                >
                  {loadingRepeat ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <RotateCcw size={11} />
                  )}
                  Repeat last order
                </button>
              )}

              {customerPickerOpen && customerSuggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-tea-elevated border border-tea-border rounded-xl shadow-2xl z-20 max-h-44 overflow-y-auto custom-scrollbar">
                  {customerSuggestions.map(c => (
                    <button
                      key={c.id}
                      onMouseDown={() => pickCustomer(c)}
                      className="w-full text-left px-4 py-2.5 hover:bg-tea-surface transition-colors flex justify-between items-center gap-3"
                    >
                      <div className="min-w-0">
                        <span className="text-sm text-tea-text">{c.name}</span>
                        {c.company && (
                          <span className="text-xs text-tea-text-sec ml-2">{c.company}</span>
                        )}
                      </div>
                      {c.preferredCurrency && c.preferredCurrency !== 'UNK' && (
                        <span className="text-ui-10 text-tea-text-dim shrink-0">{c.preferredCurrency}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Currency: pill tabs, no dropdown */}
            <div>
              <label className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec mb-2.5 block">Currency</label>
              <div className="flex flex-wrap gap-1.5">
                {CURRENCIES.map(c => (
                  <button
                    key={c}
                    onClick={() => setCurrency(c)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-all duration-150 ${
                      currency === c
                        ? 'cta-solid'
                        : 'bg-tea-surface text-tea-text-sec hover:text-tea-text hover:bg-tea-elevated border border-tea-border'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {sendStep ? (
              <div data-testid="invoice-lines">
                <div className="mb-1 flex items-baseline justify-between border-b border-tea-border pb-2">
                  <p className="font-display text-ui-24 font-medium text-tea-text">Items</p>
                  <span className="num text-ui-12 tabular-nums text-tea-text-dim">{String(lineItems.length).padStart(2, '0')}</span>
                </div>
                {lineItems.map(item => {
                  const linked = item.productId ? suggestionById.get(item.productId) : undefined;
                  const left = linked?.eligibility.available_quantity ?? Infinity;
                  const total = item.price === null ? null : item.quantity * item.price;
                  if (linked) return (
                    <InvoiceLineRow
                      key={item.localId}
                      linked={linked}
                      quantity={item.quantity}
                      price={item.price}
                      stockLine={scopedEligibilityStatus === 'ready' && !eligibleById.has(item.productId!)
                        ? 'Not available from stock'
                        : `${Number(left.toFixed(2))}${item.unit === 'pcs' ? ' left' : ' g left'}`}
                      onQuantity={quantity => updateItem(item.localId, { quantity })}
                      onPrice={price => updateItem(item.localId, { price })}
                      onRemove={() => removeItem(item.localId)}
                    />
                  );
                  return (
                    <div key={item.localId} className="py-3 border-t border-tea-border first:border-t-0" data-testid="invoice-line">
                      <div className="flex items-baseline gap-2">
                        {item.productId
                          ? <span className="min-w-0 flex-1 truncate font-serif text-ui-15 text-tea-text">{item.name}</span>
                          : <input
                              ref={el => { nameInputRefs.current[item.localId] = el; }}
                              value={item.name}
                              onChange={e => updateItem(item.localId, { name: e.target.value })}
                              placeholder="What is it?"
                              aria-label="Line name"
                              className="min-w-0 flex-1 bg-transparent border-0 border-b border-tea-border pb-1 font-serif text-ui-16 sm:text-ui-15 text-tea-text outline-none focus:border-tea-gold placeholder:text-tea-text-dim"
                            />}
                        <Button variant="icon" size="sm" aria-label={`Remove ${item.name || 'line'}`} onClick={() => removeItem(item.localId)}><X size={14} /></Button>
                      </div>
                      {item.productId && (
                        <p className="mt-0.5 text-ui-12 text-tea-text-sec">
                          {scopedEligibilityStatus === 'loading' ? 'Checking stock'
                            : scopedEligibilityStatus === 'error' ? 'Stock unavailable until teas load again'
                            : eligibleById.has(item.productId) ? quickInvoiceStockLabel(eligibleById.get(item.productId)!)
                            : 'Not available from stock. Remove this line or add it by hand.'}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.unit === 'g' && item.productId && [25, 50, 100].map(g => (
                            <Button key={g} variant="chip" size="sm" aria-pressed={item.quantity === g} disabled={g > left}
                              className={item.quantity === g ? 'border-tea-gold text-tea-text' : ''}
                              onClick={() => updateItem(item.localId, { quantity: g })}>{g}</Button>
                          ))}
                          {item.unit === 'pcs' && item.productId && (
                            <Button variant="icon" size="sm" aria-label="One fewer" disabled={item.quantity <= 1}
                              onClick={() => updateItem(item.localId, { quantity: Math.max(1, item.quantity - 1) })}>−</Button>
                          )}
                          <input
                            type="number" min={0} step={item.unit === 'pcs' ? 1 : 'any'} inputMode="decimal"
                            aria-label={item.unit === 'pcs' ? 'How many pieces' : 'How many grams'}
                            value={item.quantity}
                            onChange={e => updateItem(item.localId, { quantity: Number(e.target.value) || 0 })}
                            className="w-20 min-h-tap rounded-xl border border-tea-border bg-tea-surface px-2 text-center num text-ui-16 sm:text-ui-14 text-tea-text outline-none focus:border-tea-gold"
                          />
                          {item.unit === 'pcs' && item.productId && (
                            <Button variant="icon" size="sm" aria-label="One more" disabled={item.quantity + 1 > left}
                              onClick={() => updateItem(item.localId, { quantity: item.quantity + 1 })}>+</Button>
                          )}
                          {item.productId
                            ? <span className="text-ui-12 text-tea-text-sec">{item.unit === 'pcs' ? (item.quantity === 1 ? 'piece' : 'pieces') : 'g'}</span>
                            : <select value={item.unit} aria-label="Line unit"
                                onChange={e => updateItem(item.localId, { unit: e.target.value as 'g' | 'pcs' })}
                                className="min-h-tap rounded-xl border border-tea-border bg-tea-surface px-2 text-ui-14 text-tea-text outline-none focus:border-tea-gold">
                                <option value="g">g</option>
                                <option value="pcs">pieces</option>
                              </select>}
                        </div>
                        <div className="flex flex-1 basis-full sm:basis-auto items-center gap-2">
                          <span className="text-ui-13 text-tea-text-dim select-none">×</span>
                          <div className="relative w-24">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-ui-13 text-tea-text-dim pointer-events-none">$</span>
                            <input
                              type="number" min={0} step={0.01} inputMode="decimal"
                              aria-label={item.unit === 'pcs' ? 'Price per piece (USD)' : 'Price per gram (USD)'}
                              value={item.price ?? ''}
                              onChange={e => updateItem(item.localId, { price: enteredNumber(e.target.value) })}
                              placeholder="0.00"
                              className="w-full min-h-tap rounded-xl border border-tea-border bg-tea-surface pl-5 pr-2 num text-ui-16 sm:text-ui-14 text-tea-text outline-none focus:border-tea-gold"
                            />
                          </div>
                          <span className="text-ui-12 text-tea-text-sec">{item.unit === 'pcs' ? 'each' : '/g'}</span>
                          <span className="ml-auto num text-ui-15 text-tea-text">{formatCurrency(total, 'USD', rates)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div className={lineItems.length ? 'mt-3' : ''}>
                  <InvoiceAddField
                    suggestions={eligibleSuggestions}
                    status={scopedEligibilityStatus}
                    onRetry={() => void loadEligibleProducts(activeAccountId)}
                    onInvoice={onInvoiceIds}
                    onPick={addFromField}
                    onAddByHand={addByHand}
                    onFocusChange={setAddFieldFocused}
                  />
                </div>
                {salesValidationError && <p role="alert" className="mt-3 text-ui-12 text-tea-text-sec">{salesValidationError}</p>}
              </div>
            ) : (
            <div>
              <div className="flex items-center justify-between mb-4">
                <label className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec">Items</label>
                <button
                  onClick={addItem}
                  className="flex items-center gap-1 text-xs text-tea-gold hover:text-tea-gold/70 transition-colors"
                >
                  <Plus size={11} strokeWidth={2.5} /> Add
                </button>
              </div>

              {scopedEligibilityStatus === 'loading' && (
                <div role="status" aria-live="polite" className="mb-3 flex items-center gap-2 rounded-md border border-tea-border bg-tea-surface px-3 py-2 text-ui-11 text-tea-text-sec">
                  <Loader2 size={12} className="animate-spin" />
                  {activeAccountId && !isTokenScopedToAccount(activeAccountId)
                    ? 'Waiting for account authorization…'
                    : 'Checking eligible sales inventory…'}
                </div>
              )}
              {scopedEligibilityStatus === 'error' && (
                <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-tea-border bg-tea-surface px-3 py-2">
                  <div>
                    <p className="text-ui-11 font-medium text-tea-text">Sales inventory unavailable</p>
                    <p className="mt-0.5 text-ui-10 text-tea-text-sec">{eligibilityError || 'Linked stock cannot be verified.'}</p>
                  </div>
                  <button type="button" onClick={() => void loadEligibleProducts(activeAccountId)} className="tap-target text-ui-11 text-tea-gold hover:text-tea-gold-lt">Retry</button>
                </div>
              )}
              {scopedEligibilityStatus === 'ready' && eligibleSuggestions.length === 0 && (
                <p role="status" aria-live="polite" className="mb-3 rounded-md border border-tea-border bg-tea-surface px-3 py-2 text-ui-11 text-tea-text-sec">No eligible linked inventory. Custom items are still available.</p>
              )}
              <p className="mb-3 text-ui-10 text-tea-text-dim">Linked tea uses grams. Linked teaware uses whole pieces. Custom lines remain separate from stock.</p>

              <div className="space-y-0">
                {lineItems.map((item, index) => (
                  <div
                    key={item.localId}
                    className="relative group"
                  >
                    <div className="flex items-start gap-3 py-4">

                      {/* Ordinal number, editorial gold numeral */}
                      <span
                        className="font-serif text-ui-26 leading-none text-tea-gold/25 shrink-0 select-none tabular-nums"
                        style={{ minWidth: '2rem', textAlign: 'right' }}
                      >
                        {ordinal(index + 1)}
                      </span>

                      {/* Content */}
                      <div className="flex-1 min-w-0">

                        {/* Name: serif, underline style */}
                        <div className="relative">
                          <input
                            ref={el => { nameInputRefs.current[item.localId] = el; }}
                            type="text"
                            value={item.name}
                            onChange={e => {
                              updateItem(item.localId, { name: e.target.value, productId: undefined });
                              setProductQuery(e.target.value);
                              setActiveItemId(item.localId);
                              setHighlightedIndex(-1);
                            }}
                            onFocus={() => {
                              setActiveItemId(item.localId);
                              setProductQuery(item.name);
                              setHighlightedIndex(-1);
                            }}
                            onBlur={() => setTimeout(() => { setActiveItemId(null); setHighlightedIndex(-1); }, 200)}
                            onKeyDown={e => {
                              if (activeItemId !== item.localId || productSuggestions.length === 0) return;
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setHighlightedIndex(i => Math.min(i + 1, productSuggestions.length - 1));
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setHighlightedIndex(i => Math.max(i - 1, -1));
                              } else if (e.key === 'Enter' && highlightedIndex >= 0) {
                                e.preventDefault();
                                pickProduct(item, productSuggestions[highlightedIndex]);
                              } else if (e.key === 'Escape') {
                                setActiveItemId(null);
                                setHighlightedIndex(-1);
                              }
                            }}
                            placeholder="Name this item…"
                            className={`w-full bg-transparent border-0 border-b pb-1 text-sm font-serif text-tea-text outline-none transition-colors placeholder:italic placeholder:text-tea-text-dim/50 ${
                              item.productId
                                ? 'border-tea-gold/40'
                                : 'border-tea-border focus:border-tea-gold/50'
                            }`}
                          />
                          {/* Gold dot = linked to inventory */}
                          {item.productId && (
                            <span
                              className="absolute right-0 bottom-2 w-1.5 h-1.5 rounded-full bg-tea-gold/70"
                              aria-label="Linked to inventory"
                            />
                          )}

                          {/* Product suggestions */}
                          {activeItemId === item.localId && productSuggestions.length > 0 && (
                            <div className="absolute top-full left-0 right-0 mt-1 bg-tea-elevated border border-tea-border rounded-xl shadow-xl z-20 overflow-hidden">
                              {productSuggestions.map((p, idx) => (
                                <button
                                  key={p.productId}
                                  onMouseDown={() => pickProduct(item, p)}
                                  className={`w-full text-left px-3 py-2 text-xs transition-colors flex justify-between items-center gap-2 ${
                                    idx === highlightedIndex ? 'bg-tea-surface' : 'hover:bg-tea-surface'
                                  }`}
                                >
                                  <span className="min-w-0">
                                    <span className="block truncate font-serif text-tea-text">{p.name}</span>
                                    <span className="mt-0.5 block text-ui-10 text-tea-text-dim">{quickInvoiceStockLabel(p.eligibility)}</span>
                                  </span>
                                  <span className="shrink-0 tabular-nums text-tea-text-sec">{p.price === null ? '—' : `$${p.price.toFixed(2)}`}/{p.unit === 'pcs' ? 'piece' : 'g'}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {item.productId && (
                          <p className={`mt-1.5 text-ui-10 ${scopedEligibilityStatus === 'ready' && eligibleById.has(item.productId) ? 'text-tea-text-dim' : 'text-tea-text-sec'}`}>
                            {scopedEligibilityStatus === 'loading'
                              ? 'Checking linked stock authorization…'
                              : scopedEligibilityStatus === 'error'
                                ? 'Linked stock unavailable until sales inventory is retried.'
                                : eligibleById.has(item.productId)
                                  ? quickInvoiceStockLabel(eligibleById.get(item.productId)!)
                                  : 'Unavailable for linked stock. Choose an eligible product or remove this line.'}
                          </p>
                        )}

                        {/* Qty / Unit / Price, compact row below name */}
                        <div className="flex items-center gap-2 mt-2.5">
                          <input
                            type="number" min={0} step={item.unit === 'pcs' ? 1 : 'any'}
                            aria-label={item.unit === 'pcs' ? 'Quantity (pieces)' : 'Quantity (grams)'}
                            value={item.quantity}
                            onChange={e => updateItem(item.localId, { quantity: Number(e.target.value) || 0 })}
                            className="w-14 bg-tea-surface border border-tea-border rounded-xl px-2 py-1 text-xs text-tea-text outline-none focus:border-tea-gold/50 transition-colors num text-center"
                          />
                          <select
                            value={item.unit}
                            aria-label="Line unit"
                            disabled={Boolean(item.productId)}
                            title={item.productId ? 'Linked stock keeps its physical unit' : undefined}
                            onChange={e => updateItem(item.localId, { unit: e.target.value as 'g' | 'pcs' })}
                            className="bg-tea-surface border border-tea-border rounded-xl px-2 py-1 text-xs text-tea-text outline-none focus:border-tea-gold/50 transition-colors"
                          >
                            <option value="g">g</option>
                            <option value="pcs">pieces</option>
                          </select>
                          <span className="text-tea-text-dim text-xs select-none">×</span>
                          <div className="relative flex-1">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-tea-text-dim text-xs pointer-events-none">$</span>
                            <input
                              type="number" min={0} step={0.01}
                              aria-label={item.unit === 'pcs' ? 'Price per piece (USD)' : 'Price per gram (USD)'}
                              value={item.price ?? ''}
                              onChange={e => updateItem(item.localId, { price: enteredNumber(e.target.value) })}
                              className="w-full bg-tea-surface border border-tea-border rounded-xl pl-5 pr-2 py-1 text-xs text-tea-text outline-none focus:border-tea-gold/50 transition-colors num"
                              placeholder="0.00"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Right: line total + remove */}
                      <div className="flex flex-col items-end gap-2 shrink-0 pt-0.5">
                        <span className="text-sm text-tea-text tabular-nums">
                          {formatCurrency(item.price === null ? null : item.quantity * item.price, 'USD', rates)}
                        </span>
                        <button
                          onClick={() => removeItem(item.localId)}
                          className="text-tea-text-sec hover:text-tea-text transition-all p-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {/* Item separator */}
                    {index < lineItems.length - 1 && (
                      <div className="h-px bg-tea-border/50 ml-11" />
                    )}
                  </div>
                ))}
              </div>
              {salesValidationError && <p role="alert" className="mt-3 text-ui-11 text-tea-text-sec">{salesValidationError}</p>}
            </div>
            )}

            {/* Notes, minimal underline style */}
            <div>
              <label className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec mb-2 block">Notes</label>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={2}
                placeholder="Optional notes for this invoice…"
                className="w-full bg-transparent border-0 border-b border-tea-border pb-2 text-sm text-tea-text outline-none focus:border-tea-gold/50 transition-colors resize-none placeholder:italic placeholder:text-tea-text-dim/50"
              />
            </div>

            {sendStep && (
              <div className="rounded-xl border border-tea-border bg-tea-surface px-4 py-3" data-testid="invoice-live-message">
                <p className="label-caps text-tea-text-sec">{firstNameFor ? `What ${firstNameFor} gets` : 'Who is it for?'}</p>
                {firstNameFor && (
                  <p className="mt-1 text-ui-14 text-tea-text">
                    {invoiceMessage('')}<span className="text-tea-gold">teajia.com/i/…</span>
                  </p>
                )}
              </div>
            )}

            <div className="h-1" />
          </div>
        </div>

        {/* Footer: sticky, with large total display */}
        {/* While a tea is being added on a phone, the footer steps aside so the list has room. */}
        <div className={`px-6 pt-4 pb-nav-gap border-t border-tea-border shrink-0 ${sendStep && addFieldFocused ? 'max-sm:hidden' : ''}`}>

          {/* Shipping */}
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-tea-text-sec">Shipping (USD)</span>
            <div className="relative w-24">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-tea-text-dim text-xs pointer-events-none">$</span>
              <input
                type="number" min={0} step={0.01}
                value={shipping}
                onChange={e => setShipping(Number(e.target.value) || 0)}
                className="w-full bg-tea-surface border border-tea-border rounded-xl pl-6 pr-2 py-1.5 text-xs text-tea-text outline-none focus:border-tea-gold/50 transition-colors num text-right"
              />
            </div>
          </div>

          {/* Subtotal row, only shown when shipping > 0 */}
          {shipping > 0 && (
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-tea-text-dim">Subtotal</span>
              <span className="text-xs text-tea-text-sec tabular-nums">{formatCurrency(subtotal, 'USD', rates)}</span>
            </div>
          )}

          {/* Total, large editorial display */}
          <div className="flex items-baseline justify-between py-3.5 border-t border-tea-border">
            <span className="text-ui-10 uppercase tracking-[0.2em] text-tea-text-sec">Total</span>
            <div className="text-right">
              <span className="font-serif text-ui-22 leading-none text-tea-text tabular-nums">
                {formatCurrency(total, currency, rates)}
              </span>
              <span className="text-xs text-tea-text-sec ml-1.5">{currency}</span>
              {currency !== 'USD' && (
                <p className="text-ui-10 text-tea-text-dim tabular-nums mt-1">{total === null ? '—' : `$${total.toFixed(2)} USD`}</p>
              )}
            </div>
          </div>

          {/* Actions */}
          {creationUnconfirmed && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p role="alert" className="text-ui-14 text-tea-text-sec">
                {pendingPayloadRef.current ? 'The invoice may have saved. Retry this request to recover its original number.' : 'Checking the saved request did not confirm an invoice. Check Orders before starting another.'}
              </p>
              {!pendingPayloadRef.current && <>
                <button type="button" className="min-h-tap text-ui-14 text-tea-gold" disabled={recoveringCreate} onClick={() => setRecoveryRevision(revision => revision + 1)}>Check again</button>
                <button type="button" className="min-h-tap text-ui-14 text-tea-text-sec" disabled={recoveringCreate} onClick={() => {
                  if (activeAccountId) writePendingInvoiceKey(activeAccountId, null);
                  setPendingCreateKey(null);
                  setCreationUnconfirmed(false);
                }}>Start new invoice</button>
              </>}
            </div>
          )}
          {sendStep && !creationUnconfirmed ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3">
              <Button variant="quiet" size="sm" onClick={() => handleSave(false)} disabled={saving || recoveringCreate} className="shrink-0">
                Save draft
              </Button>
              <Button variant="quiet" size="sm" onClick={() => handleSave(true)} disabled={saving || recoveringCreate} className="shrink-0" icon={<FileDown size={14} />}>
                PDF
              </Button>
              <Button size="lg" disabled={recoveringCreate || !firstNameFor} loading={saving}
                onClick={() => {
                  // Open the tab inside the tap, so a pop-up blocker allows it.
                  const tab = window.location.pathname.startsWith('/ux-preview') ? null : window.open('', '_blank');
                  void handleSave(false, true, tab);
                }}
                data-testid="invoice-save-and-send" className="order-first w-full" icon={<MessageCircle size={14} />}>
                {firstNameFor ? `Send to ${firstNameFor} on WhatsApp${totalSaid ? ` · ${totalSaid}` : ''}` : 'Send on WhatsApp'}
              </Button>
            </div>
          ) : (
          <div className="flex items-center gap-4 mt-3">
            <button
              onClick={() => handleSave(false)}
              disabled={saving || recoveringCreate || (creationUnconfirmed && !pendingPayloadRef.current)}
              className="text-xs text-tea-text-sec hover:text-tea-text transition-colors disabled:opacity-40 shrink-0"
            >
              {creationUnconfirmed ? 'Retry save' : 'Save draft'}
            </button>
            <button
              onClick={() => handleSave(true)}
              disabled={saving || recoveringCreate || (creationUnconfirmed && !pendingPayloadRef.current)}
              className="btn-primary btn-primary-lg flex-1 active:scale-[0.98] flex"
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <>
                  <FileDown size={14} />
                  {creationUnconfirmed ? 'Retry + Share' : 'Save + Share'}
                </>
              )}
            </button>
          </div>
          )}
        </div>

      </div>
    </div>
  );
};
