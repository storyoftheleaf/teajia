// Being found on Google and by AI assistants (docs/claude/search.md).
//
// One switch for everything that makes the site easier to find: the words a
// crawler reads on each tea, story, tea space and Wisdom page, the full site
// maps, and the open robots.txt and llms.txt. Off until Adrian says to turn it
// on (2026-12-24: "I'm open to putting all that together as long as it's not
// switched on. I don't need eyes on this yet."). While it is off, the site
// tells search engines and AI crawlers exactly what it told them before.
//
// An explicit setting wins over the constant, either way: the build reads
// VITE_SEARCH_OPEN ('true' or 'false'), the edge reads the SEARCH_OPEN
// variable. Neither is set on the live site. A local check of the open state
// sets both.
export const SEARCH_OPEN = false;

type Env = { SEARCH_OPEN?: string; VITE_SEARCH_OPEN?: string } | null | undefined;

/** Whether search engines and AI assistants get the full pages, at the edge or in the build. */
export function searchOpen(env?: Env): boolean {
  const setting = env?.SEARCH_OPEN ?? env?.VITE_SEARCH_OPEN;
  if (setting === 'true') return true;
  if (setting === 'false') return false;
  return SEARCH_OPEN;
}
