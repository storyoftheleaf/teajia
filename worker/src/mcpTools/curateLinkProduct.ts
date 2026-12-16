/**
 * curate_link_product: join a Curate tea to a shop product that was made
 * without it (Adrian, 2026-12-16: the 600 Year Gushu Red listing had no link
 * to its Curate record, so the tree's age he confirmed could not reach the
 * page). After the link, the Curate plant and place fields flow to the product
 * by the 0181 trigger, and are copied once here so the product agrees now.
 *
 * Only an unlinked pair is joined: a tea already promoted, or a product that
 * already belongs to another Curate tea, is refused. Nothing about stock,
 * cost or price changes.
 */
import type { ToolModule, ToolEnv, ToolAuth } from './registry';
import { issueTicket, consumeTicket, previewEnvelope, INVALID_TICKET } from './tickets';
import { requireCurateManager } from '../curateMutations';
import { loadPromotableCompassEntry, CompassPromotionError } from '../curatePromotion';

type Row = Record<string, unknown>;
interface LinkTicket { kind: 'curate:link-product'; accountId: string; userId: string; teaId: string; productId: string }

const PLANT_PLACE = ['plant_kind', 'plant_kind_source', 'plant_age_years', 'plant_age_source', 'place_mountain', 'place_mountain_source'] as const;

/** Why this pair cannot be joined, or null when it can. */
export function linkRefusal(entry: Row, product: Row | null, otherLinks: number): string | null {
  if (!product) return 'No product with that id in this shop.';
  if (entry.draft_product_id && entry.draft_product_id !== product.id) return 'This Curate tea is already linked to another product.';
  if (product.source_compass_entry_id && product.source_compass_entry_id !== entry.id) return 'This product already belongs to another Curate tea.';
  if (otherLinks > 0) return 'Another product already points at this Curate tea.';
  return null;
}

async function load(env: ToolEnv, auth: ToolAuth, teaId: string, productId: string) {
  let entry: Row;
  try { entry = await loadPromotableCompassEntry(env.DB, auth, teaId, true); }
  catch (error) { if (error instanceof CompassPromotionError) return { error: error.message }; throw error; }
  const product = await env.DB.prepare('SELECT * FROM products WHERE id = ? AND account_id = ?').bind(productId, auth.accountId).first<Row>();
  const others = await env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE account_id = ? AND source_compass_entry_id = ? AND id != ?')
    .bind(auth.accountId, teaId, productId).first<{ n: number }>();
  const refusal = linkRefusal(entry, product, others?.n ?? 0);
  return refusal ? { error: refusal } : { entry, product: product! };
}

export const curateLinkProductTools: ToolModule = {
  area: 'Curate inventory promotion',
  defs: [{
    name: 'curate_link_product',
    scope: 'stock:write',
    description: 'Preview and confirm joining a Curate tea to an existing shop product that was made without it, so its plant and place fields (mother tree, old tree, tree age, mountain) reach the tea page. Refuses a tea or product already linked elsewhere. Changes no stock, cost or price. Read the preview to Adrian before confirming.',
    inputSchema: { type: 'object', properties: { tea_id: { type: 'string' }, product_id: { type: 'string' }, confirm: { type: 'string' } }, required: ['tea_id', 'product_id'], additionalProperties: false },
  }],
  handlers: {
    curate_link_product: async (env, auth, args) => {
      await requireCurateManager(env.DB, auth);
      const teaId = String(args?.tea_id ?? '').trim();
      const productId = String(args?.product_id ?? '').trim();
      if (!teaId || !productId) throw new Error('tea_id and product_id are required');
      if (!args?.confirm) {
        const found = await load(env, auth, teaId, productId);
        if ('error' in found) return found;
        const copies = Object.fromEntries(PLANT_PLACE.map(column => [column, found.entry[column] ?? null]));
        return previewEnvelope({
          action: 'link_curate_tea_to_product', tea_id: teaId, tea: found.entry.name, product_id: productId, product: found.product.product_name,
          copies_to_product: copies, stock_cost_price_unchanged: true,
        }, await issueTicket(env, { kind: 'curate:link-product', accountId: auth.accountId, userId: auth.userId, teaId, productId } satisfies LinkTicket, auth.tokenId));
      }
      const ticket = await consumeTicket<LinkTicket, 'curate:link-product'>(env, String(args.confirm), 'curate:link-product', auth);
      if (!ticket || ticket.userId !== auth.userId || ticket.teaId !== teaId || ticket.productId !== productId) return INVALID_TICKET;
      const found = await load(env, auth, teaId, productId);
      if ('error' in found) return found;
      await env.DB.batch([
        env.DB.prepare(`UPDATE products SET source_compass_entry_id = ?, ${PLANT_PLACE.map(column => `${column} = ?`).join(', ')} WHERE id = ? AND account_id = ?`)
          .bind(teaId, ...PLANT_PLACE.map(column => found.entry[column] ?? null), productId, auth.accountId),
        env.DB.prepare("UPDATE tea_compass_entries SET draft_product_id = ?, updated_at = datetime('now') WHERE id = ? AND account_id = ?")
          .bind(productId, teaId, auth.accountId),
      ]);
      return { committed: true, tea_id: teaId, product_id: productId };
    },
  },
};
