import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttentionItem } from '../../../lib/attentionTypes';

const state = vi.hoisted(() => ({ wide: true }));
vi.mock('../../../hooks/useIsWide', () => ({ useIsWide: () => state.wide }));
vi.mock('./SinceYesterday', () => ({ useShopSends: () => ({ data: [] }) }));
vi.mock('./OpenedRow', () => ({
  Question: ({ question }: { question: string }) => <p>{question}</p>,
  OpenedOrder: ({ item, next }: { item?: AttentionItem; next?: { name: string } | null }) => <article>opened {item?.person}{next ? `, next ${next.name}` : ''}</article>,
  OpenedAsk: ({ more }: { more: string }) => <article>{more}</article>,
}));
import { PileDesk, pileCount, type Pile } from './PileDesk';
import type { OrderMoves } from './useOrderMoves';

const claim = (id: string, person: string, amount: number): AttentionItem => ({ kind: 'claim', id, person, amount_usd: amount, method: 'Wise', label: '', meta: null, waiting_since: new Date().toISOString(), href: '/' });
const moves = { done: new Map(), busy: new Set(), failed: new Map(), hold: (items: AttentionItem[]) => items } as unknown as OrderMoves;
const short: Pile[] = [
  { id: 'money', rows: [claim('a', 'Mei', 64), claim('b', 'Alba', 20)].map(order => ({ key: `claim-${order.id}`, order })) },
  { id: 'settle', rows: [{ key: 'q', title: 'Aged Liu Bao', line: 'Is it private?', more: 'Only you can say.', actions: [{ label: 'Answer', onClick: () => {} }] }] },
];
const draw = (path: string, chosen: Pile['id'] | null, whole = false, piles: Pile[] = short) => renderToStaticMarkup(
  <MemoryRouter initialEntries={[path]}><PileDesk piles={piles} moves={moves} whole={whole} chosen={chosen} choosePile={() => {}} aside={<p>beside</p>} /></MemoryRouter>);

beforeEach(() => { state.wide = true; });

describe('one pile at a time', () => {
  it('shows every pile with its count, and only the chosen one worked through', () => {
    const html = draw('/account?pile=money', 'money');
    expect(html).toContain('ledger-pile-money');
    expect(html).toContain('ledger-pile-settle');
    expect(html).toContain('Mei');
    expect(html).toContain('Received');
    expect(html).not.toContain('Aged Liu Bao');
    expect(html).toContain('beside');
  });

  it('opens any row to say what it is, with the next one to hand', () => {
    expect(draw('/account?pile=money&row=claim-a', 'money')).toContain('opened Mei, next Alba');
    expect(draw('/account?pile=settle&row=q', 'settle')).toContain('Only you can say.');
  });

  it('shows a light day whole', () => {
    const html = draw('/account', null, true);
    expect(html).toContain('Mei');
    expect(html).toContain('Aged Liu Bao');
    expect(html).not.toContain('ledger-pile-money');
  });

  it('on a phone shows the piles first, then one pile with a way back', () => {
    state.wide = false;
    const many: Pile[] = [{ id: 'money', rows: Array.from({ length: 9 }, (_, i) => ({ key: `claim-${i}`, order: claim(String(i), `Person ${i}`, 10) })) }, short[1]];
    const first = draw('/account', null, false, many);
    expect(first).toContain('ledger-pile-money');
    expect(first).not.toContain('Received');
    expect(first).toContain('Aged Liu Bao'); // a short pile needs no step of its own
    const step = draw('/account?pile=settle', 'settle');
    expect(step).toContain('Today');
    expect(step).toContain('Aged Liu Bao');
  });

  it('stops counting a row once it is done', () => {
    const done = { ...moves, done: new Map([['claim-a', { item: short[0].rows[0].order!, words: 'Received' }]]) } as unknown as OrderMoves;
    expect(pileCount(short[0], moves)).toBe(2);
    expect(pileCount(short[0], done)).toBe(1);
  });
});
