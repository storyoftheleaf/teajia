import React, { useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useProducts } from '../../admin/hooks/useAdminData';
import { MiniEditSheet } from '../../admin/components/inventory/stock/MiniPageSheets';
import { buildProductUpdatePayload } from '../../admin/productUpdatePayload';
import type { Product } from '../../admin/types';
import { useStepParam } from '../../hooks/useStepParam';
import { refreshCommerceQueries } from '../../lib/refreshCommerce';
import { api } from '../../lib/api';
import { Figures } from './TeaSheetCard';

/** One step of − or +: a cent a gram, a dollar a piece. */
export const PRICE_STEP = { gram: 0.01, piece: 1 } as const;

/** The next hand-set price after one step, never below zero, to the cent. */
export function steppedPrice(current: number, direction: 1 | -1, step: number): number {
  return Math.max(0, Math.round((current + direction * step) * 100) / 100);
}

/**
 * What a customer pays, the biggest figure on the Tea details sheet, with − and +
 * under the thumb (Adrian, 2026-12-15: "a quick adjust to the end price that people
 * will pay also so I can manually adjust"). A step sets Stock's own fixed retail
 * price, which wins over cost ×3 with freight; tapping the price opens Stock's
 * retail sheet, where clearing returns it to the worked-out price.
 */
export function TeaShopPrice({ productId }: { productId?: string | null }) {
  const products = useProducts({ enabled: !!productId });
  const product = productId ? products.data?.find(candidate => candidate.id === productId) : undefined;
  const queryClient = useQueryClient();
  const [open, setOpen] = useStepParam('price');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  if (!productId || !product) return <div className="tea-shop-price" data-testid="tea-shop-price">
    <span className="tea-sheet-label">Shop price</span>
    <span className="tea-shop-price__none">Not in the shop yet</span>
  </div>;
  const piece = product.type === 'Teaware';
  const fixed = product.fixedRetailPriceUSD;
  const shown = fixed ?? product.pricePerGramUSD ?? null;
  const per = piece ? 'piece' : 'g';
  const step = piece ? PRICE_STEP.piece : PRICE_STEP.gram;
  const save = async (field: keyof Product, value: unknown) => {
    const payload = buildProductUpdatePayload(field, value);
    if (!payload) return;
    await api.products.updateByDomain(productId, payload);
    await refreshCommerceQueries(queryClient, undefined, { changedProductIds: [productId] });
  };
  const nudge = async (direction: 1 | -1) => {
    if (pending.current || shown == null) return;
    pending.current = true; setBusy(true); setError('');
    try { await save('fixedRetailPriceUSD', steppedPrice(Number(shown), direction, step)); }
    catch (cause) { setError(cause instanceof Error && cause.message ? cause.message : 'Not saved. Try again.'); }
    finally { pending.current = false; setBusy(false); }
  };
  const close = () => setOpen(null, { refine: true }); // history: refine
  return <div className="tea-shop-price" data-testid="tea-shop-price">
    <button type="button" className="tea-shop-price__read tap-target" onClick={() => setOpen('open')}
      aria-label={`Shop price${shown != null ? ` ${Number(shown).toFixed(2)} USD per ${per}` : ''}${fixed != null ? ', your price' : ''}. Change`}>
      <span className="tea-sheet-label">Shop price{fixed != null ? ' · yours' : ''}</span>
      <span className="tea-shop-price__figure">{shown == null ? 'Add' : <><Figures>{`$${Number(shown).toFixed(2)}`}</Figures><span className="tea-shop-price__per">/{per}</span></>}</span>
    </button>
    {shown != null && <span className="tea-shop-price__steps">
      <button type="button" className="tea-shop-price__step" disabled={busy || Number(shown) <= 0} aria-label={`Lower the price by ${piece ? '1 dollar' : '1 cent a gram'}`} onClick={() => void nudge(-1)}><Minus size={18} aria-hidden="true" /></button>
      <button type="button" className="tea-shop-price__step" disabled={busy} aria-label={`Raise the price by ${piece ? '1 dollar' : '1 cent a gram'}`} onClick={() => void nudge(1)}><Plus size={18} aria-hidden="true" /></button>
    </span>}
    {error && <p role="alert" className="tea-shop-price__error">{error}</p>}
    {open === 'open' && <MiniEditSheet product={product} field="fixedRetailPriceUSD" onSave={save} onClose={close} />}
  </div>;
}
