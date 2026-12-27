import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../../lib/api';
import { baliReceipt, type BaliReceipt } from '../../lib/baliReceipt';
import { BaliOrderTotals } from './BaliOrderTotals';
import { Button } from './Button';
import { OrderJourneyStatus } from './OrderJourneyStatus';
import { PayOrderAction } from './PayOrderAction';
import { useCheckoutHoldExpired } from './useCheckoutHoldExpired';

type Tracking = {
  token: string;
  refresh: (failed: boolean) => void;
  failed: boolean;
};

/** Only someone opening the private link can change how the tea gets to them. */
function GoSendChoices({ tracking, revision, unavailable }: { tracking: Tracking; revision: number; unavailable: boolean }) {
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const choose = async (action: 'pickup' | 'retry') => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    let failed = false;
    try { await api.inquiries.baliChoice(tracking.token, action, revision); }
    catch { failed = true; }
    // A stale revision or a lost response may mean the order already changed.
    // Re-read before offering either choice again.
    if (active.current) tracking.refresh(failed);
  };
  return (
    <div className="grid gap-1">
      {tracking.failed && <p role="alert" className="text-ui-13 text-tea-text">We couldn’t save your choice. Please try again.</p>}
      <Button type="button" disabled={saving} onClick={() => void choose('pickup')}>Choose pickup</Button>
      {unavailable && <Button type="button" variant="quiet" disabled={saving} onClick={() => void choose('retry')}>Try again later</Button>}
    </div>
  );
}

export function BaliOrderReceipt({ order, tracking, children }: { order: BaliReceipt; tracking?: Tracking; children?: ReactNode }) {
  const { bali, journey, deadlineMs, deadline, canPay, canPayCash } = baliReceipt(order);
  // Re-render the whole quote, including its fare and status, when the hold ends.
  useCheckoutHoldExpired(bali.state === 'quoted' ? deadlineMs : NaN);
  const gosend = bali.method === 'gosend';
  const unavailable = bali.state === 'unavailable';
  return (
    <OrderJourneyStatus journey={journey} className="border-t border-tea-border pt-3">
      <BaliOrderTotals bali={bali} />
      {tracking && gosend && (unavailable || bali.state === 'requested') &&
        <GoSendChoices key={bali.revision} tracking={tracking} revision={bali.revision} unavailable={unavailable} />}
      {(canPay || canPayCash) && <>
        {gosend && <p className="text-ui-14 text-tea-text-sec">Once payment clears, we’ll book GoSend and tell you when your tea is on its way.</p>}
        <PayOrderAction confirmTotal cashAtPickup={canPayCash} payment={canPay ? order.payment : null}
          reservationDeadline={deadline} trackingToken={tracking?.token} />
      </>}
      {journey.stage === 'sent' && children}
    </OrderJourneyStatus>
  );
}
