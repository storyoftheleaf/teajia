/** A tea space's own page. Kept apart from the page itself, so a link to it loads nothing more. */
export const teaSpacePath = (id: string) => `/tea-houses/space/${encodeURIComponent(id)}`;
