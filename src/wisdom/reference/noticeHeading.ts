/**
 * The heading over what people often notice in a kind of tea, on a tea's page.
 * Short, and plain that it is about the kind, not this tea (Adrian, 2026-12-07):
 * "Phoenix Dancong in general", never "What people often notice in Phoenix Dancong".
 */
export function styleInGeneral(styleName: string): string {
  const name = styleName.trim();
  return name ? `${name.charAt(0).toUpperCase()}${name.slice(1)} in general` : 'In general';
}

const NOTICE_IN = /^what people often notice in\s+(.+)$/i;

/** The X of a "What people often notice in X" label, or null when the label is not one. */
export function noticeSubject(label: string): string | null {
  return label.trim().match(NOTICE_IN)?.[1]?.trim() || null;
}

/** A Wisdom label shown on a tea's page; a "What people often notice in X" label becomes "X in general". */
export function teaPageLabel(label: string): string {
  const subject = noticeSubject(label);
  return subject ? styleInGeneral(subject) : label;
}
