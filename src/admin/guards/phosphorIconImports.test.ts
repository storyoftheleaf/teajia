import { describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';

/**
 * Phosphor icons come in one file each. The package's front door
 * (`@phosphor-icons/react`) builds all of its icons when a page first loads in
 * development, about a second of work on every load, which made the admin
 * behaviour tests time out in CI (2026-12-16). Production shakes the rest
 * away, so only the development site and the tests felt it. Import each icon
 * from `@phosphor-icons/react/dist/csr/<Name>`; type-only imports are fine.
 */
describe('Phosphor icons are imported one file each', () => {
  it('no value import from the package front door', () => {
    let found = '';
    try {
      found = execSync(`grep -rnE "^import [^t].*from '@phosphor-icons/react'|^} from '@phosphor-icons/react'" src --include=*.ts --include=*.tsx`, { encoding: 'utf8' });
    } catch { found = ''; }
    expect(found.trim()).toBe('');
  });
});
