// Which upgrade the home UX preview is showing. Outside the preview the
// home page reads 'now' and renders exactly as it does live.
import React, { createContext, useContext } from 'react';

export type HomeVersion = 'now' | '1' | '2' | '3';

const HomeVersionContext = createContext<HomeVersion>('now');

export const HomeVersionProvider: React.FC<{ version: HomeVersion; children: React.ReactNode }> = ({ version, children }) => (
  <HomeVersionContext.Provider value={version}>{children}</HomeVersionContext.Provider>
);

export function useHomeVersion(): HomeVersion {
  return useContext(HomeVersionContext);
}

/** What exists today, which decides where a door leads in upgrade 1. In the real build these come from the same reads the doors' pages make. */
export interface DoorFacts {
  teaTablePieces: number;
  upcomingSessions: number;
  housesWritten: number;
}

/**
 * Upgrade 1: every door opens onto something a person can do. A door whose
 * page is empty or still placeholders leads to the next real page in its
 * own section instead, and moves back by itself once the page has something.
 */
export function doorsThatLeadSomewhere(facts: DoorFacts) {
  const deepen = facts.teaTablePieces > 0 ? '/tea-table' : facts.upcomingSessions > 0 ? '/events' : '/read/lessons';
  const create = facts.housesWritten > 0 ? '/tea-houses' : '/advise';
  return [
    { accent: 'Discover', words: 'teachings, conversations and tea wisdom', to: '/read' },
    { accent: 'Source', words: 'fine tea and teaware, old and new, found by hand', to: '/shop' },
    { accent: 'Deepen', words: 'journal your tastings, sit at a table, share what you found', to: deepen },
    { accent: 'Create', words: 'your tea space, designed with us or inspired to make your own', to: create },
  ];
}

/** The fake shop's facts: nothing on the Tea Table, no sessions coming, no house written up, as live today. */
export const PREVIEW_FACTS: DoorFacts = { teaTablePieces: 0, upcomingSessions: 0, housesWritten: 0 };
