// Launch 2, "a few hosts" (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-2-run.md).
//
// Service availability for creating a table and using its private pages.
// With anyoneHostsOpen, a signed-in member can host and confirm guests.
// Automatic seating is a separate option (worker/src/hostApproval.ts).
// If the service is off, the public entry explains the interruption and
// private table URLs still show the site's not-found page.
//
// An explicit setting wins over the constant, either way: the site reads
// VITE_FEW_HOSTS_OPEN ('true' or 'false'), the worker reads the
// FEW_HOSTS_OPEN variable. Neither is set on the live site. A local check of
// the open state sets it to 'true'.
export const FEW_HOSTS_OPEN = true;

type Env = { FEW_HOSTS_OPEN?: string } | null | undefined;

/** Whether Launch 2 is open, on the site or in the worker. */
export function fewHostsOpen(env?: Env): boolean {
  if (env?.FEW_HOSTS_OPEN === 'true') return true;
  if (env?.FEW_HOSTS_OPEN === 'false') return false;
  let site: string | undefined;
  try {
    site = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_FEW_HOSTS_OPEN;
  } catch {
    site = undefined;
  }
  if (site === 'true') return true;
  if (site === 'false') return false;
  return FEW_HOSTS_OPEN;
}
