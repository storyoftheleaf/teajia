// Launch 4, tea houses as Adrian's portfolio (slice K5 part two of
// https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-4-run.md, "Tea Houses as a
// portfolio (Adrian, 2026-11-26)"; the section is in docs/SECTIONS.md).
//
// One switch for the public portfolio: the Overview at /tea-houses, Build at
// /tea-houses/build, Work at /tea-houses/work and each house's page at
// /tea-houses/work/:slug, Visit's line to a house's page, and the worker's
// public routes under /api/tea-houses, Visit (/tea-houses/visit) now opens the tea spaces page
// with each house's photograph and next session, and the Manage form where
// Adrian writes his part in each house (closed with the rest, A4 review,
// findings 10 and 11). Off until Adrian ships Launch 4.
//
// An explicit setting wins over the constant, either way: the site reads
// VITE_TEA_HOUSES_OPEN ('true' or 'false'), the worker reads the
// TEA_HOUSES_OPEN variable. Neither is set on the live site. A test or a local
// check of the open state sets it to 'true'.
export const TEA_HOUSES_OPEN = true;

/**
 * The section's name on its pages. Not final (Adrian has not said yes to
 * "Tea Houses" as the page title), so it lives here alone and every page reads
 * it from here.
 */
export const TEA_HOUSES_TITLE = 'Tea Houses';

/** The name of the tea spaces page and of each space's page (Adrian chose "tea spaces" over "tea house", 2026-11-27). It sits under Tea table since 2026-12-07. */
export const TEA_SPACES_TITLE = 'Tea spaces';
/** The line under the section's name, on its own page and on Home's door (its link preview in functions/_middleware.ts DOOR_META says the same). */
export const TEA_SPACES_LINE = 'Rooms made for sitting with tea, in homes and in tea houses.';

type Env = { TEA_HOUSES_OPEN?: string } | null | undefined;

/** Whether the tea house portfolio is open, on the site or in the worker. */
export function teaHousesOpen(env?: Env): boolean {
  if (env?.TEA_HOUSES_OPEN === 'true') return true;
  if (env?.TEA_HOUSES_OPEN === 'false') return false;
  let site: string | undefined;
  try {
    site = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_TEA_HOUSES_OPEN;
  } catch {
    site = undefined;
  }
  if (site === 'true') return true;
  if (site === 'false') return false;
  return TEA_HOUSES_OPEN;
}
