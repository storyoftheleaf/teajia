import { previewLinkedTastingExcerpt, submitTastingExcerptOffer } from '../tastingExcerptOffer';
import type { ToolHandler, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope, type TicketPayload } from './tickets';

const kind = 'offer_tasting_excerpt';
interface OfferTicket extends TicketPayload {
  kind: typeof kind;
  userId: string;
  journalId: string;
  noteKey: string;
  excerpt: string;
  productId: string;
  authorPage: { id: string; display_name: string };
}
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

const offerTastingExcerpt: ToolHandler = async (env, auth, args) => {
  const journalId = text(args?.journal_entry_id);
  const noteKey = text(args?.note_key);
  const excerpt = text(args?.excerpt);
  const confirm = text(args?.confirm);
  if (!auth.userEmail) return { error: 'sign_in_required' };
  if (!journalId || !noteKey || !excerpt || journalId.length > 120 || noteKey.length > 120 || excerpt.length > 4000) {
    return { error: 'valid_journal_entry_note_key_and_excerpt_required' };
  }
  const author = { userId: auth.userId, email: auth.userEmail };
  const selection = { journalId, noteKey, excerpt };

  if (!confirm) {
    const next = await previewLinkedTastingExcerpt(env.DB, author, auth.accountId, selection);
    if ('error' in next) return next;
    const token = await issueTicket<OfferTicket>(env, { kind, userId: auth.userId, ...next }, auth.tokenId);
    return previewEnvelope({
      action: kind, ...selection, product_id: next.productId,
      byline: next.authorPage.display_name, author_profile: '/people/' + encodeURIComponent(next.authorPage.id),
      read_back: 'Offer these exact words to this tea’s shop for review. Nothing will be posted publicly.',
    }, token);
  }

  const ticket = await consumeTicket<OfferTicket, typeof kind>(env, confirm, kind, auth);
  if (!ticket || ticket.userId !== auth.userId || ticket.journalId !== journalId || ticket.noteKey !== noteKey || ticket.excerpt !== excerpt) {
    return INVALID_TICKET;
  }
  const result = await submitTastingExcerptOffer(env.DB, author, { ...selection, byline: ticket.authorPage.display_name }, ticket);
  if (result.status !== 200) return result.body;
  return { committed: true, offer: result.body };
};

export const offerTastingExcerptTools: ToolModule = {
  area: 'offer-tasting-excerpt',
  defs: [{
    name: kind,
    scope: 'signed-in',
    description: 'Offer your own exact saved tasting note for this shop’s exact tea lot under your published Teajia profile. For a note kept with offer_tea_note, use its journal_entry_id and sitting_id as note_key. Pass exactly the saved excerpt. Two-step preview/confirm. This does not approve the offer or show it anywhere public.',
    inputSchema: {
      type: 'object',
      properties: {
        journal_entry_id: { type: 'string' },
        note_key: { type: 'string' },
        excerpt: { type: 'string' },
        confirm: { type: 'string', description: 'Confirmation token from preview.' },
      },
      required: ['journal_entry_id', 'note_key', 'excerpt'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }],
  handlers: { [kind]: offerTastingExcerpt },
};
