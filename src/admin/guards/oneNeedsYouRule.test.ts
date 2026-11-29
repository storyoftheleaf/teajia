import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './sourceFiles.testkit';

// GUARD: "what is waiting on me" has one rule, in shared/needsYou/.
//
// Library Waiting, the Manage Today page and the agent's whats_waiting each
// used to decide for themselves what a tea still needed, so one tea got
// different answers (todo/plans/curate-waiting-consolidation.md). Now each
// reads the one rule. Today's own list ("Teas waiting on an answer",
// teaQuestions) is gone; a second rule for a tea's next step must not return.

const read = (path: string) => readFileSync(join(REPO_ROOT, path), 'utf8');

describe('one needs-you rule', () => {
  it('Waiting and the worker both read shared/needsYou', () => {
    expect(read('src/components/curate/libraryWaiting.ts')).toMatch(/from '\.\.\/\.\.\/\.\.\/shared\/needsYou\/needsYou'/);
    expect(read('worker/src/needsYouRead.ts')).toMatch(/from '\.\.\/\.\.\/shared\/needsYou\/needsYou'/);
  });

  it('Today shows the worker\'s Waiting groups and keeps no tea rule of its own', () => {
    const today = read('src/admin/components/DashboardView.tsx');
    expect(today).not.toMatch(/teaQuestions|Teas waiting on an answer/);
    expect(today).toContain('attention.data.teas');
    expect(read('src/admin/lib/dashboardSignals.ts')).not.toMatch(/costAmount|quantityPurchased/);
  });

  it('the attention route and whats_waiting take the tea half from needsYouRead', () => {
    expect(read('worker/src/index.ts')).toMatch(/teaNeedsRows\(await readTeaNeeds\(/);
    expect(read('worker/src/mcp.ts')).toMatch(/await readTeaNeeds\(/);
  });
});
