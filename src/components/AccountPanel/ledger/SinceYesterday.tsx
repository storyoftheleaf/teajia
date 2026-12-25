// What happened since yesterday and needs no answer (Adrian, 2026-12-24:
// "notifications" apart from "actionables"): an invoice or a link someone
// opened, a parcel its buyer says arrived, a tea someone kept (their first
// name only when they chose to show it, worker/src/shownName.ts), someone's first order. Each line opens what it is about. Clear puts
// them away on this device until something new happens. PLACEHOLDER name.
import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell } from '@phosphor-icons/react/dist/csr/Bell';
import { api, getTokenClaims } from '../../../lib/api';
import { sendsApi } from '../../../lib/sendsApi';
import { sentInvoicePath, salesPathFromSent } from '../../../lib/sentPaths';
import { sharedStockRecordHref } from '../../../lib/sharedTeaRecord';
import { listWords } from '../../../lib/listWords';
import { serverStampDate } from '../../../lib/serverStamp';
import type { SendSummary } from '../../../admin/types';
import { useAppStore } from '../../../lib/store';
import { LEDGER_LABEL } from './ledgerParts';
import { capital } from './piles';
import { daysWord } from '../primitives';

export interface NewsLine { id: string; words: string; to: string; at: number }
interface KeptTea { product_id: string; name: string; kept_at: string; by?: string[] }
interface FirstOrder { id: string; name: string; first_order_at?: string | null }

/** Every link the shop sent and what happened to it; the piles read the same list for "opened". */
export function useShopSends(enabled: boolean) {
  const accountId = useAppStore(state => state.activeAccountId);
  return useQuery({
    queryKey: ['sends', 'your-table', accountId], enabled, staleTime: 120_000, retry: false,
    queryFn: async () => (await sendsApi.list({ limit: 200 })).sends ?? [],
  });
}

/** Midnight at the start of yesterday, on the person's own clock. */
export function yesterdayStart(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
}

/** Newest first: who opened what, whose parcel landed, which tea was kept, who bought for the first time. */
export function newsLines(sends: SendSummary[], first: FirstOrder[], kept: KeptTea[], from: number): NewsLine[] {
  const lines: NewsLine[] = [];
  for (const send of sends) {
    const landed = serverStampDate(send.received_at)?.getTime();
    if (landed && landed >= from) lines.push({ id: `landed-${send.id}`, at: landed, words: `${send.to ? `${send.to}’s parcel` : 'A parcel'} arrived, ${send.title}`, to: sentInvoicePath(send.id) });
    const at = serverStampDate(send.last_opened_at)?.getTime();
    if (!at || at < from) continue;
    const what = send.kind === 'invoice' ? send.title : `“${send.title}”`;
    lines.push({
      id: `${send.kind}-${send.id}-${send.opened_times}`, at, words: `${send.to || 'Someone'} opened ${what}${send.opened_times > 1 ? ' again' : ''}`,
      to: send.kind === 'invoice' ? sentInvoicePath(send.id) : salesPathFromSent(`?send=collection:${encodeURIComponent(send.id)}`),
    });
  }
  for (const tea of kept) {
    const at = serverStampDate(tea.kept_at)?.getTime();
    if (at && at >= from) lines.push({ id: `kept-${tea.product_id}`, at, words: `${tea.by?.length ? listWords(tea.by) : 'Someone'} kept ${tea.name}`, to: sharedStockRecordHref(tea.product_id) });
  }
  for (const person of first) {
    const at = serverStampDate(person.first_order_at)?.getTime();
    if (at && at >= from) lines.push({ id: `first-${person.id}`, at, words: `${person.name} ordered for the first time`, to: `/admin/people/${encodeURIComponent(person.id)}` });
  }
  return lines.sort((a, b) => b.at - a.at);
}

const clearedKey = (account: string | null) => `teajia:since-yesterday:${account ?? ''}`;
function readCleared(account: string | null): number {
  try { return Number(localStorage.getItem(clearedKey(account))) || 0; } catch { return 0; }
}

export function SinceYesterday({ owner, limit }: { owner: boolean; limit: number }) {
  const accountId = useAppStore(state => state.activeAccountId);
  const sends = useShopSends(true);
  const people = useQuery({
    queryKey: ['shop-rfm', accountId ?? 'no-account', getTokenClaims()?.sub ?? 'anonymous'], enabled: owner, staleTime: 60_000, retry: false,
    queryFn: async () => await api.analytics.rfm() as { new_this_month?: FirstOrder[] },
  });
  const kept = useQuery({
    queryKey: ['kept-lately', accountId ?? 'no-account', getTokenClaims()?.sub ?? 'anonymous'], enabled: owner, staleTime: 120_000, retry: false,
    queryFn: async () => (await sendsApi.keptLately()).teas ?? [],
  });
  const [cleared, setCleared] = React.useState(() => readCleared(accountId)); // history: not a step
  const [all, setAll] = React.useState(false); // history: not a step
  const lines = React.useMemo(() => newsLines(Array.isArray(sends.data) ? sends.data : [], people.data?.new_this_month ?? [], Array.isArray(kept.data) ? kept.data : [], Math.max(yesterdayStart(), cleared + 1)), [sends.data, people.data, kept.data, cleared]);
  if (lines.length === 0) return null;
  const shown = all ? lines : lines.slice(0, limit);
  const clear = () => {
    const latest = lines[0].at;
    try { localStorage.setItem(clearedKey(accountId), String(latest)); } catch { /* cleared for this visit only */ }
    setCleared(latest);
  };
  return (
    <section data-block="since-yesterday" aria-label="Since yesterday">
      <div className="flex min-h-tap items-center gap-2.5">
        <Bell size={18} weight="light" className="text-tea-text-sec" />
        <h2 className={`${LEDGER_LABEL} m-0`}>Since yesterday</h2>
        <button type="button" className="btn-quiet -mr-2 ml-auto" onClick={clear}>Clear</button>
      </div>
      <ul className="m-0 list-none p-0">
        {shown.map(line => (
          <li key={line.id} className="border-t border-tea-border">
            <Link to={line.to} className="flex min-h-tap items-center py-2 font-body text-ui-14 italic leading-snug text-tea-text-sec hover:text-tea-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold">{line.words}</Link>
          </li>
        ))}
        {lines.length > shown.length && <li className="border-t border-tea-border"><button type="button" className="btn-quiet -ml-2" onClick={() => setAll(true)}>{capital(daysWord(lines.length - shown.length))} more</button></li>}
      </ul>
    </section>
  );
}
