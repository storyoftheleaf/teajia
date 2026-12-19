import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CuratorNotesChoice, curatorCandidates, setCuratorNote } from './CuratorNotesChoice';
import { AlcoveCharacterBand } from '../shop/alcove/AlcoveCharacterBand';
import type { TastingData } from '../../types';

const tasting = {
  flavor: ['honey'],
  notes: [
    'A legacy string note',
    { id: 'mine', text: 'Picked from one old tree above the village.' },
    { id: 'blank', text: '   ' },
    { id: 'guest', text: 'A guest wrote this', sourceJournalEntryId: 'journal-1' },
    { id: 'promoted', text: 'Promoted words', sourceAuthor: { initial: 'M' } },
  ],
} as unknown as TastingData;

describe("Curator's notes choice", () => {
  it('offers only the shop’s own written notes', () => {
    expect(curatorCandidates(tasting).map(note => note.id)).toEqual(['mine']);
  });

  it('starring one note leaves every other note exactly as it was', () => {
    const next = setCuratorNote(tasting, 'mine', true);
    expect(next.notes).toEqual([
      'A legacy string note',
      { id: 'mine', text: 'Picked from one old tree above the village.', starred: true },
      { id: 'blank', text: '   ' },
      { id: 'guest', text: 'A guest wrote this', sourceJournalEntryId: 'journal-1' },
      { id: 'promoted', text: 'Promoted words', sourceAuthor: { initial: 'M' } },
    ]);
    expect(next.flavor).toEqual(['honey']);
    const cleared = setCuratorNote(next, 'mine', false);
    expect((cleared.notes as Array<{ starred?: boolean }>)[1].starred).toBeUndefined();
  });

  it('says plainly whether each note is on the tea page', () => {
    const markup = renderToStaticMarkup(<CuratorNotesChoice value={setCuratorNote(tasting, 'mine', true)} onChange={() => {}} />);
    expect(markup).toContain('Curator&#x27;s notes'.replace('&#x27;', '’'));
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain('On the tea page');
    expect(markup).not.toContain('A guest wrote this');
  });

  it('a chosen note shows on the shop’s own tea page, signed by the curator', () => {
    const item = { id: 'lot', tastingSource: 'owner', tasting: setCuratorNote(tasting, 'mine', true) } as never;
    const markup = renderToStaticMarkup(<AlcoveCharacterBand verifiedOnly item={item} legacyNotes={[]} />);
    expect(markup).toContain('data-testid="curator-notes"');
    expect(markup).toContain('Picked from one old tree above the village.');
    expect(markup).toContain('Teajia, curator');
  });

  it('on the tea page the chosen note stands above the facts, signed with his name and page', () => {
    const item = { id: 'lot', tastingSource: 'owner', tasting: setCuratorNote(tasting, 'mine', true) } as never;
    const markup = renderToStaticMarkup(<MemoryRouter><AlcoveCharacterBand part="lot" item={item} legacyNotes={[]} /></MemoryRouter>);
    expect(markup).toContain('data-testid="own-tasting"');
    expect(markup).toContain('Picked from one old tree above the village.');
    expect(markup).toContain('Adrian Rasmussen');
    expect(markup).toContain('href="/people/adrian-rasmussen"');
    expect(markup).not.toContain('data-testid="curator-notes"');
  });

  it('a long note folds to three lines with Read more, and guest quotes fold after the first', () => {
    const chosen = setCuratorNote(tasting, 'mine', true);
    const notes = (chosen.notes ?? []).map(note => typeof note !== 'string' && note.id === 'mine' ? { ...note, text: 'A long pour. '.repeat(30) } : note);
    const item = { id: 'lot', tastingSource: 'owner', tasting: { ...chosen, notes } } as never;
    const guests = [1, 2, 3].map(n => ({ id: 'g' + n, productId: 'lot', text: 'Guest words ' + n, attributionName: 'Guest ' + n, attributionDetail: null, publishedAt: '2026-12-01' }));
    const markup = renderToStaticMarkup(<MemoryRouter><AlcoveCharacterBand part="lot" item={item} legacyNotes={[]} impressions={guests} /></MemoryRouter>);
    expect(markup).toContain('line-clamp-3');
    expect(markup).toContain('Read more');
    expect(markup).toContain('Guest words 1');
    expect(markup).not.toContain('Guest words 2');
    expect(markup).toContain('More notes (2)');
  });
});

