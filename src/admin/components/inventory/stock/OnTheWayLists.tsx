import type { ReactNode } from 'react';
import { SupplierLine } from '../../../../components/shared/SupplierLine';
import { ThumbImage } from '../../../../components/shared/ThumbImage';
import { TeaWideCard } from '../../../../components/tea/TeaWideCard';
import type { Product } from '../../../types';
import { amountWords, NO_SUPPLIER } from '../onTheWay';
import { splitItemCode } from '../sampleRows';
import { costWords } from './OnTheWayPanel';
import { WayAmountField, type OnTheWay, type WayProduct } from './OnTheWay';

// On the way as cards, and as the phone's list. The table is Stock's own.

type Lines = Pick<OnTheWay, 'cell' | 'mark' | 'head'> & { onOpen: (product: Product) => void };
const nameOf = (product: Product) => splitItemCode(product.givenName || product.productName).name || 'Unnamed tea';

function Figures({ product, cell }: { product: Product; cell: OnTheWay['cell'] }) {
  const { way } = product as WayProduct;
  const amount = way && amountWords(way.parts);
  return <>
    {way?.step === 'next' && way.parts[0]?.entryId ? <WayAmountField row={way} /> : amount ? <strong>{amount}</strong> : null}
    {way && costWords(way.parts) ? <span>{costWords(way.parts)}</span> : null}
    {way?.step === 'next' ? null : <><span>{cell('wayOrdered', product)?.content}</span><span className="tea-wide-end">{cell('wayStep', product)?.content}</span></>}
  </>;
}

export function WayCards({ products, openId, cell, mark, onOpen }: Lines & { products: readonly Product[]; openId?: string | null }) {
  return <div className="tea-wide-grid" data-testid="way-card-grid">
    {products.map(product => <TeaWideCard key={product.id} testId={`way-card-${product.id}`} glideId={product.id}
      label={nameOf(product)} teaType={product.type} selected={openId === product.id} onOpen={() => onOpen(product)} chineseName={product.chineseName}
      photo={product.imageUrl ? <ThumbImage src={product.imageUrl} size={240} alt="" /> : undefined}
      kind={product.type === 'Teaware' ? product.form : product.type} year={product.year || undefined}
      name={<button type="button" onClick={() => onOpen(product)}>{nameOf(product)}</button>}
      note={mark(product)}
      figures={<Figures product={product} cell={cell} />} />)}
  </div>;
}

/** By supplier, two short lines a tea: its name and amount, then when, how much and its step. */
export function WayPhoneList({ products, cell, mark, head, onOpen, onSupplier }: Lines & { products: readonly Product[]; onSupplier: (label: string) => void }) {
  const groups = new Map<string, Product[]>();
  for (const product of products) {
    const key = product.vendor?.trim() || NO_SUPPLIER;
    groups.set(key, [...(groups.get(key) ?? []), product]);
  }
  // The same order as the table's boxes: by name, the unnamed last.
  const listed = [...groups].sort(([a], [b]) => Number(a === NO_SUPPLIER) - Number(b === NO_SUPPLIER) || a.localeCompare(b));
  return <div data-testid="way-phone-list">
    {listed.map(([key, teas]) => {
      const top = head(key);
      const name = key === NO_SUPPLIER ? 'Unknown supplier' : key;
      return <section key={key} aria-label={name}>
        <div className="pl-2"><SupplierLine plain name={name} onToggle={() => onSupplier(key)} meta={top?.summary[0]} actions={top?.action} /></div>
        <ul>{teas.map(product => {
          const { way } = product as WayProduct;
          const facts: ReactNode[] = [cell('wayOrdered', product)?.content, way && costWords(way.parts), mark(product)].filter(Boolean);
          return <li key={product.id} data-product-id={product.id} className="flex items-center gap-3 border-b border-tea-border px-3 py-1">
            <button type="button" className="min-h-tap min-w-0 flex-1 text-left" onClick={() => onOpen(product)}>
              <span className="block break-words font-display text-ui-16 leading-snug text-tea-text">{nameOf(product)}</span>
              <span className="flex flex-wrap gap-x-3 text-ui-12 text-tea-text-sec">{facts.map((fact, index) => <span key={index}>{fact}</span>)}</span>
            </button>
            <span className="flex shrink-0 flex-col items-end text-ui-13 text-tea-text-sec">
              {way?.step === 'next' && way.parts[0]?.entryId ? <WayAmountField row={way} /> : <>
                <span className="num text-tea-text">{way ? amountWords(way.parts) : cell('wayAmount', product)?.content}</span>
                {cell('wayStep', product)?.content}
              </>}
            </span>
          </li>;
        })}</ul>
      </section>;
    })}
  </div>;
}
