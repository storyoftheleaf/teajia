import { useState, type ReactNode } from 'react';
import { againAmount, moreOfTeaMessage, orderTeaKey, sameOrderMessage } from '../../../shared/orderAgain';
import type { InventoryItem } from '../../types';
import { api } from '../../lib/api';
import { resolveContactChannels } from '../../lib/contact';
import { stampDay } from '../../lib/serverStamp';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { mediaUrl } from '../../lib/mediaUrl';
import { countWord } from '../people/profileFormat';
import { Button } from '../shared/Button';
import { TeaCup } from '../TeaCupIcon';
import { invoiceTeaTotals } from './PayInvoiceGuide';
import type { PayAccessResponse, PayLinkTeaLine } from './types';

const BOX = 'border border-[color:var(--tea-keyline)] bg-tea-surface';
const CELL = 'flex min-h-16 min-w-0 flex-col justify-center gap-1 px-3 sm:px-3.5 py-2.5 [&+&]:border-l [&+&]:border-tea-border';

export interface InvoiceParcelProps {
  slug: string;
  token: string;
  invoice: NonNullable<PayAccessResponse['invoice']>;
  buyer: string | null;
  /** The seller's first name, as the buyer writes to them. */
  seller: string;
  /** One per invoice line, with the shop's own listing of the tea while it has one. */
  rows: ReadonlyArray<{ id: string; line: PayLinkTeaLine; shop?: InventoryItem }>;
  formatPrice: (usd: number) => string;
  onOpen: (rowId: string) => void;
  onTaste?: (rowId: string) => void;
  onReceipt: () => void;
  onChanged: () => void;
}

/** A tea on the order: two packs of it are one, and what the shop asks for the same amount today. */
interface ParcelTea {
  key: string; id: string; name: string; quantity: number; unit: 'g' | 'piece'; image: string | null; productId: string | null;
  /** Today's price for that amount; null when the shop's page does not give one. */
  againUsd: number | null;
  /** The shop sells it now, so its own page can be opened. */
  sold: boolean;
  /** The shop lists it and has none to sell. */
  gone: boolean;
}

export function parcelTeas(rows: InvoiceParcelProps['rows']): ParcelTea[] {
  const shops = new Map(rows.map(row => [orderTeaKey(row.line), row.shop]));
  const teas = invoiceTeaTotals(rows.map(row => row.line)).map(({ line, quantity }) => {
    const key = orderTeaKey(line);
    const shop = shops.get(key);
    return { key, id: rows.find(row => row.line === line)!.id, name: shop?.name ?? line.name, quantity, unit: line.unit, image: line.image_url, productId: line.product_id, againUsd: null, sold: false, gone: false, shop };
  });
  return teas.map(({ shop, ...tea }): ParcelTea => {
    if (!shop || shop.category !== 'tea' || tea.unit !== 'g') return tea;
    const quote = teaPurchaseQuote(shop, tea.quantity);
    // A tea being counted is not gone: it is asked for with no price.
    // Less on the shelf than last time is still a tea to ask for, without a price for an amount nobody can send.
    return { ...tea, sold: !!quote, gone: !quote && !shop.ordersPaused, againUsd: quote && quote.grams === tea.quantity ? quote.totalUsd : null };
  });
}

function parcelTitle(rows: InvoiceParcelProps['rows'], count: number, buyer: string | null): string {
  const allTea = rows.every(row => row.line.type !== 'Teaware');
  const what = allTea ? `${countWord(count)} ${count === 1 ? 'tea' : 'teas'}` : 'A parcel';
  return `${what.charAt(0).toUpperCase()}${what.slice(1)}${buyer ? ` for ${buyer}` : ''}`;
}

/**
 * A paid invoice's own link once the parcel is on its way (Adrian,
 * 2026-12-24, look A with containers): when it was paid, sent and arrived; a
 * card per tea with the buyer's own words to the shop, their tasting and more
 * of it; and the same order again, written and ready for them to send. It
 * needs no account. No brewing advice: Adrian does not want any that he has
 * not written for that very tea.
 */
export function InvoiceParcel({ slug, token, invoice, buyer, seller, rows, formatPrice, onOpen, onTaste, onReceipt, onChanged }: InvoiceParcelProps) {
  const teas = parcelTeas(rows);
  const order = invoice.invoice_number ?? '';
  const pickup = invoice.bali?.method === 'pickup';
  const write = (message: string) => {
    const { whatsapp, email } = resolveContactChannels({ whatsappNumber: invoice.contact?.whatsapp, email: invoice.contact?.email, subject: `Order ${order}`, message });
    return whatsapp ? { href: whatsapp.href, by: 'WhatsApp' } : email ? { href: email.href, by: 'email' } : null;
  };
  return (
    <div data-testid="invoice-parcel">
      <h1 className="mb-3.5 text-balance break-words font-display text-ui-28 font-medium leading-[1.12] text-tea-text lg:mb-5 lg:text-ui-36">
        {parcelTitle(rows, teas.length, buyer)}
      </h1>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start lg:gap-5">
        <div className="grid min-w-0 gap-4 lg:gap-5">
          <div className={`grid ${pickup ? 'grid-cols-2' : 'grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-3'} ${BOX}`} data-testid="parcel-strip">
            <Stage label="Paid" day={stampDay(invoice.paid_at ?? invoice.date, { year: false })} />
            <Stage label={pickup ? 'Picked up' : 'Sent'} day={stampDay(invoice.sent?.at, { year: false })} note={pickup ? 'Ubud' : invoice.sent?.tracking_number} />
            {!pickup && <Arrived slug={slug} token={token} receivedAt={invoice.received_at ?? null} onChanged={onChanged} />}
          </div>
          <ul className="m-0 grid list-none gap-4 p-0 lg:gap-5">
            {teas.map(tea => {
              // On the shelf, more of it is the shop's own page for the tea; otherwise it is a question to the shop.
              const ask = tea.sold ? null : write(moreOfTeaMessage(invoice.shop_name, order, tea, { soldOut: true }));
              return (
                <li key={`${tea.key}|${tea.unit}`} data-testid="parcel-tea" className={`flex min-w-0 flex-col lg:flex-row ${BOX}`}>
                  {tea.image && (
                    <img src={mediaUrl(tea.image)} alt="" loading="lazy"
                      className="aspect-[16/9] w-full border-b border-tea-border object-cover lg:aspect-square lg:w-[210px] lg:shrink-0 lg:self-stretch lg:border-b-0 lg:border-r" />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5">
                      <h2 className="min-w-0 break-words font-display text-ui-22 font-medium leading-tight text-tea-text">{tea.name}</h2>
                      <span className="num shrink-0 text-ui-14 text-tea-text-sec">{againAmount(tea)}</span>
                    </div>
                    <Found slug={slug} token={token} tea={tea} seller={seller} said={invoice.words?.[tea.key] ?? ''} onChanged={onChanged} />
                    {(tea.sold || ask || (onTaste && tea.productId)) && (
                      <div className="mt-auto flex min-h-11 items-center border-t border-tea-border [&>*]:flex-1 [&>*]:justify-center [&>*+*]:border-l [&>*+*]:border-l-tea-border">
                        {onTaste && tea.productId && (
                          <Button variant="quiet" type="button" icon={<TeaCup aria-hidden="true" />} onClick={() => onTaste(tea.id)}>Taste</Button>
                        )}
                        {tea.sold ? <Button variant="quiet" type="button" onClick={() => onOpen(tea.id)}>More of this</Button>
                          : ask && <a className="btn-quiet" href={ask.href} target="_blank" rel="noopener noreferrer">More of this</a>}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="grid min-w-0 gap-4">
          <Again teas={teas} formatPrice={formatPrice} write={items => write(sameOrderMessage(invoice.shop_name, order, items))}
            message={items => sameOrderMessage(invoice.shop_name, order, items)} />
          <div className={`flex items-center justify-between gap-3 pl-4 pr-1 ${BOX}`}>
            <span className="num min-w-0 break-words text-ui-14 text-tea-text-sec">{[order, 'Paid'].filter(Boolean).join(' · ')}</span>
            <Button variant="quiet" type="button" onClick={onReceipt} data-testid="parcel-receipt">Receipt</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Stage({ label, day, note, children }: { label: string; day?: string | null; note?: string | null; children?: ReactNode }) {
  return (
    <div className={CELL}>
      <span className="label-caps text-tea-text-sec">{label}</span>
      {day && <span className="num text-ui-16 text-tea-text">{day}</span>}
      {note && <span className="num break-all text-ui-12 text-tea-text-sec">{note}</span>}
      {children}
    </div>
  );
}

function Arrived({ slug, token, receivedAt, onChanged }: { slug: string; token: string; receivedAt: string | null; onChanged: () => void }) {
  const [state, setState] = useState<'idle' | 'sending' | 'error'>('idle');
  const [at, setAt] = useState(receivedAt);
  const day = stampDay(at ?? receivedAt, { year: false });
  if (day) return <Stage label="Arrived" day={day} />;
  const say = async () => {
    setState('sending');
    try {
      setAt((await api.people.sayOnPayLink<{ received_at: string }>(slug, 'received', { token })).received_at);
      onChanged();
    } catch { setState('error'); }
  };
  return (
    <div className={CELL}>
      <Button variant="secondary" type="button" fullWidth className="!px-1.5" loading={state === 'sending'} onClick={say} data-testid="parcel-arrived">It arrived</Button>
      {state === 'error' && <span role="alert" className="text-ui-12 text-tea-text-sec">Not saved. Try again.</span>}
    </div>
  );
}

function Found({ slug, token, tea, seller, said, onChanged }: { slug: string; token: string; tea: ParcelTea; seller: string; said: string; onChanged: () => void }) {
  const [saved, setSaved] = useState(said);
  const [words, setWords] = useState(said);
  const [state, setState] = useState<'idle' | 'sending' | 'error'>('idle');
  // A later read of the link (another phone, say) replaces what is shown, never what is being typed.
  const [read, setRead] = useState(said);
  if (said !== read) {
    setRead(said);
    setSaved(said);
    if (words.trim() === saved) setWords(said);
  }
  const changed = words.trim() !== saved;
  const send = async () => {
    const next = words.trim();
    setState('sending');
    try {
      await api.people.sayOnPayLink(slug, 'words', { token, tea: tea.key, words: next });
      setSaved(next);
      // Anything typed while it was on its way stays, still to be sent.
      setWords(current => (current.trim() === next ? next : current));
      setState('idle');
      onChanged();
    } catch { setState('error'); }
  };
  return (
    <div className="px-4 pb-4 pt-3">
      <textarea
        value={words}
        onChange={event => { setWords(event.target.value); setState(current => (current === 'sending' ? current : 'idle')); }}
        rows={words.length > 40 || words.includes('\n') ? 3 : 1}
        maxLength={1000}
        aria-label={`What did you find in ${tea.name}?`}
        placeholder="What did you find?"
        className="block w-full resize-none [field-sizing:content] border border-[color:var(--tea-keyline)] bg-tea-bg px-3 py-2.5 font-body text-ui-16 leading-normal text-tea-text placeholder:italic placeholder:text-tea-text-dim focus:border-tea-gold focus:outline-none"
      />
      {changed ? (
        <Button type="button" className="mt-3 w-full lg:w-auto" loading={state === 'sending'} onClick={send}>
          {words.trim() ? `Tell ${seller}` : 'Take it back'}
        </Button>
      ) : saved && <p role="status" className="mt-2 font-body text-ui-13 italic text-tea-text-sec">{seller} has this.</p>}
      {state === 'error' && <p role="alert" className="mt-2 text-ui-13 text-tea-text-sec">That did not reach {seller}. Try again.</p>}
    </div>
  );
}

function Again({ teas, formatPrice, write, message }: {
  teas: readonly ParcelTea[];
  formatPrice: (usd: number) => string;
  message: (items: readonly ParcelTea[]) => string;
  write: (items: readonly ParcelTea[]) => { href: string; by: string } | null;
}) {
  const [asking, setAsking] = useState(false);
  const wanted = teas.filter(tea => !tea.gone);
  const letter = wanted.length > 0 ? write(wanted) : null;
  if (!letter) return null;
  // A total is said only when every tea on it has a price today.
  const totalUsd = wanted.every(tea => tea.againUsd !== null) ? wanted.reduce((sum, tea) => sum + tea.againUsd!, 0) : null;
  return (
    <section aria-label="The same again" className={BOX} data-testid="parcel-again">
      <h2 className="border-b border-tea-border px-4 py-3 font-display text-ui-22 font-medium leading-tight text-tea-text">The same again</h2>
      <ul className="m-0 list-none p-0">
        {teas.map(tea => (
          <li key={`${tea.key}|${tea.unit}`} className="flex items-baseline justify-between gap-3 border-b border-tea-border px-4 py-2.5 font-body text-ui-15">
            <span className="min-w-0 break-words text-tea-text">{tea.name}</span>
            <span className="num shrink-0 text-tea-text-sec">
              {tea.gone ? 'None left' : [againAmount(tea), tea.againUsd !== null && formatPrice(tea.againUsd)].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
      {totalUsd !== null && (
        <p className="flex items-baseline justify-between gap-3 border-b border-tea-border bg-tea-elevated px-4 py-2.5 font-body text-ui-16 text-tea-text">
          <span>Total</span><span className="num text-ui-18" data-testid="parcel-again-total">{formatPrice(totalUsd)}</span>
        </p>
      )}
      {asking && <p className="mx-4 mt-4 whitespace-pre-line break-words border-l border-[color:var(--key-strong)] pl-4 font-body text-ui-15 leading-relaxed text-tea-text-sec" data-testid="parcel-again-message">{message(wanted)}</p>}
      <div className="p-4">
        {asking
          ? <a className="btn-primary w-full" href={letter.href} target="_blank" rel="noopener noreferrer">Send {letter.by === 'WhatsApp' ? 'on WhatsApp' : 'by email'}</a>
          : <Button variant="secondary" type="button" fullWidth onClick={() => setAsking(true)}>Ask for it again</Button>}
      </div>
    </section>
  );
}
