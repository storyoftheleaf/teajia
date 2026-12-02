import React from 'react';
import { Figure, IndexRow } from './IndexRow';
import { earlierViews, sendStates, sentDay, waitsOnSeller } from './sendStates';
import { Dot, MICRO, Waits, usd } from './sendType';
import type { SendSummary } from '../types';
import { MarkPaidButton } from '../../components/shared/MarkPaidButton';

/**
 * One line of the index on Everything sent, set to the rhythm of the shop's
 * tea row (TeaLedgerRow): the shop's tile on the left, the name in the display
 * face, and the figure on the right. Two lines to the tile's height. The tile
 * says what was sent and when; the number follows the name the way a weight
 * follows a tea on the sheet; the second line says what the person did, with
 * the state of the money in small capitals at its right.
 *
 * The look of a row is the shared `IndexRow`; this file says what a send puts
 * in each of its places.
 */

// The tile borrows two of the shop's liquor grounds so the two kinds differ at
// a glance; the word in the tile is what says which is which.
const TILE_GROUND = { invoice: 'Oolong', collection: 'White' } as const;
// "Link" stands in for "Collection link", which the tile has no room for. The word is Adrian's to settle.
const TILE_WORD = { invoice: 'Invoice', collection: 'Link' } as const;

export const sendName = (send: SendSummary) => send.to || 'Open link';

/** The state of the money, or of the send itself, as one quiet word. */
const StateWord: React.FC<{ send: SendSummary }> = ({ send }) => {
  const states = sendStates(send);
  const gone = states.find(state => state.part === 'gone');
  if (gone) return <span className={`${MICRO} text-tea-text-dim`}>{gone.label}</span>;
  const pay = states.find(state => state.part === 'pay');
  if (pay) return waitsOnSeller(pay) ? <Waits>{pay.label}</Waits> : <span className={`${MICRO} text-tea-text-sec`}>{pay.label}</span>;
  const orders = states.find(state => state.part === 'orders');
  return orders ? <span className={`${MICRO} text-tea-text-sec`}>{orders.label}</span> : null;
};

/** What the person did, on one line that never breaks. */
const activity = (send: SendSummary, isCopy: boolean): React.ReactNode => {
  const words = sendStates(send).filter(state => state.part === 'opened' || state.part === 'looked');
  if (words.length === 0 && !isCopy) return null;
  return (
    <>
      {words.map((state, index) => <React.Fragment key={state.part}>{index > 0 && <Dot />}{state.label}</React.Fragment>)}
      {isCopy && <>{words.length > 0 && <Dot />}<Waits>Looks like a copy</Waits></>}
    </>
  );
};

export const SentIndexRow: React.FC<{
  send: SendSummary;
  /** Opened by the seller: the `send` step in the address. */
  isOpen: boolean;
  /** Shown in the sheet beside the list on a wide screen when nothing is opened yet. */
  isShown: boolean;
  isCopy: boolean;
  onToggle: () => void;
  /** The sheet, under its row on a phone. */
  children?: React.ReactNode;
}> = ({ send, isOpen, isShown, isCopy, onToggle, children }) => (
  <IndexRow
    testId="sent-card"
    word={TILE_WORD[send.kind]}
    caption={sentDay(send.sent_at)}
    ground={TILE_GROUND[send.kind]}
    name={sendName(send)}
    after={send.title}
    afterIsFigure={send.kind === 'invoice'}
    note={activity(send, isCopy)}
    noteOneLine
    figure={send.total_usd != null
      ? <Figure>{usd(send.total_usd)}</Figure>
      : <Figure quiet>{send.teas} {send.teas === 1 ? 'tea' : 'teas'}</Figure>}
    state={<StateWord send={send} />}
    extra={earlierViews(send) || undefined}
    press={send.live && send.kind === 'invoice' && send.payment_status !== 'paid'
      ? <MarkPaidButton invoiceId={send.id} variant="quiet" />
      : undefined}
    pressUnder
    onToggle={onToggle}
    open={isOpen}
    shown={isShown}
    dim={!send.live}
  >
    {children}
  </IndexRow>
);
