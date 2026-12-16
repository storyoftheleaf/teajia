import { describe, expect, it } from 'vitest';
import { allSourceFiles, lineOf } from './sourceFiles.testkit';

// GUARD: Phosphor icons come in one file each.
//
// The package's front door (`@phosphor-icons/react`) builds all of its icons
// when a page first loads in development, about a second of work on every
// load, which made the admin behaviour tests time out in CI (2026-12-16).
// Production shakes the rest away, so only the development site and the tests
// felt it. Import each icon from `@phosphor-icons/react/dist/csr/<Name>`;
// type-only imports (`import type { IconProps }`) are fine.

// An import or re-export that starts a line, is not `import type`, and ends in
// the front door. `[^;'"]*` crosses line breaks, so a multi-line brace list is
// caught as well as a one-line import, with either kind of quote.
const FRONT_DOOR_VALUE_IMPORT = /^(?:import|export)\s+(?!type\b)[^;'"]*\bfrom\s+['"]@phosphor-icons\/react['"]/gm;

describe('Phosphor icons are imported one file each', () => {
  it('no value import from the package front door', () => {
    const found = allSourceFiles().flatMap(f =>
      [...f.text.matchAll(FRONT_DOOR_VALUE_IMPORT)].map(m => `${f.rel}:${lineOf(f.text, m.index ?? 0)}`));
    expect(found, "Import each icon from '@phosphor-icons/react/dist/csr/<Name>'").toEqual([]);
  });
});
