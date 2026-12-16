/**
 * `offer_photograph`: a photograph of a tea, from a link, kept as the caller's
 * own photograph of that tea and offered to the shop, through the same rows a
 * photo taken on the phone makes (`member_photographs`, familyRoutes.ts).
 *
 * Adrian, 2026-12-16: "A photo added to the tea that's already in the shop
 * would not go live for everyone's view, but just for that person's view.
 * Myself as the main shot manager should have a place where I could decide
 * what to bump up and how to bump it off." That place already exists: the
 * offered photographs on Manage's guest notes, where the shop places a
 * photograph on the tea page, makes it the lead, passes, restores or hides it
 * (`list_offered_photographs` and `set_photograph_use` for agents). Until the
 * shop places it, an offered photograph shows only on its author's own page
 * and in the shop's pile. With `share: "private"` it shows to its author alone.
 *
 * This is the door AR Create (docs/agents/AR-CREATE-CONTENT-MACHINE.md), or
 * any assistant, uses to hand a finished photograph to Teajia. The picture is
 * fetched once at preview and pinned by its SHA-256, so confirm stores the
 * picture that was shown. Both sizes are made by the Images binding the way
 * the phone makes them (2000 px and 480 px JPEGs, no metadata), and the same
 * per-tea and per-day limits hold inside the insert.
 */
import {
  FAMILY_FULL_LONG_EDGE, FAMILY_FULL_MAX_BYTES, FAMILY_PHOTO_TYPE, FAMILY_PHOTOS_PER_DAY,
  FAMILY_PHOTOS_PER_TEA, FAMILY_SMALL_LONG_EDGE, FAMILY_SMALL_MAX_BYTES,
} from '../../../src/lib/familyContract';
import { inspectJpeg } from '../familyJpeg';
import { ensureFamilyPage } from '../familyPages';
import { arRef, recordArHandoff } from '../keptInbox';
import { readAgentPhoto } from './curatePhotos';
import type { ToolAuth, ToolDefinition, ToolEnv, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope, type TicketPayload } from './tickets';

interface ImagesLike {
  input(stream: ReadableStream<Uint8Array>): {
    transform(options: Record<string, unknown>): {
      output(options: { format: string; quality?: number }): Promise<{ response(): Response }>;
    };
  };
}
type PhotoEnv = ToolEnv & { IMAGES?: ImagesLike };

interface OfferTicket extends TicketPayload {
  kind: 'offer_photograph';
  userId: string;
  productId: string;
  digest: string;
  share: 'private' | 'offered';
  arSourceId: string | null;
  arSourceHash: string | null;
}

type ProductRow = {
  id: string; account_id: string; name: string | null; is_public: number | null; shown_in_shop: number | null;
  status: string | null; account_status: string | null; public_enabled: number | null;
};

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

async function digestOf(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

/** A tea the caller may photograph: in the shop, or any tea of the token's own account. */
async function photographableTea(env: ToolEnv, auth: ToolAuth, productId: string): Promise<ProductRow | null> {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(productId)) return null;
  const product = await env.DB.prepare(
    `SELECT p.id, p.account_id, COALESCE(NULLIF(p.given_name, ''), p.product_name) AS name, p.is_public, p.shown_in_shop,
            p.status, a.status AS account_status, a.public_enabled
       FROM products p JOIN accounts a ON a.id = p.account_id
      WHERE p.id = ?`,
  ).bind(productId).first<ProductRow>();
  if (!product) return null;
  const inShop = Number(product.is_public) === 1 && Number(product.shown_in_shop) === 1 && product.account_status === 'active'
    && Number(product.public_enabled) === 1 && (product.status === 'Active' || product.status === 'Sold Out');
  return inShop || product.account_id === auth.accountId ? product : null;
}

/** One size of the photograph as a plain JPEG with no metadata, within its edge and byte limits. */
async function sized(images: ImagesLike, photo: { bytes: Uint8Array; type: string }, edge: number, maxBytes: number) {
  for (const quality of [82, 70, 58]) {
    try {
      const result = await images
        .input(new Blob([photo.bytes], { type: photo.type }).stream())
        .transform({ width: edge, height: edge, fit: 'scale-down', metadata: 'none' })
        .output({ format: FAMILY_PHOTO_TYPE, quality });
      const response = result.response();
      if (!response.ok) continue;
      const bytes = new Uint8Array(await response.arrayBuffer());
      const shape = inspectJpeg(bytes);
      if (!shape.ok) continue;
      if (Math.max(shape.width, shape.height) > edge) continue;
      if (bytes.length <= maxBytes) return { bytes, width: shape.width, height: shape.height };
    } catch { /* try a lower quality, then give up */ }
  }
  return null;
}

async function offerPhotograph(rawEnv: ToolEnv, auth: ToolAuth, args: any): Promise<unknown> {
  const env = rawEnv as PhotoEnv;
  const productId = text(args?.product_id, 80);
  const share = args?.share === 'private' ? 'private' : 'offered';
  const confirm = text(args?.confirm, 100);
  if (!productId) return { error: 'product_id_required', message: 'product_id is the tea, from search_tea or get_tea.' };
  const product = await photographableTea(env, auth, productId);
  if (!product) return { error: 'product_not_found', message: 'That tea is not in the shop.' };

  let photo: { bytes: Uint8Array; type: string };
  try { photo = await readAgentPhoto(args ?? {}); } catch (e) { return { error: 'photo_unreadable', message: e instanceof Error ? e.message : String(e) }; }
  const digest = await digestOf(photo.bytes);

  if (!confirm) {
    const token = await issueTicket<OfferTicket>(env, {
      kind: 'offer_photograph', accountId: auth.accountId, userId: auth.userId, productId: product.id, digest, share,
      arSourceId: arRef(args?.ar_source_id), arSourceHash: arRef(args?.ar_source_hash),
    }, auth.tokenId);
    return previewEnvelope({
      action: 'offer_photograph',
      read_back: share === 'offered'
        ? `Add this photograph to "${product.name}" as yours and offer it to the shop. It shows on your own page and waits in the shop's offered photographs until the shop places it on the tea.`
        : `Add this photograph to "${product.name}" as yours, seen by you alone.`,
      product: { id: product.id, name: product.name },
      share,
      bytes: photo.bytes.length,
    }, token);
  }

  const ticket = await consumeTicket<OfferTicket, 'offer_photograph'>(env, confirm, 'offer_photograph', auth);
  if (!ticket || ticket.userId !== auth.userId || ticket.productId !== product.id || ticket.share !== share) return INVALID_TICKET;
  if (ticket.digest !== digest) {
    return { error: 'picture_changed', message: 'That is not the picture the preview showed. Nothing was changed; preview again.' };
  }
  if (!env.MEDIA_BUCKET || !env.IMAGES) return { error: 'storage_unavailable', message: 'Photographs cannot be stored right now. Nothing was changed.' };
  const full = await sized(env.IMAGES, photo, FAMILY_FULL_LONG_EDGE, FAMILY_FULL_MAX_BYTES);
  const small = full && await sized(env.IMAGES, photo, FAMILY_SMALL_LONG_EDGE, FAMILY_SMALL_MAX_BYTES);
  if (!full || !small) return { error: 'photo_not_sized', message: 'The photograph could not be made into its two sizes. Nothing was changed.' };

  const id = crypto.randomUUID();
  const base = `family-photos/${product.account_id}/${product.id}/${id}`;
  const fullKey = `${base}-full.jpg`;
  const smallKey = `${base}-small.jpg`;
  const metadata = { customMetadata: { author_user_id: auth.userId }, httpMetadata: { contentType: FAMILY_PHOTO_TYPE } };
  await env.MEDIA_BUCKET.put(fullKey, full.bytes, metadata);
  await env.MEDIA_BUCKET.put(smallKey, small.bytes, metadata);

  // The limits are checked inside the insert, as the phone's upload does.
  let changes = 0;
  try {
    const result = await env.DB.prepare(
      `INSERT INTO member_photographs
         (id, account_id, product_id, author_user_id, full_key, small_key,
          full_bytes, small_bytes, full_width, full_height, small_width, small_height, share_state, offered_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, CASE WHEN ?13 = 'offered' THEN datetime('now') END
        WHERE (SELECT COUNT(*) FROM member_photographs WHERE author_user_id = ?4 AND product_id = ?3 AND removed_by_member_at IS NULL) < ?14
          AND (SELECT COUNT(*) FROM member_photographs WHERE author_user_id = ?4 AND created_at >= datetime('now', '-1 day')) < ?15`,
    ).bind(
      id, product.account_id, product.id, auth.userId, fullKey, smallKey,
      full.bytes.length, small.bytes.length, full.width, full.height, small.width, small.height, share,
      FAMILY_PHOTOS_PER_TEA, FAMILY_PHOTOS_PER_DAY,
    ).run();
    changes = Number(result.meta?.changes ?? 0);
  } finally {
    if (!changes) {
      await env.MEDIA_BUCKET.delete(fullKey);
      await env.MEDIA_BUCKET.delete(smallKey);
    }
  }
  if (!changes) {
    return { error: 'photo_limit', message: `A person keeps up to ${FAMILY_PHOTOS_PER_TEA} photographs of one tea and ${FAMILY_PHOTOS_PER_DAY} a day. Nothing was changed.` };
  }
  if (ticket.arSourceId) {
    await recordArHandoff(env.DB, { accountId: product.account_id, userId: auth.userId }, { kind: 'member_photograph', id }, { id: ticket.arSourceId, hash: ticket.arSourceHash });
  }
  // Offering puts it on the author's own page; the first share makes that page.
  if (share === 'offered') {
    const person = await env.DB.prepare('SELECT id, email, name FROM users WHERE id = ?').bind(auth.userId)
      .first<{ id: string; email: string | null; name: string | null }>();
    if (person) await ensureFamilyPage(env.DB, { userId: person.id, email: person.email ?? auth.userEmail, name: person.name ?? '' });
  }
  return {
    committed: true,
    photograph_id: id,
    product: { id: product.id, name: product.name },
    share,
    next: share === 'offered'
      ? 'It waits in the shop\'s offered photographs (list_offered_photographs); set_photograph_use places it on the tea, makes it the lead, or passes.'
      : 'Only you see it.',
  };
}

const defs: ToolDefinition[] = [
  {
    name: 'offer_photograph',
    scope: 'signed-in',
    description: [
      'Add a photograph of a tea as your own, from an https link or base64, and offer it to the shop (share "offered", the default) or keep it to yourself (share "private").',
      'An offered photograph shows on your own page and waits in the shop\'s offered photographs, where the shop places it on the tea page, makes it the lead picture, passes on it or hides it (list_offered_photographs, set_photograph_use).',
      'Nothing reaches the public tea page until the shop places it. Tea photographs stay in true colour as shot. Two-step preview/confirm; confirm sends the same picture again.',
    ].join(' '),
    inputSchema: {
      type: 'object',
      properties: {
        product_id: { type: 'string', description: 'The tea, from search_tea or get_tea.' },
        image_url: { type: 'string', description: 'https link to the photograph (jpeg, png, webp or heic, up to 6 MiB).' },
        image_base64: { type: 'string', description: 'Or the photograph itself.' },
        mime_type: { type: 'string', description: 'With image_base64: image/jpeg, image/png, image/webp or image/heic.' },
        share: { type: 'string', enum: ['offered', 'private'], description: 'Default offered.' },
        ar_source_id: { type: 'string', description: 'Optional: the AR Create source this photograph came from, kept as its trace.' },
        ar_source_hash: { type: 'string', description: 'Optional: that source\'s hash.' },
        confirm: { type: 'string', description: 'The confirmation_token from the preview.' },
      },
      required: ['product_id'],
      additionalProperties: false,
    },
  },
];

export const offerPhotographTools: ToolModule = {
  area: 'offer-photograph',
  defs,
  handlers: { offer_photograph: offerPhotograph },
};
