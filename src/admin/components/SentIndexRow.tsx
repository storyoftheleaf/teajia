import React from 'react';
import { Button } from '../../components/shared/Button';
import { TeaSaveTile } from '../../components/shop/TeaSaveTile';
import { getTeaLedgerTones } from '../../designTokens';
import { useTheme } from '../../context/ThemeContext';
import { earlierViews, sendStates, sentDay, waitsOnSeller } from './sendStates';
import { Dot, MICRO, NOTE, Waits, usd } from './sendType';
import type { SendSummary } from '../types';

/**
 * One line of the index on Everything sent, set to the rhythm of the shop's
 * tea row (TeaLedgerRow): the shop's tile on the left, the name in the display
 * face, and the figure on the right. Two lines to the tile's height. The tile
 * says what was sent and when; the number follows the name the way a weight
 * follows a tea on the sheet; the second line says what the person did, with
 * the state of the money in small capitals at its right.
 *
 * The whole look of a row lives in this file, so another setting of the index
 * is a change here and nowhere else.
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
const Activity: React.FC<{ send: SendSummary; isCopy: boolean }> = ({ send, isCopy }) => {
  const words = sendStates(send).filter(state => state.part === 'opened' || state.part === 'looked');
  if (words.length === 0 && !isCopy) return <span />;
  return (
    <span className={`${NOTE} min-w-0 truncate whitespace-nowrap text-ui-12`}>
      {words.map((state, index) => <React.Fragment key={state.part}>{index > 0 && <Dot />}{state.label}</React.Fragment>)}
      {isCopy && <>{words.length > 0 && <Dot />}<Waits>Looks like a copy</Waits></>}
    </span>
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
}> = ({ send, isOpen, isShown, isCopy, onToggle, children }) => {
  const { theme } = useTheme();
  const tones = getTeaLedgerTones(TILE_GROUND[send.kind], theme);
  const earlier = earlierViews(send);
  const chosen = isOpen ? 'bg-tea-surface' : isShown ? 'lg:bg-tea-surface' : '';
  return (
    <li data-testid="sent-card" className={`border-b border-tea-border last:border-b-0 ${send.live ? '' : 'opacity-60'}`}>
      <Button
        variant="plain"
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`relative flex w-full items-center gap-2.5 px-3 py-3 text-left transition-colors hover:bg-tea-text/5 focus:outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/30 ${chosen}`}
      >
        {(isOpen || isShown) && <span aria-hidden className={`absolute inset-x-0 top-0 h-px bg-tea-gold/40 ${isOpen ? '' : 'hidden lg:block'}`} />}
        <TeaSaveTile
          name={sendName(send)}
          saved={false}
          background={tones.markBg}
          savedColor={tones.savedBg}
          mark={TILE_WORD[send.kind]}
          caption={sentDay(send.sent_at)}
        />
        <span className="min-w-0 flex-1">
          <span className="flex h-7 items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate">
              <span className="font-display text-ui-18 font-medium leading-tight text-tea-text lg:text-ui-20">{sendName(send)}</span>
              <span className={`pl-2 text-ui-12 text-tea-text-dim ${send.kind === 'invoice' ? 'num' : 'font-sans tracking-[0.02em]'}`}>{send.title}</span>
            </span>
            <span className="shrink-0">
              {send.total_usd != null
                ? <span className="num text-ui-13 font-medium tabular-nums text-tea-text">{usd(send.total_usd)}</span>
                : <span className="num text-ui-12 tabular-nums text-tea-text-dim">{send.teas} {send.teas === 1 ? 'tea' : 'teas'}</span>}
            </span>
          </span>
          <span className="mt-0.5 flex min-h-5 flex-wrap items-center justify-between gap-x-3">
            <Activity send={send} isCopy={isCopy} />
            <span className="ml-auto flex h-5 shrink-0 items-center whitespace-nowrap"><StateWord send={send} /></span>
          </span>
          {earlier && <span className={`${NOTE} block text-ui-12 [text-wrap:balance]`}>{earlier}</span>}
        </span>
      </Button>
      {children}
    </li>
  );
};
