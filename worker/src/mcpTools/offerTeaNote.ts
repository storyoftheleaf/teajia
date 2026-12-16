/**
 * `offer_tea_note`: a person's own words about a tea, kept in their own
 * tasting journal for it as one more sitting, seen by them alone.
 *
 * Adrian, 2026-12-16: things go live on their own, but only in the sharer's
 * own view, and he decides what is bumped up to everyone. His words on a tea
 * therefore land in his journal (`customer_tasting_journal`, private until he
 * shares the tasting), not in `set_curator_notes`, which is public at once.
 * Bumping up uses the steps that already exist: the Share step on the tasting
 * (`member_tasting_shares`) and the shop's starred excerpts
 * (`list_tasting_excerpts`, `approve_tasting_excerpt`). No second place.
 *
 * The words are added as a new sitting, never by editing the entry's note, so
 * the journal's join rule (`src/lib/tastingJournalMerge.ts`) keeps them when a
 * phone pushes an older copy: sittings are united by id. The write only lands
 * if the sittings are still what was read, so two writes cannot lose one.
 *
 * AR Create (docs/agents/AR-CREATE-CONTENT-MACHINE.md) uses it to hand back a
 * tea note it shaped from his own words, with its source as the trace.
 */
import { arRef, recordArHandoff } from '../keptInbox';
import { photographableTea } from './offerPhotograph';
import type { ToolAuth, ToolDefinition, ToolEnv, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope, type TicketPayload } from './tickets';

const MAX_WORDS = 4000;
/** Why a sitting after the first exists; the journal asks every later sitting for one. */
const LATER_SITTING_REASON = 'Words kept from a conversation';

interface NoteTicket extends TicketPayload {
  kind: 'offer_tea_note';
  userId: string;
  productId: string;
  words: string;
  arSourceId: string | null;
  arSourceHash: string | null;
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

function sittingsOf(stored: string | null | undefined): unknown[] | null {
  if (!stored) return [];
  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function offerTeaNote(env: ToolEnv, auth: ToolAuth, args: any): Promise<unknown> {
  const productId = text(args?.product_id, 80);
  const raw = typeof args?.words === 'string' ? args.words.trim() : '';
  const confirm = text(args?.confirm, 100);
  if (!productId) return { error: 'product_id_required', message: 'product_id is the tea, from search_tea or get_tea.' };
  if (!raw) return { error: 'words_required', message: 'words are what the person said about the tea, as they said it.' };
  if (raw.length > MAX_WORDS) return { error: 'words_too_long', message: `Keep a tea note under ${MAX_WORDS} characters.` };
  if (!auth.userEmail) return { error: 'sign_in_required', message: 'A tea note is kept in a signed-in person\'s own journal.' };
  const product = await photographableTea(env, auth, productId);
  if (!product) return { error: 'product_not_found', message: 'That tea is not in the shop.' };

  if (!confirm) {
    const token = await issueTicket<NoteTicket>(env, {
      kind: 'offer_tea_note', accountId: auth.accountId, userId: auth.userId, productId: product.id, words: raw,
      arSourceId: arRef(args?.ar_source_id), arSourceHash: arRef(args?.ar_source_hash),
    }, auth.tokenId);
    return previewEnvelope({
      action: 'offer_tea_note',
      read_back: `Keep these words in your own journal for "${product.name}", seen by you alone until you share the tasting.`,
      product: { id: product.id, name: product.name },
      words: raw,
    }, token);
  }

  const ticket = await consumeTicket<NoteTicket, 'offer_tea_note'>(env, confirm, 'offer_tea_note', auth);
  if (!ticket || ticket.userId !== auth.userId || ticket.productId !== product.id || ticket.words !== raw) return INVALID_TICKET;

  const stored = await env.DB.prepare(
    'SELECT id, tastings FROM customer_tasting_journal WHERE user_id = ? AND product_id = ?',
  ).bind(auth.userEmail, product.id).first<{ id: string; tastings: string | null }>();
  const sittings = sittingsOf(stored?.tastings);
  if (!sittings) return { error: 'journal_unreadable', message: 'Your journal entry for this tea could not be read. Nothing was changed.' };

  const now = new Date().toISOString();
  const sitting = {
    id: `note-${crypto.randomUUID()}`,
    createdAt: now,
    tasting: { notes: [raw] },
    sourceType: 'product',
    ...(sittings.length ? { reason: LATER_SITTING_REASON } : {}),
  };
  const tastings = JSON.stringify([...sittings, sitting]);

  let journalId = stored?.id ?? null;
  if (stored) {
    const result = await env.DB.prepare(
      'UPDATE customer_tasting_journal SET tastings = ? WHERE id = ? AND tastings IS ?',
    ).bind(tastings, stored.id, stored.tastings).run();
    if (!Number(result.meta?.changes ?? 0)) {
      return { error: 'journal_changed', message: 'Your journal for this tea changed while this was kept. Nothing was changed; confirm again from a new preview.' };
    }
  } else {
    journalId = crypto.randomUUID();
    const note = JSON.stringify({ tasting: { notes: [raw] }, updatedAt: now });
    const result = await env.DB.prepare(
      `INSERT INTO customer_tasting_journal (id, account_id, user_id, product_id, product_name, note, tastings, archived, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
       ON CONFLICT(user_id, product_id) DO NOTHING`,
    ).bind(journalId, auth.accountId, auth.userEmail, product.id, product.name, note, tastings, now).run();
    if (!Number(result.meta?.changes ?? 0)) {
      return { error: 'journal_changed', message: 'Your journal for this tea changed while this was kept. Nothing was changed; confirm again from a new preview.' };
    }
  }

  if (ticket.arSourceId) {
    await recordArHandoff(env.DB, { accountId: auth.accountId, userId: auth.userId }, { kind: 'tea_note', id: sitting.id }, { id: ticket.arSourceId, hash: ticket.arSourceHash });
  }
  return {
    committed: true,
    journal_entry_id: journalId,
    sitting_id: sitting.id,
    product: { id: product.id, name: product.name },
    next: 'Only you see it. Sharing the tasting offers it to the shop, where it can be starred onto the tea page.',
  };
}

const defs: ToolDefinition[] = [
  {
    name: 'offer_tea_note',
    scope: 'signed-in',
    description: [
      'Keep a person\'s own words about a tea in their own tasting journal for it, as one more sitting, seen by them alone.',
      'Use this, not set_curator_notes, for words that should wait in the person\'s own view: nothing reaches the public tea page until they share the tasting and the shop stars it.',
      'words are what the person said, in their own words, never rewritten. Two-step preview/confirm; confirm sends the same words again.',
    ].join(' '),
    inputSchema: {
      type: 'object',
      properties: {
        product_id: { type: 'string', description: 'The tea, from search_tea or get_tea.' },
        words: { type: 'string', description: `The person's own words about the tea, up to ${MAX_WORDS} characters.` },
        ar_source_id: { type: 'string', description: 'Optional: the AR Create source these words came from, kept as their trace.' },
        ar_source_hash: { type: 'string', description: 'Optional: that source\'s hash.' },
        confirm: { type: 'string', description: 'The confirmation_token from the preview.' },
      },
      required: ['product_id', 'words'],
      additionalProperties: false,
    },
  },
];

export const offerTeaNoteTools: ToolModule = {
  area: 'offer-tea-note',
  defs,
  handlers: { offer_tea_note: offerTeaNote },
};
