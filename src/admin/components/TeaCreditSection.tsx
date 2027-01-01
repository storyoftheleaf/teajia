import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { ApiError } from '../../lib/api';
import { hostCreditOpen } from '../../lib/hostCredit';
import { formatCredit, hostCreditApi, type ShopHostRow, type ShopSpendRequest, type ShopTeaCredit } from '../../lib/hostCreditApi';
import { selectIsOwnerTier, useAppStore } from '../../lib/store';
import { useStepParam } from '../../hooks/useStepParam';
import { Button } from '../../components/shared/Button';
import { usePrivateQueryScope } from '../hooks/usePrivateQueryScope';
import { useAdminBack } from '../hooks/useAdminBack';
import { Figure, GroupHead, IndexRow, Settled, SubHead } from './IndexRow';
import { Trouble } from './Sheet';
import { Dot, NOTE, Waits } from './sendType';
import { serverStampDate } from '../../lib/serverStamp';

// Launch 5, M1: tea credit for hosts, in Sales > Waiting. The owner approves or
// declines each use of credit, gives an order over the shop's ceiling its
// second look, and sees what each host holds. Every figure comes from the
// worker (GET /api/host-credit); nothing here sets an amount. With
// HOST_CREDIT_OPEN off, or for anyone but the owner, nothing renders.

const LINE_WORD: Record<string, string> = { pending: 'Waiting', earned: 'Earned', reversed: 'Returned', void: 'Cancelled' };

function formatDay(iso: string | null | undefined): string {
  return serverStampDate(iso)?.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) ?? '';
}

const hostName = (name: string | null | undefined) => name || 'A host';

const Heading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="text-ui-11 uppercase tracking-caps text-tea-text-sec mb-2">{children}</h3>
);

const Row: React.FC<{ children: React.ReactNode; label: string }> = ({ children, label }) => (
  <li aria-label={label} className="flex flex-wrap items-center justify-between gap-3 bg-tea-surface border border-tea-border rounded-xl px-3.5 py-3">
    {children}
  </li>
);

/** What the owner last heard back about one request or order; `confirm` turns Approve into Approve anyway. */
export type DecisionNotice = { id: string; text: string; confirm?: boolean } | null;
export type SpendChoice = { id: string; approve: boolean; confirm?: boolean };

/**
 * Decline and Approve for one waiting use of credit, the same in the list and
 * in a host's detail (A8-10). Over the shop's ceiling the worker answers
 * over_ceiling, and the same button becomes Approve anyway: two clicks, with
 * the confirmation kept.
 */
export const SpendDecisionControls: React.FC<{
  request: ShopSpendRequest; notice: DecisionNotice; busy: boolean; onDecide: (choice: SpendChoice) => void;
}> = ({ request, notice, busy, onDecide }) => {
  const confirm = notice?.id === request.id && Boolean(notice.confirm);
  return (
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      <span className="num text-sm text-tea-text font-medium">{formatCredit(request.amount, request.currency)}</span>
      <Button variant="secondary" size="sm" disabled={busy} onClick={() => onDecide({ id: request.id, approve: false })}>Decline</Button>
      <Button size="sm" disabled={busy} onClick={() => onDecide({ id: request.id, approve: true, confirm })}>
        {confirm ? 'Approve anyway' : 'Approve'}
      </Button>
    </div>
  );
};

// Closed, nothing below is reached: no store read, no request.
/**
 * `id` is where the jump word lands; `onCount` tells the page how many uses of
 * credit wait on the owner (null while it is not known). It renders one line of
 * the Waiting index, holding its own list.
 */
interface TeaCreditProps { id?: string; onCount?: (waiting: number | null) => void }
export const TeaCreditSection: React.FC<TeaCreditProps> = props => (hostCreditOpen() ? <OwnerOnly {...props} /> : null);

const OwnerOnly: React.FC<TeaCreditProps> = props => {
  const isOwner = useAppStore(selectIsOwnerTier);
  return isOwner ? <TeaCreditSectionOpen {...props} /> : null;
};

// The words in the tiles are placeholders (Adrian's to settle).
const TILE_CREDIT = 'Credit';
const TILE_HOST = 'Host';

const TeaCreditSectionOpen: React.FC<TeaCreditProps> = ({ id, onCount }) => {
  const scope = usePrivateQueryScope();
  const queryClient = useQueryClient();
  const queryKey = ['host-credit', ...scope.key];
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey,
    enabled: scope.ready,
    staleTime: 30_000,
    retry: false,
    queryFn: () => hostCreditApi.shop(),
  });
  // One host's lines open as a step in the address, so back closes them.
  const [openHost, setOpenHost] = useStepParam('credit');
  // Which of the settled groups are unfolded: a refinement, kept in the address.
  const [settled, setSettled] = useStepParam('settled');
  const settledOpen = settled ? settled.split(',') : [];
  const foldSettled = (group: string) => {
    const next = settledOpen.includes(group) ? settledOpen.filter(g => g !== group) : [...settledOpen, group];
    setSettled(next.join(','), { refine: true }); // history: refine
  };
  const back = useAdminBack('/admin/activity?tab=waiting');
  const [notice, setNotice] = useState<DecisionNotice>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['host-credit'] });
  const decide = useMutation({
    mutationFn: (v: SpendChoice): Promise<{ ok: true; status: 'approved' | 'declined' }> =>
      v.approve ? hostCreditApi.approveSpend(v.id, v.confirm) : hostCreditApi.declineSpend(v.id),
    onSuccess: () => { setNotice(null); return refresh(); },
    onError: (err, v) => {
      const code = err instanceof ApiError ? String(err.data?.code ?? '') : '';
      setNotice({ id: v.id, text: err instanceof Error ? err.message : 'That did not go through. Please try again.', confirm: code === 'host_credit_over_ceiling' });
    },
  });
  const approveOrder = useMutation({
    mutationFn: (invoiceId: string) => hostCreditApi.approveOrder(invoiceId),
    onSuccess: () => { setNotice(null); return refresh(); },
    onError: (err, invoiceId) => setNotice({ id: invoiceId, text: err instanceof Error ? err.message : 'That did not go through. Please try again.' }),
  });

  const held = (data?.spend_requests ?? []).filter(request => request.status === 'held');
  const secondLook = data?.second_look ?? [];
  const shortfalls = data?.shortfalls ?? [];
  const hosts = data?.hosts ?? [];
  const busy = decide.isPending || approveOrder.isPending;
  const chosen = openHost ? hosts.find(host => host.host_user_id === openHost) ?? null : null;

  const waiting = held.length + secondLook.length;
  React.useEffect(() => { onCount?.(data ? waiting : null); }, [data, waiting, onCount]);

  // A 403 or 404 means this person or this shop has no credit to manage: stay quiet.
  // Below every hook: an early return above one breaks the whole page when the answer lands.
  if (isError && error instanceof ApiError && (error.status === 403 || error.status === 404)) return null;

  return (
    <li className="border-b border-tea-border">
      <section aria-label="Tea credit">
        <ul>
          <GroupHead id={id} label="Tea credit" count={data ? waiting : undefined} />
          {(isLoading || !scope.ready) && !data ? (
            <li className="flex items-center justify-center py-6"><Loader2 size={18} className="animate-spin text-tea-text-dim" /></li>
          ) : isError || !data ? (
            <li className="px-3 py-3"><Trouble onRetry={() => { void refetch(); }}>Tea credit could not be read just now.</Trouble></li>
          ) : chosen ? (
            <li className="px-3 py-4">
              <HostLines data={data} host={chosen} onBack={back} notice={notice} busy={busy} onDecide={choice => decide.mutate(choice)} />
            </li>
          ) : (
            <>
              <SubHead small title="Asked to use" />
              {held.length === 0 ? <li className={`${NOTE} border-b border-tea-border px-3 py-3 text-ui-13`}>No credit waiting for you.</li> : held.map(request => (
                <IndexRow key={request.id} label={`${hostName(request.host_name)} asks to use ${formatCredit(request.amount, request.currency)}`}
                  word={TILE_CREDIT} caption={formatDay(request.requested_at)} ground="Yellow" name={hostName(request.host_name)}
                  note={request.invoice_number ? `On order ${request.invoice_number}` : 'On their order'}
                  state={<Waits>Asked to use</Waits>}>
                  <div className="flex flex-wrap items-center justify-end gap-x-3 px-3 pb-3">
                    {notice?.id === request.id && <p role="alert" className="min-w-0 flex-1 font-body text-ui-13 italic text-tea-text">{notice.text}</p>}
                    <SpendDecisionControls request={request} notice={notice} busy={busy} onDecide={choice => decide.mutate(choice)} />
                  </div>
                </IndexRow>
              ))}

              {secondLook.length > 0 && (
                <>
                  <SubHead small title="Waiting on a second look" />
                  <li className={`${NOTE} border-b border-tea-border px-3 py-2 text-ui-12`}>These orders earn more than the shop's limit for one order, or were marked Filled by someone other than you. Approve to let the credit through.</li>
                  {secondLook.map(order => (
                    <IndexRow key={order.invoice_id} label={`Order ${order.invoice_number ?? ''} for ${hostName(order.host_name)}`}
                      word={TILE_CREDIT} caption="Order" ground="Yellow" name={hostName(order.host_name)}
                      note={[order.invoice_number ? `Order ${order.invoice_number}` : 'An order', order.event_title ? `from ${order.event_title}` : null,
                        order.reason === 'not_filled_by_owner' ? 'marked Filled by your team' : null].filter(Boolean).join(' · ')}
                      figure={<Figure>{formatCredit(order.credit_amount, order.currency)}</Figure>}
                      state={<Waits>Waiting on a second look</Waits>}>
                      <div className="flex flex-wrap items-center justify-end gap-x-3 px-3 pb-3">
                        {notice?.id === order.invoice_id && <p role="alert" className="min-w-0 flex-1 font-body text-ui-13 italic text-tea-text">{notice.text}</p>}
                        <Button size="sm" disabled={busy} onClick={() => approveOrder.mutate(order.invoice_id)}>Approve</Button>
                      </div>
                    </IndexRow>
                  ))}
                </>
              )}

              {/* What is settled is put away under its heading until it is pressed. */}
              {shortfalls.length > 0 && (
                <>
                  <SubHead small title="Absorbed by the shop" count={shortfalls.length} folded={!settledOpen.includes('absorbed')} onFold={() => foldSettled('absorbed')} />
                  {settledOpen.includes('absorbed') && (
                    <>
                      <li className={`${NOTE} border-b border-tea-border px-3 py-2 text-ui-12`}>An order was voided after its host had already used the credit it earned. The shop keeps the difference; nobody was told.</li>
                      {shortfalls.map(row => (
                        <IndexRow key={row.award_entry_id} label={`Absorbed on order ${row.invoice_number ?? ''} for ${hostName(row.host_name)}`}
                          word={TILE_CREDIT} caption="Order" ground="Yellow" name={hostName(row.host_name)}
                          note={row.invoice_number ? `Order ${row.invoice_number}` : 'An order'}
                          figure={<Figure>{formatCredit(row.amount, row.currency)}</Figure>}
                          state={<Settled>Absorbed by the shop</Settled>} />
                      ))}
                    </>
                  )}
                </>
              )}

              <SubHead small title="Hosts" count={hosts.length} folded={!settledOpen.includes('hosts')} onFold={() => foldSettled('hosts')} />
              {settledOpen.includes('hosts') && (hosts.length === 0 ? <li className={`${NOTE} px-3 py-3 text-ui-13`}>No host has credit yet.</li> : hosts.map(host => (
                <IndexRow key={`${host.host_user_id}:${host.currency}`} word={TILE_HOST} caption="Ready" ground="Yellow" name={hostName(host.host_name)}
                  note={<>Earned {formatCredit(Math.max(0, host.earned - host.reversed), host.currency)}<Dot />Waiting {formatCredit(host.pending, host.currency)}<Dot />Held {formatCredit(host.held, host.currency)}</>}
                  figure={<Figure>{formatCredit(host.available, host.currency)}</Figure>}
                  onToggle={() => setOpenHost(host.host_user_id)} />
              )))}
            </>
          )}
        </ul>
      </section>
    </li>
  );
};

const HostFigures: React.FC<{ host: ShopHostRow }> = ({ host }) => (
  <span className="flex flex-wrap gap-x-4 gap-y-1 text-ui-11 text-tea-text-sec">
    <span>Ready <span className="num text-tea-text">{formatCredit(host.available, host.currency)}</span></span>
    <span>Earned <span className="num text-tea-text">{formatCredit(Math.max(0, host.earned - host.reversed), host.currency)}</span></span>
    <span>Waiting <span className="num text-tea-text">{formatCredit(host.pending, host.currency)}</span></span>
    <span>Held <span className="num text-tea-text">{formatCredit(host.held, host.currency)}</span></span>
  </span>
);

export const HostLines: React.FC<{
  data: ShopTeaCredit; host: ShopHostRow; onBack: () => void;
  notice: DecisionNotice; busy: boolean; onDecide: (choice: SpendChoice) => void;
}> = ({ data, host, onBack, notice, busy, onDecide }) => {
  const lines = data.lines.filter(line => line.host_user_id === host.host_user_id);
  const asks = data.spend_requests.filter(request => request.host_user_id === host.host_user_id);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="quiet" size="sm" onClick={onBack}>Back</Button>
        <span className="font-serif text-base text-tea-text break-words">{hostName(host.host_name)}</span>
      </div>
      <div className="bg-tea-surface border border-tea-border rounded-xl px-3.5 py-3"><HostFigures host={host} /></div>
      {asks.length > 0 && (
        <div>
          <Heading>Uses of credit</Heading>
          <ul className="flex flex-col gap-2">
            {asks.map(request => (
              <Row key={request.id} label={`Use of credit on ${request.invoice_number ?? 'an order'}`}>
                <div className="min-w-0 flex-1">
                  <span className="block text-ui-12 text-tea-text-sec">{[request.invoice_number ? `Order ${request.invoice_number}` : 'An order', formatDay(request.requested_at)].filter(Boolean).join(' · ')}</span>
                  {notice?.id === request.id && <p role="alert" className="text-ui-12 text-tea-text mt-1.5">{notice.text}</p>}
                </div>
                <span className="text-ui-12 text-tea-text-sec">{request.status === 'held' ? 'Waiting' : request.status === 'approved' ? 'Approved' : 'Declined'}</span>
                {request.status === 'held'
                  ? <SpendDecisionControls request={request} notice={notice} busy={busy} onDecide={onDecide} />
                  : <span className="num text-sm text-tea-text">{formatCredit(request.amount, request.currency)}</span>}
              </Row>
            ))}
          </ul>
        </div>
      )}
      <div>
        <Heading>Where it came from</Heading>
        {lines.length === 0 ? <p className="text-sm text-tea-text-dim py-2">Nothing yet.</p> : (
          <ul className="flex flex-col gap-2">
            {lines.map(line => (
              <Row key={line.id} label={`${line.tea_name ?? 'Tea'} on ${line.invoice_number ?? 'an order'}`}>
                <div className="min-w-0 flex-1">
                  <span className="block text-sm text-tea-text break-words">{line.tea_name || 'Tea'}</span>
                  <span className="block text-ui-11 text-tea-text-sec mt-0.5">
                    {[line.invoice_number ? `Order ${line.invoice_number}` : null, line.event_title ? `from ${line.event_title}` : null, formatDay(line.created_at)].filter(Boolean).join(' · ')}
                  </span>
                </div>
                <span className="text-ui-12 text-tea-text-sec">{LINE_WORD[line.status] ?? line.status}</span>
                <span className="num text-sm text-tea-text">{formatCredit(line.credit_amount, line.credit_currency)}</span>
              </Row>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
