import React, { useState, useEffect, useMemo, useRef } from 'react';
import { VendorFace } from '../../components/vendors/VendorFace';
import { VendorFaceSheet, VendorFacesButton } from '../../components/vendors/VendorFaceSheet';
import { toFaceVendor } from '../../components/vendors/vendorFaces';
import { pickerListFor, useSupplierKinds } from '../../components/vendors/supplierKinds';
import { X, Save, Layers, Edit, Loader2, UserCheck, RefreshCw, Tag, Globe, FileText, Image as ImageIcon, Upload, Trash2, Star, ChevronDown, Compass, ExternalLink } from 'lucide-react';
import { api } from '../../lib/api';
import { Currency, Product, ExchangeRate, ProductType } from '../types';
import { INVENTORY_TEA_TYPES, NON_TEA_TYPES } from '../../wisdom';
import type { TastingData } from '../../types';
import { calculatePricing } from '../utils';
import { shippingRateUsdFor } from '../../lib/shippingRate';
import { canonicalCurrency, isUnrecordedCurrency, rateToUsd, sameCurrency } from '../../lib/currency';
import { useProducts, useShopFreightDefault, teaFallbackFreightUsd } from '../hooks/useAdminData';
import { TeaIllustration } from './TeaIllustration';
import { TastingSession } from '../../components/tasting/TastingSession';
import { resolveTermLabel, resolveTermIcon, flattenTastingNotes } from '../../data/tastingTaxonomy';
import { useAppStore } from '../store';
import { selectActiveDraftProduct } from '../../lib/store';
import { useToast } from './Toast';
import { useCustomers } from '../hooks/useAdminData';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { TeaReviewsPanel } from './TeaReviewsPanel';
import { StockLedgerPanel } from './StockLedgerPanel';
import { ConfirmModal } from './ConfirmModal';
import { enteredNumber } from '../productUpdatePayload';
import { usePhotoEditor } from '../../components/shared/usePhotoEditor';
import { sharedTeaRecordHref } from '../../lib/sharedTeaRecord';

interface AddProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (productId?: string) => void;
  initialData?: Product | null; 
  rates?: ExchangeRate[]; 
}

export function productTastingSourceForSave(
  tasting: TastingData,
  existingSource: Product['tastingSource'] | undefined,
  explicitlyEdited: boolean,
): Product['tastingSource'] | null {
  if (!Object.keys(tasting).length) return null;
  if (explicitlyEdited) return 'owner';
  return existingSource ?? 'common';
}

export function productTastingIsOwner(
  existingSource: Product['tastingSource'] | undefined,
  explicitlyEdited: boolean,
): boolean {
  return explicitlyEdited || existingSource === 'owner';
}

const ImageThumbnail = ({ src, type }: { src: string, type: string }) => {
    const [error, setError] = useState(false);

    useEffect(() => { setError(false); }, [src]);

    if (error) {
        return (
            <div className="w-full h-full bg-tea-bg/50 flex items-center justify-center p-3 opacity-50 grayscale">
                <TeaIllustration type={type as ProductType} />
            </div>
        );
    }

    return (
        <img
            src={src}
            alt="Preview"
            className="w-full h-full object-cover"
            loading="lazy"
            onError={() => setError(true)}
        />
    );
};

// ── Vendor Picker: combo input with dropdown ──
const VendorPicker = ({
  value,
  onChange,
  className,
  product,
}: {
  value: string;
  onChange: (name: string) => void;
  className?: string;
  /** The tea or piece being added: its sellers only (`supplierKinds.ts`). */
  product: { type: string; isPersonal?: boolean };
}) => {
  const { data: allCustomers = [], refetch: refetchCustomers } = useCustomers();
  const kinds = useSupplierKinds();
  const { list, cabinet } = pickerListFor(product);
  const customers = useMemo(() => kinds.filter(allCustomers, list, { cabinet, keep: value }), [kinds, allCustomers, list, cabinet, value]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingVendor, setPendingVendor] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  // Picking by face moves focus into the face sheet. That blur must not be
  // read as "done typing", or half a name would offer to become a new vendor.
  const [facesOpen, setFacesOpen] = useState(false);
  // Opening the faces fetches the list again, so a face added a moment ago
  // (on another device, or on the vendor's page) shows straight away.
  useEffect(() => { if (facesOpen) void refetchCustomers(); }, [facesOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const facesOpening = useRef(false);
  const faceVendors = useMemo(
    () => customers.filter(c => c.tags?.includes('vendor')).map(c => toFaceVendor(c)),
    [customers]
  );
  const photoByName = useMemo(
    () => new Map(faceVendors.map(v => [v.name.toLowerCase(), v.photo])),
    [faceVendors]
  );

  // Get unique vendor names from customers tagged as vendor
  const vendors = useMemo(() => {
    return customers
      .filter(c => c.tags?.includes('vendor'))
      .map(c => c.name)
      .sort((a, b) => a.localeCompare(b));
  }, [customers]);

  // Also include current value if it's not in vendors list (for pre-existing text values)
  const allOptions = useMemo(() => {
    const set = new Set(vendors);
    if (value && !set.has(value)) set.add(value);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [vendors, value]);

  const filtered = useMemo(() => {
    if (!query) return allOptions;
    const q = query.toLowerCase();
    return allOptions.filter(v => v.toLowerCase().includes(q));
  }, [allOptions, query]);

  useEffect(() => { setQuery(value); }, [value]);

  // Close dropdown on click outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const isNew = query.trim() && !allCustomers.some(c => c.tags?.includes('vendor') && c.name.toLowerCase() === query.trim().toLowerCase());

  const createVendor = async (name: string) => {
    try {
      setIsCreating(true);
      await api.customers.create({ name, tags: ['vendor'] });
      refetchCustomers();
      onChange(name);
    } catch (err) {
      console.error('Failed to create vendor customer:', err);
    } finally {
      setIsCreating(false);
    }
  };

  const addVendorTag = async (name: string) => {
    const existing = allCustomers.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (existing && !existing.tags?.includes('vendor')) {
      try {
        await api.customers.update(existing.id, {
          tags: [...(existing.tags || []), 'vendor'],
        });
        refetchCustomers();
      } catch (err) {
        console.error('Failed to add vendor tag:', err);
      }
    }
  };

  const handleSelectVendor = (name: string) => {
    setOpen(false);
    if (!name) return;

    const existing = allCustomers.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (!existing) {
      setPendingVendor(name);
      setConfirmOpen(true);
    } else {
      onChange(name);
      addVendorTag(name);
    }
  };

  const handleConfirmCreate = async () => {
    if (pendingVendor) {
      await createVendor(pendingVendor);
      setConfirmOpen(false);
      setPendingVendor(null);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex items-center gap-1 min-w-0">
      <input
        type="text"
        value={query}
        onChange={e => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={(e) => { setOpen(true); setTimeout(() => { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300); }}
        onBlur={() => {
          setTimeout(() => { if (!facesOpening.current) handleSelectVendor(query.trim()); }, 150);
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            handleSelectVendor(query.trim());
          }
        }}
        className={className}
        placeholder="Type or pick a source..."
        autoComplete="off"
      />
      <VendorFacesButton
        onClick={() => { facesOpening.current = true; setOpen(false); setFacesOpen(true); }}
        label=""
      />
      </div>
      <VendorFaceSheet
        open={facesOpen}
        onClose={() => { setFacesOpen(false); window.setTimeout(() => { facesOpening.current = false; }, 300); }}
        vendors={faceVendors}
        selectedName={value}
        onPick={v => { setQuery(v.name); handleSelectVendor(v.name); }}
      />

      {open && (filtered.length > 0 || (query.trim() && isNew)) && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-tea-surface border border-tea-border rounded-xl shadow-lg max-h-[min(192px,40vh)] overflow-y-auto">
          {isNew && query.trim() && (
            <button
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => handleSelectVendor(query.trim())}
              className="w-full text-left px-3 py-2 text-sm text-tea-gold hover:bg-tea-bg transition-colors border-b border-tea-border"
            >
              + Add "{query.trim()}" as new source
            </button>
          )}
          {filtered.map(v => (
            <button
              key={v}
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                setQuery(v);
                handleSelectVendor(v);
              }}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-tea-bg transition-colors flex items-center gap-2 ${
                v === value ? 'text-tea-gold font-medium' : 'text-tea-text'
              }`}
            >
              <VendorFace name={v} photo={photoByName.get(v.toLowerCase())} size={24} />
              <span className="truncate">{v}</span>
            </button>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => {
          setConfirmOpen(false);
          setPendingVendor(null);
        }}
        onConfirm={handleConfirmCreate}
        title={`Create new vendor "${pendingVendor}"?`}
        description="This will add a new vendor contact to your directory."
        confirmLabel="Create vendor"
        cancelLabel="Cancel"
        isLoading={isCreating}
      />
    </div>
  );
};

// ── Collapsible section used by the add-tea reorg (O-P0-1) ──
const ExpanderSection: React.FC<{
  title: string;
  open: boolean;
  onToggle: () => void;
  hasContent: boolean;
  children: React.ReactNode;
}> = ({ title, open, onToggle, hasContent, children }) => (
  <section className="border-t border-tea-border pt-4">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex items-center gap-2 w-full text-left group"
    >
      <ChevronDown
        size={14}
        className={`text-tea-gold/70 transition-transform duration-200 ${open ? '' : '-rotate-90'}`}
      />
      <span className="text-sm font-serif italic text-tea-text group-hover:text-tea-gold transition-colors">
        {title}
      </span>
      {!open && hasContent && (
        <span
          aria-label="has content"
          className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-tea-gold/70"
        />
      )}
    </button>
    {open && <div className="mt-4 space-y-4">{children}</div>}
  </section>
);

export const AddProductModal: React.FC<AddProductModalProps> = ({ isOpen, onClose, onSuccess, initialData, rates = [] }) => {
  const { showToast } = useToast();
  const { data: customers = [] } = useCustomers({ enabled: isOpen });
  const { ensureProducts } = useProducts({ enabled: isOpen && !initialData });
  const focusTrapRef = useFocusTrap<HTMLDivElement>(isOpen);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { setDraftProduct, memberships, activeAccountId } = useAppStore();
  const draftProduct = useAppStore(selectActiveDraftProduct);
  const isPlatformAccount = memberships.find(m => m.account_id === activeAccountId)?.is_platform_account ?? false;

  const [tastingData, setTastingData] = useState<TastingData>({});
  const [tastingExplicitlyEdited, setTastingExplicitlyEdited] = useState(false);
  const [tastingOpen, setTastingOpen] = useState(false);

  // Feature 26: Compass sourcing lineage
  const [compassSource, setCompassSource] = useState<{
    vendorName?: string;
    origin?: string;
    qualityRating?: number;
    notes?: string;
    id?: string;
  } | null>(null);
  const [compassSourceLoading, setCompassSourceLoading] = useState(false);

  /* The shop's freight rate, in USD, for the prefill and for a tea that has not
     entered one of its own. Rounded for display: the stored rate is quoted in
     yuan, so its dollar value is a repeating figure and a form field is not the
     place to show fourteen decimal places of it. */
  const shopFreight = useShopFreightDefault();
  const shopFreightUsdText = shopFreight.perKgUsd === null ? '—' : String(Math.round(shopFreight.perKgUsd * 100) / 100);

  const [formData, setFormData] = useState({
    type: 'Dark',
    form: '',
    givenName: '',
    chineseName: '',
    productName: '',
    year: '',
    originCountry: 'China',
    originRegion: '',
    stockGrams: '',
    quantityPurchased: '', 
    costAmount: '', // BASE Cost (Source Currency)
    costCurrency: 'USD' as Currency,
    vendor: '',
    description: '',
    imageUrl: '',
    additionalImages: [] as string[],
    status: 'Active',
    fixedRetailPriceUSD: '', // Override
    isPersonal: false,
    canReorder: false,
    isPublic: true,
    isFeatured: false,
    isCurated: false,
    recheckStock: false,
    inTransit: false,
    inTransitGrams: '',
    inTransitEta: '',
    lowStockThreshold: '',
    sessionReserveGrams: '',
    lore: '',
    tastingNotes: '', // We'll store as comma separated string in form
    isCustomWisdom: false,
    showWisdom: true,
    processingNotes: '',
    terroir: '',
    mood: '',
    experience: '',
    teaKey: '',
    wholesalePrice: '',
    catalogVisible: false,
  });

  const isEditMode = !!initialData;

  // Feature 26: fetch compass entry data when product has a sourceCompassEntryId
  useEffect(() => {
    if (!isOpen || !initialData?.sourceCompassEntryId) {
      setCompassSource(null);
      return;
    }
    let cancelled = false;
    setCompassSourceLoading(true);
    api.compass.list()
      .then((data: { entries?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>) => {
        if (cancelled) return;
        const entries: Array<Record<string, unknown>> = Array.isArray(data) ? data : (data?.entries ?? []);
        const entry = entries.find((e: Record<string, unknown>) => e.id === initialData.sourceCompassEntryId);
        if (entry) {
          const tasting = entry.tasting as Record<string, unknown> | null | undefined;
          setCompassSource({
            id: entry.id as string,
            vendorName: (entry.vendor_name as string) || (entry.vendorName as string) || undefined,
            origin: (entry.origin_region as string) || (entry.originRegion as string) || undefined,
            qualityRating: tasting ? (tasting.qualityRating as number | undefined) : undefined,
            notes: (entry.notes as string) || undefined,
          });
        } else {
          setCompassSource(null);
        }
      })
      .catch(() => { if (!cancelled) setCompassSource(null); })
      .finally(() => { if (!cancelled) setCompassSourceLoading(false); });
    return () => { cancelled = true; };
  }, [isOpen, initialData?.sourceCompassEntryId]);

  // #42: Wrap onClose to clear draft on deliberate close
  const handleClose = () => {
    if (!isEditMode) setDraftProduct(null);
    onClose();
  };

  // Helper to get exchange rate for current form selection. Null, not 1, for a
  // currency the shop has no rate for: the freight field below converts through
  // it on the way in, and a rate of 1 would store a dollar figure as yuan.
  const currentRate = useMemo(() => {
    return rateToUsd(rates, formData.costCurrency);
  }, [formData.costCurrency, rates]);

  useEffect(() => {
    if (isOpen) setTastingExplicitlyEdited(false);
    if (isOpen && initialData) {
      setOwnRateCleared(false);
      setFormData({
        type: initialData.type,
        form: initialData.form || '',
        givenName: initialData.givenName,
        chineseName: initialData.chineseName || '',
        productName: initialData.productName,
        year: initialData.year?.toString() || '',
        originCountry: initialData.originCountry,
        originRegion: initialData.originRegion,
        stockGrams: (initialData.type === 'Teaware' ? initialData.quantityUnits : initialData.stockGrams)?.toString() ?? '',
        quantityPurchased: initialData.quantityPurchased.toString(),
        costAmount: initialData.costAmount?.toString() ?? '',
        /* Canonicalised, or duplicating one of the teas recorded as 'CNY'
           matched no option in the select and the copy silently came back as
           whatever the browser picked first. */
        costCurrency: (canonicalCurrency(initialData.costCurrency) as Currency) || 'USD',
        vendor: initialData.vendor || '',
        description: initialData.description,
        imageUrl: initialData.imageUrl || '',
        additionalImages: initialData.additionalImages || [],
        status: initialData.status,
        fixedRetailPriceUSD: initialData.fixedRetailPriceUSD != null ? initialData.fixedRetailPriceUSD.toString() : '',
        isPersonal: initialData.isPersonal || false,
        canReorder: initialData.canReorder || false,
        isPublic: initialData.isPublic === undefined ? true : initialData.isPublic,
        isFeatured: initialData.isFeatured || false,
        isCurated: initialData.isCurated || false,
        recheckStock: initialData.recheckStock || false,
        inTransit: initialData.inTransit || false,
        inTransitGrams: initialData.inTransitGrams ? String(initialData.inTransitGrams) : '',
        inTransitEta: initialData.inTransitEta || '',
        lowStockThreshold: initialData.lowStockThreshold ? String(initialData.lowStockThreshold) : '',
        sessionReserveGrams: initialData.sessionReserveGrams ? String(initialData.sessionReserveGrams) : '',
        lore: initialData.lore || '',
        tastingNotes: initialData.tastingNotes ? initialData.tastingNotes.join(', ') : '',
        isCustomWisdom: initialData.isCustomWisdom || false,
        showWisdom: initialData.showWisdom === undefined ? true : initialData.showWisdom,
        processingNotes: initialData.processingNotes || '',
        terroir: initialData.terroir || '',
        mood: initialData.mood || '',
        experience: initialData.experience || '',
        teaKey: initialData.teaKey || (initialData as unknown as { tea_key?: string }).tea_key || '',
        wholesalePrice: initialData.wholesalePrice ? initialData.wholesalePrice.toString() : '',
        catalogVisible: initialData.catalogVisible || false,
      });
      setTastingData(initialData.tasting || {});
      setWisdomOpen(!!(initialData.lore || initialData.mood || initialData.experience || initialData.terroir || initialData.processingNotes || initialData.tasting));
      setNamingOpen(!!(initialData.givenName || initialData.chineseName || initialData.form || initialData.year || initialData.originRegion || initialData.vendor || initialData.description));
      setStockDetailsOpen(!!(initialData.lowStockThreshold || initialData.sessionReserveGrams || initialData.inTransit || initialData.recheckStock));
      setLegacyNotesOpen(!!(initialData.tastingNotes && initialData.tastingNotes.length));
    } else if (isOpen && !initialData) {
      setFormData({
        type: 'Dark',
        form: '',
        givenName: '',
        chineseName: '',
        productName: '',
        year: '',
        originCountry: 'China',
        originRegion: '',
        stockGrams: '',
        quantityPurchased: '',
        costAmount: '',
        costCurrency: 'USD',
        vendor: '',
        description: '',
        imageUrl: '',
        additionalImages: [],
        status: 'Active',
        fixedRetailPriceUSD: '',
        isPersonal: false,
        canReorder: false,
        isPublic: true,
        isFeatured: false,
        isCurated: false,
        recheckStock: false,
        inTransit: false,
        inTransitGrams: '',
        inTransitEta: '',
        lowStockThreshold: '',
        sessionReserveGrams: '',
        lore: '',
        tastingNotes: '',
        isCustomWisdom: false,
        showWisdom: true,
        processingNotes: '',
        terroir: '',
        mood: '',
        experience: '',
        teaKey: '',
        wholesalePrice: '',
        catalogVisible: false,
      });
      setTastingData({});
      setWisdomOpen(false);
      setNamingOpen(false);
      setStockDetailsOpen(false);
      setLegacyNotesOpen(false);
    }
    if (!isOpen) {
      setNameError(false);
      setAutoFillSource(null);
      autoFillSnapshotRef.current = null;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialData]);

  /* A tea that already carries its own freight rate keeps it, read-only, until
     Clear hands it back to its logistics service or the shop default. */
  const [ownRateCleared, setOwnRateCleared] = useState(false);
  const heldOwnRate = isEditMode && !ownRateCleared && initialData?.shippingRatePerKg != null ? initialData.shippingRatePerKg : null;
  const heldOwnRateUsd = heldOwnRate === null ? null
    : shippingRateUsdFor(heldOwnRate, isUnrecordedCurrency(initialData?.costCurrency) ? 1 : rateToUsd(rates, initialData!.costCurrency), shopFreight.perKgUsd);
  const fallbackFreightUsd = isEditMode && initialData ? teaFallbackFreightUsd(initialData, shopFreight.perKgUsd) : shopFreight.perKgUsd;
  const fallbackFreightText = fallbackFreightUsd === null ? '—' : `${fallbackFreightUsd.toFixed(2)}`;

  // LIVE CALCULATOR LOGIC
  const calc = useMemo(() => {
    /* Freight is not typed here (Adrian, 2026-11-27: rates live in Logistics).
       A new tea follows the shop default until it is given a service on its
       page; an edited tea keeps whatever it follows now, its own older rate
       included unless Clear was pressed. */
    const shippingUsd = heldOwnRateUsd ?? fallbackFreightUsd;
    const shippingSourcePerKg = shippingUsd === null ? null : shippingUsd * (currentRate ?? 0);
    const missingFreight = formData.type !== 'Teaware' && shippingSourcePerKg === null;

    return calculatePricing(
        missingFreight ? null : parseFloat(formData.costAmount) || 0,
        shippingSourcePerKg ?? 0,
        parseFloat(formData.quantityPurchased) || 0,
        formData.costCurrency,
        rates,
        formData.type === 'Teaware'
    );
  }, [formData.costAmount, formData.quantityPurchased, formData.costCurrency, formData.type, rates, currentRate, heldOwnRateUsd, fallbackFreightUsd]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const value = e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value;
    setFormData({ ...formData, [e.target.name]: value });
  };

  const handleProductNameBlur = async () => {
    // Only auto-fill if we are creating a new item, we have a name, and lore is currently empty
    if (isEditMode || !formData.productName || formData.lore) return;

    try {
        // Search existing products for wisdom data (using the API)
        const products = await ensureProducts();
        const match = products
            .filter((p: any) => p.productName?.toLowerCase() === formData.productName.toLowerCase() && p.lore)
            .sort((a: any, b: any) => (b.isCustomWisdom ? 1 : 0) - (a.isCustomWisdom ? 1 : 0))[0];

        if (match) {
            autoFillSnapshotRef.current = formData;
            const tastingNotes = Array.isArray(match.tastingNotes) ? match.tastingNotes : [];
            setFormData(prev => ({
                ...prev,
                lore: match.lore || prev.lore,
                tastingNotes: tastingNotes.length ? tastingNotes.join(', ') : prev.tastingNotes,
                isCustomWisdom: !!match.isCustomWisdom,
                showWisdom: !!match.showWisdom,
                processingNotes: match.processingNotes || prev.processingNotes,
                terroir: match.terroir || prev.terroir,
                mood: match.mood || prev.mood,
                experience: match.experience || prev.experience,
            }));
            setAutoFillSource(match.productName || formData.productName);
        }
    } catch (err) {
        console.error("Memory bank check failed:", err);
    }
  };

  const [wisdomOpen, setWisdomOpen] = useState(false);
  // O-P0-1: collapsible sections beneath the essentials block
  const [namingOpen, setNamingOpen] = useState(false);
  const [stockDetailsOpen, setStockDetailsOpen] = useState(false);
  const [legacyNotesOpen, setLegacyNotesOpen] = useState(false);
  const [showDraftBanner, setShowDraftBanner] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [costError, setCostError] = useState(false);
  const [shippingError, setShippingError] = useState(false);
  useEffect(() => { if (!isOpen || currentRate !== null) setShippingError(false); }, [isOpen, currentRate]);
  const [autoFillSource, setAutoFillSource] = useState<string | null>(null);
  const autoFillSnapshotRef = useRef<typeof formData | null>(null);

  // #42: Show restore banner when opening a new product form and a draft exists
  useEffect(() => {
    if (isOpen && !initialData && draftProduct && Object.keys(draftProduct).length > 0) {
      setShowDraftBanner(true);
    } else {
      setShowDraftBanner(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // #42: Debounced auto-save draft (only for new products, not edits)
  useEffect(() => {
    if (!isOpen || initialData) return;
    const timer = setTimeout(() => {
      setDraftProduct({ ...formData } as unknown as Partial<Product>);
    }, 2000);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData, isOpen]);

  const { editPhoto, photoEditor } = usePhotoEditor();
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = await editPhoto(e.target.files?.[0]);
    if (!file) return;

    setUploading(true);
    try {
      const url = await api.uploadImage(file);
      setFormData(prev => ({ ...prev, imageUrl: url }));

    } catch (err: any) {
      console.error("Upload Error:", err);
      showToast(`Image upload failed: ${err.message}`, 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = () => {
    setFormData(prev => ({ ...prev, imageUrl: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    /* A blank cost is refused here rather than sent as zero. `parseFloat('')`
       is NaN and `NaN || 0` is 0, so the natural conversion turned "he did not
       fill this in" into "the tea was free" and the shelf priced it at zero
       times three. A missing cost looks exactly like a cheap tea, which is why
       nothing about it read as a fault. The worker refuses it too; this is so
       the refusal lands on the field instead of as an error toast. */
    if (formData.costAmount.trim() === '') {
      setCostError(true);
      showToast('What did this cost? Enter 0 if it was a gift.', 'error');
      document.getElementById('product-cost-input')?.focus();
      return;
    }
    /* A held own rate is stored in the tea's cost currency, so a changed
       currency carries the same dollars across; it needs that conversion. */
    const currencyChanged = heldOwnRate !== null && !sameCurrency(initialData?.costCurrency, formData.costCurrency);
    if (currencyChanged && heldOwnRate !== 0 && (heldOwnRateUsd === null || currentRate === null)) {
      setShippingError(true);
      return;
    }
    setLoading(true);

    try {
        /* New teas carry no rate of their own (NULL: follow the service or the
           shop default). An edit leaves the stored rate alone, sends NULL only
           for Clear, and converts it only when the cost currency changed. */
        const freightField = ownRateCleared ? { shipping_rate_per_kg: null }
          : currencyChanged ? { shipping_rate_per_kg: heldOwnRate === 0 ? 0 : heldOwnRateUsd! * currentRate! }
          : isEditMode ? {}
          : { shipping_rate_per_kg: null };

        const payload = {
            type: formData.type,
            form: formData.form || null,
            given_name: formData.givenName,
            chinese_name: formData.chineseName,
            product_name: formData.productName,
            year: formData.year ? parseInt(formData.year) : null,
            origin_country: formData.originCountry,
            origin_region: formData.originRegion,
            ...(formData.stockGrams.trim() === '' ? {} : formData.type === 'Teaware' ? {quantity_units:enteredNumber(formData.stockGrams)} : {stock_grams:enteredNumber(formData.stockGrams)}),
            quantity_purchased: enteredNumber(formData.quantityPurchased) ?? 0,
            /* Not `parseFloat(x) || 0`: that is the conversion that turns a
               blank into a free tea. The field is required above, so this only
               ever carries what was actually typed, 0 included. */
            cost_amount: enteredNumber(formData.costAmount),
            ...freightField,
            cost_currency: formData.costCurrency,
            vendor: formData.vendor,
            description: formData.description,
            image_url: formData.imageUrl || null,
            additional_images: formData.additionalImages.length > 0 ? formData.additionalImages : null,
            status: formData.status,
            fixed_retail_price_usd: formData.fixedRetailPriceUSD ? parseFloat(formData.fixedRetailPriceUSD) : null,
            is_personal: formData.isPersonal,
            can_reorder: formData.canReorder,
            is_public: formData.isPublic,
            // is_featured is no longer set at creation time; star the tea after
            // creation to add it to the Featured shop collection instead.
            is_curated: formData.isCurated,
            lore: formData.lore,
            tasting_notes: formData.tastingNotes.split(',').map(n => n.trim()).filter(n => n),
            tasting: Object.keys(tastingData).length > 0 ? tastingData : undefined,
            // Only an explicit tasting editor save speaks in the owner's voice.
            // Untouched imported tasting keeps its existing provenance.
            tasting_source: productTastingSourceForSave(tastingData, initialData?.tastingSource, tastingExplicitlyEdited),
            is_custom_wisdom: formData.isCustomWisdom,
            show_wisdom: formData.showWisdom,
            processing_notes: formData.processingNotes,
            terroir: formData.terroir,
            mood: formData.mood,
            experience: formData.experience,
            tea_key: formData.teaKey || null,
            recheck_stock: formData.recheckStock ? 1 : 0,
            in_transit: formData.inTransit ? 1 : 0,
            in_transit_grams: formData.inTransit && formData.inTransitGrams ? parseInt(formData.inTransitGrams) : null,
            in_transit_eta: formData.inTransit && formData.inTransitEta ? formData.inTransitEta : null,
            low_stock_threshold: formData.lowStockThreshold ? parseInt(formData.lowStockThreshold) : null,
            session_reserve_grams: (formData.type !== 'Teaware' && formData.sessionReserveGrams) ? parseInt(formData.sessionReserveGrams) : null,
            ...(isPlatformAccount ? {
              wholesale_price: formData.wholesalePrice ? parseFloat(formData.wholesalePrice) : null,
              catalog_visible: formData.catalogVisible ? 1 : 0,
            } : {}),
        };

        let productId: string | undefined;

        if (isEditMode && initialData) {
            await api.products.updateByDomain(initialData.id, payload);
            productId = initialData.id;
        } else {
            const created = await api.products.create(payload);
            productId = created?.id;
        }

        // Link product to vendor customer
        if (productId && formData.vendor) {
            // Re-fetch customers to get any newly created vendor
            let vendorCustomer = customers.find(
              c => c.name.toLowerCase() === formData.vendor.toLowerCase()
            );
            if (!vendorCustomer) {
              try {
                const fresh = await api.customers.list();
                vendorCustomer = fresh?.find(
                  (c: any) => c.name?.toLowerCase() === formData.vendor.toLowerCase()
                );
              } catch { /* ignore */ }
            }
            if (vendorCustomer?.id) {
              try {
                await api.customers.linkProduct(vendorCustomer.id, productId);
              } catch (err) {
                // Link may already exist
                console.debug('Link product to vendor:', err);
              }
            }
        }

        setDraftProduct(null);
        onSuccess(productId);
        onClose();
    } catch (error: any) {
        console.error("Save Error:", error);
        showToast(`Failed to save product: ${error.message || 'Unknown error'}`, 'error');
    } finally {
        setLoading(false);
    }
  };

  if (!isOpen) return null;

  // Reusable input styles: warm tones only, zero grey
  const inputStyle = "w-full bg-transparent border-b border-tea-border rounded-none px-0 py-1.5 text-sm font-sans text-tea-text outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg focus:border-tea-accent-sub transition-colors placeholder-tea-text-sec";
  const selectStyle = "w-full bg-transparent border-b border-tea-border rounded-none appearance-none px-0 py-1.5 text-sm text-tea-text outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg focus:border-tea-accent-sub transition-colors cursor-pointer font-sans";
  const labelStyle = "block text-xs uppercase tracking-wider text-tea-gold/70 mb-1 flex items-center gap-1 font-bold";
  const wisdomInputStyle = "w-full bg-transparent border border-tea-border rounded-xl px-3 py-2.5 text-sm text-tea-text outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg focus:border-tea-gold placeholder-tea-text-sec transition-colors font-sans";

  return (
    <div
        ref={focusTrapRef}
        role="dialog"
        aria-modal="true"
        aria-label={initialData ? 'Edit product' : 'Add new product'}
        className="fixed inset-0 sidebar-inset z-modal flex items-stretch bg-tea-bg/90 backdrop-blur-md animate-in fade-in duration-200"
        onClick={handleClose}
    >
      <div
        className="bg-tea-surface border-x border-tea-border w-full flex flex-col overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >

        {/* Header */}
        <div className="px-6 py-3.5 border-b border-tea-border flex justify-between items-center bg-tea-bg/50 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-tea-surface border border-tea-border rounded-full">
              <Edit className="text-tea-gold" size={16} />
            </div>
            <div>
              <h2 className="text-lg font-serif text-tea-text">{isEditMode ? 'Edit item' : 'New item'}</h2>
            </div>
          </div>
          <button onClick={handleClose} aria-label="Close" className="text-tea-text-sec hover:text-tea-text transition-colors p-1.5 hover:bg-tea-bg rounded-full">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Auto-fill from existing record banner */}
        {autoFillSource && !isEditMode && (
          <div className="px-6 py-2.5 bg-tea-accent-sub/30 border-b border-tea-border flex items-center justify-between gap-4 shrink-0">
            <span className="text-xs text-tea-text-sec">
              Filled from existing record: <span className="text-tea-text font-bold">{autoFillSource}</span>
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (autoFillSnapshotRef.current) {
                    setFormData(autoFillSnapshotRef.current);
                    autoFillSnapshotRef.current = null;
                  }
                  setAutoFillSource(null);
                }}
                className="text-xs font-bold text-tea-gold hover:text-tea-gold/80 uppercase tracking-wider transition-colors"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={() => { setAutoFillSource(null); autoFillSnapshotRef.current = null; }}
                aria-label="Dismiss"
                className="text-xs text-tea-text-sec hover:text-tea-text uppercase tracking-wider transition-colors"
              >
                Keep
              </button>
            </div>
          </div>
        )}

        {/* #42: Draft restore banner */}
        {showDraftBanner && !isEditMode && (
          <div className="px-6 py-2.5 bg-tea-gold/10 border-b border-tea-border flex items-center justify-between gap-4 shrink-0">
            <span className="text-xs text-tea-text-sec">You have an unsaved draft. Restore?</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (draftProduct) {
                    setFormData(prev => ({ ...prev, ...(draftProduct as unknown as typeof prev) }));
                  }
                  setShowDraftBanner(false);
                }}
                className="text-xs font-bold text-tea-gold hover:text-tea-gold/80 uppercase tracking-wider transition-colors"
              >
                Restore
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftProduct(null);
                  setShowDraftBanner(false);
                }}
                className="text-xs text-tea-text-sec hover:text-tea-text uppercase tracking-wider transition-colors"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Content, O-P0-1: essentials block + 3 collapsed expanders */}
        <form id="add-product-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain custom-scrollbar">
          <div className="max-w-3xl mx-auto p-5 lg:p-8 space-y-6">

          {/* ── ESSENTIALS: six fields that make a usable, sellable tea ── */}
          <section aria-label="Essentials" className="space-y-5">

            {/* 1. Photo */}
            <div>
              <label className={labelStyle}><ImageIcon size={9} /> Photo</label>
              {!formData.imageUrl ? (
                <div className="relative mt-1">
                  {photoEditor}
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileUpload} className="hidden" id="img-upload" />
                  <label
                    htmlFor="img-upload"
                    className={`flex items-center justify-center gap-2 w-full border border-dashed border-tea-border rounded-xl p-3 cursor-pointer hover:bg-tea-gold/5 transition-all text-sm ${uploading ? 'opacity-50 pointer-events-none' : ''}`}
                  >
                    {uploading ? <Loader2 className="animate-spin text-tea-gold" size={16} /> : <Upload className="text-tea-text-sec" size={16} />}
                    <span className="text-xs text-tea-text-sec font-mono">{uploading ? 'Uploading...' : 'Click to Upload Image'}</span>
                  </label>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 p-2 bg-tea-bg/50 border border-tea-border rounded-xl hover:bg-tea-gold/5 transition-colors mt-1">
                    <div className="w-20 h-20 md:w-24 md:h-24 rounded overflow-hidden bg-tea-bg border border-tea-border shrink-0 cursor-pointer">
                      <ImageThumbnail src={formData.imageUrl} type={formData.type} />
                    </div>
                    <div className="flex-1 overflow-hidden">
                      <p className="text-xs text-tea-text-sec font-mono truncate">{formData.imageUrl}</p>
                    </div>
                    <button type="button" onClick={handleRemoveImage} className="p-1.5 text-tea-text-sec hover:text-tea-gold hover:bg-tea-bg transition-colors" title="Remove Image">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="mt-2 flex gap-2 flex-wrap">
                    {formData.additionalImages.map((url, idx) => (
                      <div key={idx} className="relative w-16 h-16 rounded overflow-hidden border border-tea-border group">
                        <img src={url} alt="" className="w-full h-full object-cover" loading="lazy" />
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({
                            ...prev,
                            additionalImages: prev.additionalImages.filter((_, i) => i !== idx),
                          }))}
                          className="absolute inset-0 bg-tea-bg/70 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                          aria-label="Remove image"
                        >
                          <Trash2 size={12} className="text-tea-text" />
                        </button>
                      </div>
                    ))}
                    <label className="w-16 h-16 rounded border border-dashed border-tea-border flex items-center justify-center cursor-pointer hover:bg-tea-gold/5 transition-colors" title="Add another photo">
                      <Upload size={14} className="text-tea-text-sec" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = await editPhoto(e.target.files?.[0]);
                          if (!file) return;
                          try {
                            const url = await api.uploadImage(file);
                            setFormData(prev => ({
                              ...prev,
                              additionalImages: [...prev.additionalImages, url],
                            }));
                          } catch (err: any) {
                            showToast(`Upload failed: ${err.message}`, 'error');
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </>
              )}
            </div>

            {/* 2. Product Name */}
            <div>
              <label className={labelStyle} htmlFor="product-name-input"><Tag size={9} aria-hidden="true" /> Product Name *</label>
              <input
                id="product-name-input"
                name="productName"
                required
                aria-required="true"
                aria-invalid={nameError || undefined}
                aria-describedby={nameError ? 'product-name-error' : undefined}
                value={formData.productName}
                onChange={(e) => { handleChange(e); if (nameError && e.target.value.trim()) setNameError(false); }}
                onBlur={handleProductNameBlur}
                autoComplete="off"
                onFocus={(e) => { setTimeout(() => { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300); }}
                className={inputStyle}
                placeholder="e.g. Alishan High Mountain"
              />
              {nameError && (
                <p id="product-name-error" className="text-ui-11 text-tea-gold mt-1">Product name is required to save.</p>
              )}
            </div>

            {/* 3. Type */}
            <div>
              <label className={labelStyle}><Layers size={9} /> Type *</label>
              <select
                name="type" value={formData.type} onChange={handleChange}
                className={selectStyle}
              >
                {[...INVENTORY_TEA_TYPES, ...NON_TEA_TYPES].map(t => <option key={t} value={t} className="bg-tea-surface text-tea-text">{t}</option>)}
              </select>
            </div>

            {/* 4. Cost, currency + amount + weight + shipping → True Cost */}
            <section aria-labelledby="cost-heading" className="pt-4 border-t border-tea-border">
              <div className="flex items-baseline justify-between mb-4">
                <h3 id="cost-heading" className="text-base font-serif italic text-tea-text">Cost</h3>
                <span className="text-ui-10 uppercase tracking-[0.15em] text-tea-text-sec">Per gram, all-in</span>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className={labelStyle}>Batch cost</label>
                  <div className="flex items-baseline gap-1.5 border-b border-tea-border focus-within:border-tea-accent-sub transition-colors">
                    <select
                      name="costCurrency" value={formData.costCurrency} onChange={handleChange}
                      aria-label="Cost currency"
                      className="bg-transparent appearance-none text-ui-11 text-tea-gold font-bold outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg cursor-pointer uppercase tracking-[0.15em] shrink-0"
                    >
                      <option value="USD" className="bg-tea-surface text-tea-text">USD</option>
                      <option value="NT" className="bg-tea-surface text-tea-text">NT</option>
                      <option value="Yuan" className="bg-tea-surface text-tea-text">Yuan (CNY)</option>
                      <option value="IDR" className="bg-tea-surface text-tea-text">IDR</option>
                      <option value="JPY" className="bg-tea-surface text-tea-text">Yen (JPY)</option>
                      <option value="MYR" className="bg-tea-surface text-tea-text">MYR</option>
                    </select>
                    <input
                      id="product-cost-input"
                      name="costAmount" type="number" step="0.01" value={formData.costAmount}
                      onChange={(e) => { handleChange(e); if (costError && e.target.value.trim()) setCostError(false); }}
                      required
                      aria-required="true"
                      aria-invalid={costError || undefined}
                      className="flex-1 min-w-0 bg-transparent py-1.5 text-sm text-tea-text outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg placeholder-tea-text-sec tabular-nums text-right"
                      // Not "0.00". A zero placeholder in an empty required
                      // field reads as a value already sitting there, which is
                      // the confusion this whole rule exists to end.
                      placeholder="required"
                      inputMode="decimal"
                      onFocus={(e) => { setTimeout(() => { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300); }}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelStyle}>{formData.type === 'Teaware' ? 'Units purchased' : 'Weight (g)'}</label>
                  <input
                    name="quantityPurchased" type="number" min="0" step={formData.type === 'Teaware' ? 1 : 'any'} value={formData.quantityPurchased} onChange={handleChange}
                    className={`${inputStyle} tabular-nums text-right`}
                    placeholder="0"
                    inputMode="decimal"
                    onFocus={(e) => { setTimeout(() => { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300); }}
                  />
                </div>
                <div>
                  {/* Freight is read here, never typed (Adrian, 2026-11-27): rates
                      live in Logistics on the Purchases page, and a tea picks the
                      service it travels by on its own page. */}
                  <span className={labelStyle}>Freight (USD per kg)</span>
                  <div data-testid="product-freight-readout" className={`${inputStyle} tabular-nums text-right text-tea-text-sec`}>
                    {heldOwnRate !== null
                      ? (heldOwnRateUsd === null ? '—' : `$${heldOwnRateUsd.toFixed(2)}`)
                      : fallbackFreightText}
                  </div>
                  <p className="mt-1 text-ui-12 text-tea-text-sec">
                    {heldOwnRate !== null ? <>This tea's own rate.{' '}
                      <button type="button" className="tap-target text-tea-gold" onClick={() => { setOwnRateCleared(true); setShippingError(false); }}>
                        Clear, use {initialData?.freightSource && initialData.freightSource !== 'shop' ? 'its service' : 'the shop default'} at {fallbackFreightText}
                      </button></>
                      : ownRateCleared ? 'Cleared. It follows its service or the shop default once saved.'
                      : initialData?.freightSource && initialData.freightSource !== 'shop' ? 'Follows its logistics service. Rates are set in Logistics.'
                      : 'Follows the shop default until it travels by a service. Rates are set in Logistics.'}
                  </p>
                  {shippingError && <p id="product-shipping-error" role="alert" className="mt-1 text-ui-12 text-tea-text-sec">An exchange rate for {formData.costCurrency} is needed to carry this tea's own freight rate across. Clear it, or keep the old currency.</p>}
                </div>
              </div>

              {/* True cost, large and confident */}
              <div className="mt-5 flex items-end justify-between gap-4">
                <div>
                  <div className="text-ui-10 uppercase tracking-[0.15em] text-tea-text-sec mb-0.5">True cost</div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-serif text-tea-gold tabular-nums">{calc.rateUsed > 0 ? `$${calc.trueCostUSD.toFixed(3)}` : '—'}</span>
                    <span className="text-xs text-tea-text-sec font-serif italic">per gram</span>
                  </div>
                </div>
                <div className="text-right text-ui-10 text-tea-text-sec space-y-0.5">
                  <div><span className="tabular-nums">{calc.rateUsed > 0 ? calc.costPerGramSource.toFixed(3) : '—'}</span> <span className="uppercase tracking-[0.15em]">{formData.costCurrency}</span>/g source</div>
                  <div>FX <span className="tabular-nums">{calc.rateUsed > 0 ? calc.rateUsed : '—'}</span></div>
                </div>
              </div>

              {/* Retail */}
              <div className="mt-5 pt-4 border-t border-tea-border">
                <div className="flex items-baseline justify-between mb-1.5">
                  <label htmlFor="retail-input" className={labelStyle}>Retail USD/g</label>
                  <button
                    type="button"
                    onClick={() => {
                      if (calc.suggestedRetailUSD > 0) {
                        setFormData(prev => ({ ...prev, fixedRetailPriceUSD: calc.suggestedRetailUSD.toFixed(2) }));
                      }
                    }}
                    disabled={calc.suggestedRetailUSD <= 0}
                    className="text-ui-10 uppercase tracking-[0.15em] text-tea-gold/80 hover:text-tea-gold disabled:opacity-40 disabled:cursor-default transition-colors"
                  >
                    Use 3× <span className="tabular-nums">{calc.rateUsed > 0 ? `$${calc.suggestedRetailUSD.toFixed(2)}` : '—'}</span>
                  </button>
                </div>
                <div className="flex items-baseline gap-1.5 border-b border-tea-border focus-within:border-tea-accent-sub transition-colors">
                  <span className="text-sm text-tea-text-sec font-serif">$</span>
                  <input
                    id="retail-input"
                    name="fixedRetailPriceUSD" type="number" inputMode="decimal" step="0.01" value={formData.fixedRetailPriceUSD} onChange={handleChange}
                    onFocus={(e) => { setTimeout(() => { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300); }}
                    className={`flex-1 min-w-0 bg-transparent py-1.5 text-sm tabular-nums text-right outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg placeholder-tea-text-sec ${
                      formData.fixedRetailPriceUSD && parseFloat(formData.fixedRetailPriceUSD) < calc.trueCostUSD
                        ? 'text-tea-gold font-bold' : 'text-tea-text'
                    }`}
                    placeholder={calc.suggestedRetailUSD > 0 ? calc.suggestedRetailUSD.toFixed(2) : '0.00'}
                  />
                </div>
                {formData.fixedRetailPriceUSD && parseFloat(formData.fixedRetailPriceUSD) < calc.trueCostUSD && (
                  <p className="text-ui-11 text-tea-gold mt-1 italic">Retail is below true cost.</p>
                )}
              </div>

              {/* Wholesale, platform accounts only */}
              {isPlatformAccount && (
                <div className="mt-4">
                  <label htmlFor="wholesale-input" className={labelStyle}>Wholesale USD/g</label>
                  <input
                    id="wholesale-input"
                    type="number"
                    step="0.0001"
                    value={formData.wholesalePrice}
                    onChange={e => setFormData(prev => ({ ...prev, wholesalePrice: e.target.value }))}
                    placeholder="0.0000"
                    className={`${inputStyle} tabular-nums text-right`}
                  />
                </div>
              )}
            </section>

            {/* 5. Stock (current grams) */}
            <div>
              <label className={labelStyle}>{formData.type === 'Teaware' ? 'Stock (units)' : 'Stock (grams)'}</label>
              <input
                name="stockGrams" type="number" min="0" step={formData.type === 'Teaware' ? 1 : 'any'} value={formData.stockGrams} onChange={handleChange}
                className={`${inputStyle} tabular-nums text-right`}
                placeholder="0"
                inputMode="numeric"
              />
            </div>

          </section>

          {/* ── EXPANDER 1: Naming & origin ── */}
          <ExpanderSection
            title="Naming & origin"
            open={namingOpen}
            onToggle={() => setNamingOpen(!namingOpen)}
            hasContent={!!(formData.givenName || formData.chineseName || formData.form || formData.year || formData.originRegion || formData.vendor || formData.description)}
          >
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelStyle}>Given name</label>
                <input name="givenName" value={formData.givenName} onChange={handleChange} autoComplete="off" onFocus={(e) => { setTimeout(() => { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300); }} className={inputStyle} placeholder="e.g. Mist Walker" />
              </div>
              <div>
                <label className={labelStyle}>Chinese name</label>
                <input name="chineseName" value={formData.chineseName} onChange={handleChange} autoComplete="off" onFocus={(e) => { setTimeout(() => { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300); }} className={inputStyle} placeholder="e.g. 阿里山" />
              </div>
              <div>
                <label className={labelStyle}>Form</label>
                <select
                  name="form" value={formData.form} onChange={handleChange}
                  className={selectStyle}
                >
                  <option value="" className="bg-tea-surface text-tea-text">Not set</option>
                  {['Loose', 'Cake', 'Tuo', 'Brick', 'Rolled', 'Ball', 'Powder', 'Bag', 'Other'].map(f => (
                    <option key={f} value={f} className="bg-tea-surface text-tea-text">{f}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelStyle}>Year</label>
                <input name="year" type="number" inputMode="numeric" value={formData.year} onChange={handleChange} className={inputStyle} placeholder="YYYY" />
              </div>
              <div>
                <label className={labelStyle}><Globe size={9} /> Origin Region</label>
                <input name="originRegion" value={formData.originRegion} onChange={handleChange} autoComplete="off" onFocus={(e) => { setTimeout(() => { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300); }} className={inputStyle} placeholder="e.g. Nantou, Taiwan" />
              </div>
              <div>
                <label className={labelStyle}>Source</label>
                <VendorPicker
                  product={formData}
                  value={formData.vendor}
                  onChange={(name) => setFormData(prev => ({ ...prev, vendor: name }))}
                  className={inputStyle}
                />
              </div>
            </div>
            <div>
              <label className={labelStyle}><FileText size={9} /> Private Admin Notes</label>
              <textarea
                name="description" value={formData.description} onChange={handleChange} rows={3}
                className={`${wisdomInputStyle} resize-vertical max-h-[200px] md:max-h-none overflow-y-auto`}
                placeholder="Private notes (e.g. Bought from Mr. Chen's son, needs 6 months rest)..."
              />
            </div>
          </ExpanderSection>

          {/* ── EXPANDER 2: Story & lore (existing wisdom block) ── */}
          <section className="border-t border-tea-border pt-4">
            <div className="flex items-center justify-between mb-4">
              <button
                type="button"
                onClick={() => setWisdomOpen(!wisdomOpen)}
                aria-expanded={wisdomOpen}
                className="flex items-center gap-2 group"
              >
                <ChevronDown size={14} className={`text-tea-gold/70 transition-transform duration-200 ${wisdomOpen ? '' : '-rotate-90'}`} />
                <Star size={12} className="text-tea-gold" />
                <span className="text-sm font-serif italic text-tea-text group-hover:text-tea-gold transition-colors">Story & lore</span>
                {!wisdomOpen && (formData.lore || formData.terroir || formData.mood || formData.experience || formData.processingNotes || formData.tastingNotes || formData.teaKey || flattenTastingNotes(tastingData).length > 0) && (
                  <span aria-label="has content" className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-tea-gold/70" />
                )}
              </button>
              {wisdomOpen && (
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer group/toggle">
                    <div className="relative">
                      <input type="checkbox" name="showWisdom" checked={formData.showWisdom} onChange={handleChange} className="peer sr-only" />
                      <div className={`block w-7 h-3.5 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-tea-gold/50 peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-tea-bg ${formData.showWisdom ? 'bg-tea-gold/30' : 'bg-tea-border'}`}></div>
                      <div className={`absolute left-0.5 top-0.5 bg-tea-text w-2.5 h-2.5 rounded-full transition-transform ${formData.showWisdom ? 'translate-x-3.5 bg-tea-gold' : ''}`}></div>
                    </div>
                    <span className="text-ui-10 uppercase tracking-wider text-tea-text-sec group-hover/toggle:text-tea-text transition-colors">Show publicly</span>
                  </label>
                </div>
              )}
            </div>

            {wisdomOpen && (
              <div className="space-y-4">
                {/* Lore */}
                <div>
                  <div className="mb-1.5">
                    <label className={labelStyle}>Lore (History & Terroir)</label>
                  </div>
                  <textarea
                    name="lore" value={formData.lore}
                    onChange={(e) => { handleChange(e); setFormData(prev => ({ ...prev, isCustomWisdom: true })); }}
                    rows={8}
                    className={`${wisdomInputStyle} resize-y min-h-[120px] max-h-[400px] font-serif leading-relaxed`}
                    placeholder="Legend says these bushes were draped in imperial red robes..."
                  />
                  {formData.lore && (
                    <div className="text-ui-9 text-tea-text-dim text-right mt-0.5">{formData.lore.length} chars</div>
                  )}
                </div>

                {/* Tasting Taxonomy Picker */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className={`${labelStyle} mb-0`}>Tasting notes</label>
                    {(() => {
                      const hasTerms = flattenTastingNotes(tastingData).length > 0;
                      const isOwner = productTastingIsOwner(initialData?.tastingSource, tastingExplicitlyEdited);
                      if (!hasTerms) return null;
                      return isOwner ? (
                        <span className="text-ui-10 uppercase tracking-[0.15em] text-tea-gold" style={{ fontFamily: 'var(--font-display)' }}>
                          Tasted
                        </span>
                      ) : (
                        <span className="text-ui-10 uppercase tracking-[0.15em] text-tea-text-dim italic" style={{ fontFamily: 'var(--font-display)' }}>
                          Draft, not yet confirmed
                        </span>
                      );
                    })()}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTastingOpen(true)}
                    className="w-full flex items-center justify-between px-4 py-3 bg-tea-surface text-sm text-tea-text hover:bg-tea-elevated transition-colors"
                  >
                    <span style={{ fontFamily: 'var(--font-body)' }}>
                      {flattenTastingNotes(tastingData).length > 0
                        ? `${flattenTastingNotes(tastingData).length} notes selected`
                        : 'Open tasting session'}
                    </span>
                    <Edit size={14} className="text-tea-text-dim" />
                  </button>
                  {flattenTastingNotes(tastingData).length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {flattenTastingNotes(tastingData).slice(0, 6).map(termId => {
                        const Icon = resolveTermIcon(termId);
                        return (
                          <span key={termId} className="inline-flex items-center gap-1 text-ui-11 px-1.5 py-0.5 rounded-full bg-tea-gold/10 text-tea-gold">
                            <Icon size={10} />
                            {resolveTermLabel(termId)}
                          </span>
                        );
                      })}
                      {flattenTastingNotes(tastingData).length > 6 && (
                        <span className="text-ui-11 px-1.5 py-0.5 text-tea-text-dim">
                          +{flattenTastingNotes(tastingData).length - 6} more
                        </span>
                      )}
                    </div>
                  )}
                  {tastingOpen && (
                    <TastingSession
                      item={{
                        id: initialData?.id ?? 'new',
                        name: formData.givenName || formData.productName || 'New Tea',
                        type: formData.type,
                        image: formData.imageUrl || undefined,
                      }}
                      adminMode
                      initialData={tastingData}
                      onClose={() => setTastingOpen(false)}
                      onSave={(data) => { setTastingData(data); setTastingExplicitlyEdited(true); setTastingOpen(false); }}
                    />
                  )}
                </div>

                {/* Terroir */}
                <div>
                  <label className={labelStyle}>Terroir</label>
                  <textarea
                    name="terroir" value={formData.terroir}
                    onChange={(e) => { handleChange(e); setFormData(prev => ({ ...prev, isCustomWisdom: true })); }}
                    rows={3}
                    className={`${wisdomInputStyle} resize-y min-h-[60px] max-h-[200px] leading-relaxed`}
                    placeholder="High-altitude granite soils..."
                  />
                </div>

                {/* Mood Tags */}
                <div>
                  <label className={labelStyle}>Mood Tags <span className="text-tea-text-dim text-xs font-normal">(comma-separated)</span></label>
                  <input
                    type="text"
                    name="mood" value={formData.mood}
                    onChange={(e) => { handleChange(e); setFormData(prev => ({ ...prev, isCustomWisdom: true })); }}
                    className={wisdomInputStyle}
                    placeholder="calm, meditative, grounding"
                  />
                </div>

                {/* Experience */}
                <div>
                  <label className={labelStyle}>Experience description</label>
                  <textarea
                    name="experience" value={formData.experience}
                    onChange={(e) => { handleChange(e); setFormData(prev => ({ ...prev, isCustomWisdom: true })); }}
                    rows={5}
                    className={`${wisdomInputStyle} resize-y min-h-[80px] max-h-[300px] font-serif leading-relaxed`}
                    placeholder="A deeply centering tea. The heavy roast anchors the body..."
                  />
                </div>

                {/* Processing Notes */}
                <div>
                  <label className={labelStyle}>Processing / Craft Notes</label>
                  <textarea
                    name="processingNotes" value={formData.processingNotes}
                    onChange={(e) => { handleChange(e); setFormData(prev => ({ ...prev, isCustomWisdom: true })); }}
                    rows={3}
                    className={`${wisdomInputStyle} resize-y min-h-[60px] max-h-[200px] leading-relaxed`}
                    placeholder="Heavy charcoal roast over pine wood."
                  />
                </div>

                {/* Advanced sub-toggle: Legacy tasting notes */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setLegacyNotesOpen(!legacyNotesOpen)}
                    aria-expanded={legacyNotesOpen}
                    className="flex items-center gap-2 text-ui-11 uppercase tracking-wider text-tea-text-sec hover:text-tea-text transition-colors"
                  >
                    <ChevronDown size={12} className={`transition-transform duration-200 ${legacyNotesOpen ? '' : '-rotate-90'}`} />
                    <span>Advanced: legacy tasting notes</span>
                    {!legacyNotesOpen && formData.tastingNotes && (
                      <span aria-label="has content" className="inline-block w-1.5 h-1.5 rounded-full bg-tea-gold/70" />
                    )}
                  </button>
                  {legacyNotesOpen && (
                    <div className="mt-2">
                      <label className={labelStyle}>Legacy tasting notes (old format)</label>
                      <textarea
                        name="tastingNotes" value={formData.tastingNotes}
                        onChange={(e) => { handleChange(e); setFormData(prev => ({ ...prev, isCustomWisdom: true })); }}
                        rows={2}
                        className={`${wisdomInputStyle} resize-y min-h-[40px] max-h-[150px]`}
                        placeholder="Pine resin, dried longan, campfire"
                      />
                      <p className="text-tea-text-dim text-xs mt-1">Comma-separated. Use the Tasting Notes button above for new entries.</p>
                    </div>
                  )}
                </div>

                {/* Tea Key, cross-account review anchor */}
                <div className="pt-2 border-t border-tea-border">
                  <label className={labelStyle}>
                    Network tea key
                    <span className="text-tea-text-dim text-xs font-normal ml-2">for shared reviews across stores</span>
                  </label>
                  <input
                    type="text"
                    name="teaKey"
                    value={formData.teaKey}
                    onChange={handleChange}
                    className={wisdomInputStyle}
                    placeholder="silver-needle-fuding-2024"
                  />
                  <p className="text-tea-text-dim text-xs mt-1">
                    When partner stores tag their product with the same key, team members at both stores can share tasting notes on this tea.
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* ── EXPANDER 3: Stock details & flags ── */}
          <ExpanderSection
            title="Stock details & flags"
            open={stockDetailsOpen}
            onToggle={() => setStockDetailsOpen(!stockDetailsOpen)}
            hasContent={!!(formData.lowStockThreshold || formData.sessionReserveGrams || formData.recheckStock || formData.inTransit || formData.isPersonal || formData.canReorder || formData.isCurated || !formData.isPublic || (isPlatformAccount && formData.catalogVisible) || formData.status !== 'Active')}
          >
            <div>
              <label className={labelStyle}>Status</label>
              <select
                name="status" value={formData.status} onChange={handleChange}
                className={`w-full border-b appearance-none rounded-none px-0 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg text-sm font-bold bg-transparent cursor-pointer font-sans ${
                    formData.status === 'Draft' ? 'text-tea-text-sec border-tea-text-sec/30' :
                    formData.status === 'Sold Out' ? 'text-tea-text-sec border-tea-text-sec/30' :
                    'text-tea-gold border-tea-accent-sub'
                }`}
              >
                <option value="Active" className="bg-tea-surface text-tea-text">Active</option>
                <option value="Draft" className="bg-tea-surface text-tea-text">Draft</option>
                <option value="Sold Out" className="bg-tea-surface text-tea-text">Sold out</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelStyle}>Alert below</label>
                <input
                  name="lowStockThreshold" type="number" value={formData.lowStockThreshold} onChange={handleChange}
                  className={`${inputStyle} tabular-nums text-right`}
                  placeholder="0"
                  inputMode="numeric"
                />
              </div>
              {formData.type !== 'Teaware' && (
                <div>
                  <label className={labelStyle} title="Stock below this amount shows a low-availability warning on the shop.">Session reserve</label>
                  <input
                    name="sessionReserveGrams" type="number" value={formData.sessionReserveGrams} onChange={handleChange}
                    className={`${inputStyle} tabular-nums text-right`}
                    placeholder="0"
                    inputMode="numeric"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer group">
                <div className="relative">
                  <input type="checkbox" name="recheckStock" checked={formData.recheckStock} onChange={handleChange} className="peer sr-only" />
                  <div className={`w-3.5 h-3.5 rounded-md border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-tea-gold/50 peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-tea-bg ${formData.recheckStock ? 'bg-tea-gold border-tea-gold' : 'border-tea-border group-hover:border-tea-gold/40'}`}>
                    {formData.recheckStock && <svg className="w-3.5 h-3.5 text-tea-bg" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.5 7L6 9.5L10.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                  </div>
                </div>
                <span className="text-xs text-tea-text-sec group-hover:text-tea-text transition-colors">Flag for stock recheck</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer group">
                <div className="relative">
                  <input type="checkbox" name="inTransit" checked={formData.inTransit} onChange={handleChange} className="peer sr-only" />
                  <div className={`w-3.5 h-3.5 rounded-md border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-tea-gold/50 peer-focus-visible:ring-offset-1 peer-focus-visible:ring-offset-tea-bg ${formData.inTransit ? 'bg-tea-gold border-tea-gold' : 'border-tea-border group-hover:border-tea-gold/40'}`}>
                    {formData.inTransit && <svg className="w-3.5 h-3.5 text-tea-bg" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.5 7L6 9.5L10.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                  </div>
                </div>
                <span className="text-xs text-tea-text-sec group-hover:text-tea-text transition-colors">In transit</span>
              </label>

              {formData.inTransit && (
                <div className="mt-2 pl-5 grid grid-cols-2 gap-4 border-l border-tea-border">
                  <div>
                    <label className={labelStyle}>Qty in transit (g)</label>
                    <input
                      name="inTransitGrams" type="number" value={formData.inTransitGrams} onChange={handleChange}
                      className={`${inputStyle} tabular-nums text-right`}
                      placeholder="0" inputMode="numeric"
                    />
                  </div>
                  <div>
                    <label className={labelStyle}>Expected arrival</label>
                    <input
                      name="inTransitEta" type="date" value={formData.inTransitEta} onChange={handleChange}
                      className={inputStyle}
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className={labelStyle}>Flags</div>
              <div className="flex flex-wrap gap-1.5">
                <label className={`pill cursor-pointer select-none font-bold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tea-gold/50 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-tea-bg ${formData.isPersonal ? 'pill-active' : ''}`}>
                  <input type="checkbox" name="isPersonal" checked={formData.isPersonal} onChange={handleChange} className="sr-only" />
                  <UserCheck size={12} aria-hidden="true" /> Personal
                </label>
                <label className={`pill cursor-pointer select-none font-bold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tea-gold/50 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-tea-bg ${formData.canReorder ? 'pill-active' : ''}`}>
                  <input type="checkbox" name="canReorder" checked={formData.canReorder} onChange={handleChange} className="sr-only" />
                  <RefreshCw size={12} aria-hidden="true" /> Restockable
                </label>
                <label className={`pill cursor-pointer select-none font-bold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tea-gold/50 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-tea-bg ${formData.isPublic ? 'pill-active' : ''}`}>
                  <input type="checkbox" name="isPublic" checked={formData.isPublic} onChange={handleChange} className="sr-only" />
                  <Globe size={12} aria-hidden="true" /> Public
                </label>
                <label className={`pill cursor-pointer select-none font-bold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tea-gold/50 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-tea-bg ${formData.isCurated ? 'pill-active' : ''}`}>
                  <input type="checkbox" name="isCurated" checked={formData.isCurated} onChange={handleChange} className="sr-only" />
                  <Star size={12} aria-hidden="true" /> Curated
                </label>
                {isPlatformAccount && (
                  <label className={`pill cursor-pointer select-none font-bold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tea-gold/50 has-[:focus-visible]:ring-offset-1 has-[:focus-visible]:ring-offset-tea-bg ${formData.catalogVisible ? 'pill-active' : ''}`}>
                    <input type="checkbox" checked={formData.catalogVisible} onChange={e => setFormData(prev => ({ ...prev, catalogVisible: e.target.checked }))} className="sr-only" />
                    In Catalog
                  </label>
                )}
              </div>
            </div>
          </ExpanderSection>

          </div>
        </form>

        {/* Feature 26: Sourcing lineage, edit mode only when sourceCompassEntryId is set */}
        {isEditMode && initialData?.sourceCompassEntryId && (
          <div className="px-6 py-4 border-t border-tea-border">
            <div className="flex items-center gap-2 mb-3">
              <Compass size={13} className="text-tea-gold shrink-0" />
              <h3 className="text-xs uppercase tracking-wider text-tea-gold/70 font-bold">Field origin</h3>
            </div>
            {compassSourceLoading ? (
              <div className="flex items-center gap-2 text-tea-text-dim text-xs">
                <Loader2 size={13} className="animate-spin" />
                <span>Loading sourcing data…</span>
              </div>
            ) : compassSource ? (
              <div className="bg-tea-bg/50 border border-tea-border rounded-xl p-3 space-y-2 text-ui-12">
                {compassSource.vendorName && (
                  <div className="flex gap-2">
                    <span className="text-tea-text-dim w-20 shrink-0">Vendor</span>
                    <span className="text-tea-text-sec">{compassSource.vendorName}</span>
                  </div>
                )}
                {compassSource.origin && (
                  <div className="flex gap-2">
                    <span className="text-tea-text-dim w-20 shrink-0">Origin</span>
                    <span className="text-tea-text-sec">{compassSource.origin}</span>
                  </div>
                )}
                {compassSource.qualityRating != null && (
                  <div className="flex gap-2">
                    <span className="text-tea-text-dim w-20 shrink-0">Field rating</span>
                    <span className="text-tea-text-sec">{compassSource.qualityRating}/10</span>
                  </div>
                )}
                {compassSource.notes && (
                  <div className="flex gap-2">
                    <span className="text-tea-text-dim w-20 shrink-0">Notes</span>
                    <span className="text-tea-text-sec leading-relaxed line-clamp-3">{compassSource.notes}</span>
                  </div>
                )}
                <div className="pt-1">
                  <a
                    href={sharedTeaRecordHref(initialData.sourceCompassEntryId!)}
                    className="inline-flex items-center gap-1 text-tea-gold text-ui-11 hover:underline"
                  >
                    <ExternalLink size={10} />
                    The whole record
                  </a>
                </div>
              </div>
            ) : (
              <div className="text-xs text-tea-text-dim">
                Its record was not found.{' '}
                <a
                  href="/admin/stock?view=samples"
                  className="text-tea-gold hover:underline"
                >
                  Open Samples
                </a>
              </div>
            )}
          </div>
        )}

        {/* Stock History, edit mode only */}
        {isEditMode && initialData?.id && (
          <div className="px-6 py-4 border-t border-tea-border">
            <StockLedgerPanel
              productId={initialData.id}
              productName={formData.givenName || formData.productName || ''}
            />
          </div>
        )}

        {/* Network Reviews, edit mode only when tea_key is set */}
        {isEditMode && formData.teaKey && (
          <div className="px-6 py-4 border-t border-tea-border">
            <h3 className="text-xs uppercase tracking-wider text-tea-gold/70 font-bold mb-3">
              Network reviews
            </h3>
            <TeaReviewsPanel
              teaKey={formData.teaKey}
              productId={initialData?.id}
              productName={formData.givenName || formData.productName || ''}
              productType={formData.type || ''}
            />
          </div>
        )}

        {/* STICKY FOOTER */}
        <div className="px-6 pt-3.5 pb-nav-gap border-t border-tea-border flex justify-between gap-3 bg-tea-bg/50 backdrop-blur-sm shrink-0">
            <button type="button" onClick={handleClose} className="px-4 py-2.5 text-sm text-tea-text-sec hover:text-tea-text transition-colors">
                Cancel
            </button>
            <button
                type="button"
                onClick={() => {
                    if (!formData.productName.trim()) {
                        setNameError(true);
                        showToast('Product name is required.', 'error');
                        document.getElementById('product-name-input')?.focus();
                        return;
                    }
                    const form = document.getElementById('add-product-form') as HTMLFormElement | null;
                    if (form) form.requestSubmit();
                }}
                disabled={loading || uploading}
                className="btn-primary btn-primary-lg flex"
            >
                {loading || uploading ? <Loader2 className="animate-spin" size={14} aria-hidden="true" /> : <Save size={14} aria-hidden="true" />}
                <span>Save item</span>
            </button>
        </div>
      </div>
    </div>
  );
};
