import { describe, expect, it } from 'vitest';
import type { TeaDiscoveryProfile } from './types';
import { recommend } from './recommendations';

const learn = (level: string, flavor: string) =>
  recommend({ level, answers: { flavor } } as unknown as TeaDiscoveryProfile)[0];

describe('Where to begin', () => {
  it('never sends a reader back to the Lessons page they started from', () => {
    for (const level of ['curious', 'practicing', 'devoted']) {
      for (const flavor of ['light', 'roasted', 'deep', 'unsure']) expect(learn(level, flavor).to).toMatch(/^\/wisdom\//);
    }
  });
  it('opens the family a beginner said they like', () => {
    expect(learn('curious', 'roasted')).toMatchObject({ title: 'What oolong is', to: '/wisdom/family/oolong' });
  });
});
