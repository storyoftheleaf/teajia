import entries from './wisdomWordingEntries.json';
import packets from './wisdomWordingReview.json';
import { withAges } from '../../shared/teaAge';
import { sha256Hex } from './inquiryDomain';

const repairLots = new Set(packets.filter(packet => packet.wasLive).map(packet => packet.id));

const wording: Readonly<Record<string, string>> = entries;

/** These exact public lots carry the reviewed story wherever legacy fields would be read. */
export function applyReviewedWordingFallback(product: Record<string, unknown>) {
  if (typeof product.id !== 'string' || !repairLots.has(product.id)) return;
  product.description = withAges(wording[product.id] ?? '') || null;
  product.lore = null;
  product.terroir = null;
  product.processing_notes = null;
}

/** The description a public door may show for this product id: the reviewed wording for a repair lot, else what was stored. */
export function reviewedDescription<T>(productId: unknown, stored: T): T | string | null {
  const probe: Record<string, unknown> = { id: productId, description: stored };
  applyReviewedWordingFallback(probe);
  return probe.description as T | string | null;
}

export async function serveWisdomWordingReview(request: Request, accessStatus: () => Promise<number>) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers });
  const status = await accessStatus();
  if (status !== 200 || request.method === 'HEAD') return new Response(null, { status, headers });
  const rows = await Promise.all(packets.map(async ({ approvedRevision, approvedYear, ...packet }) => {
    const stored = wording[packet.id] ?? null;
    const proposed = stored === null ? null : withAges(stored);
    // The words Adrian approved, with the tea's age as it stood in the year he read them:
    // a birthday is not a change of wording.
    const revision = stored === null ? null : await sha256Hex(withAges(stored, approvedYear));
    return { ...packet, proposed, revision, approved: revision === approvedRevision };
  }));
  return Response.json(rows, { headers });
}
