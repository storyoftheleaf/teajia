/**
 * The kept inbox for assistants (worker/src/keptInbox.ts): `keep_this` leaves
 * what the person shared for AR Create, `list_kept` shows what is waiting, and
 * `mark_kept_taken` is AR Create saying it has it.
 *
 * `keep_this` is one step with no ticket: it changes nothing anyone else sees,
 * the way Curate suggestions are one step. It is still audited, because it is
 * not read-only. Any signed-in token may keep and read its own person's inbox,
 * read-only tokens included, because a cloud thread's token is read-only and
 * keeping writes only to that person's own private inbox.
 */
import { ABOUT_TYPES, arRef, keepInInbox, keptEntry, KEPT_KINDS, listKept, markKeptTaken, readKeptInput } from '../keptInbox';
import type { ToolAuth, ToolDefinition, ToolEnv, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope, type TicketPayload } from './tickets';

interface TakenTicket extends TicketPayload {
  kind: 'mark_kept_taken';
  userId: string;
  keptId: string;
  arSourceId: string;
  arSourceHash: string | null;
}

async function markTaken(env: ToolEnv, auth: ToolAuth, args: any) {
  const keptId = typeof args?.kept_id === 'string' ? args.kept_id.trim() : '';
  const arSourceId = arRef(args?.ar_source_id);
  const arSourceHash = arRef(args?.ar_source_hash);
  if (!keptId) return { error: 'kept_id_required', message: 'kept_id is from list_kept.' };
  if (!arSourceId) return { error: 'ar_source_id_required', message: 'ar_source_id is the AR Create source that now holds it.' };
  const entry = await keptEntry(env.DB, auth.userId, keptId);
  if (!entry) return { error: 'not_found', message: 'No entry of yours has that kept_id.' };
  if (entry.taken_at) return { error: 'already_taken', message: `Taken on ${entry.taken_at} as ${entry.ar_source_id}.` };

  const confirm = typeof args?.confirm === 'string' ? args.confirm.trim() : '';
  if (!confirm) {
    const token = await issueTicket<TakenTicket>(env, {
      kind: 'mark_kept_taken', accountId: auth.accountId, userId: auth.userId, keptId, arSourceId, arSourceHash,
    }, auth.tokenId);
    return previewEnvelope({
      action: 'mark_kept_taken',
      read_back: `AR Create holds this ${entry.kind} as ${arSourceId}. Teajia drops its words and link and keeps only the trace.`,
      kept_id: keptId,
      ar_source_id: arSourceId,
      ar_source_hash: arSourceHash,
    }, token);
  }
  const ticket = await consumeTicket<TakenTicket, 'mark_kept_taken'>(env, confirm, 'mark_kept_taken', auth);
  if (!ticket || ticket.userId !== auth.userId || ticket.keptId !== keptId || ticket.arSourceId !== arSourceId || ticket.arSourceHash !== arSourceHash) {
    return INVALID_TICKET;
  }
  if (!await markKeptTaken(env.DB, auth.userId, keptId, arSourceId, arSourceHash)) {
    return { error: 'already_taken', message: 'It was taken in the meantime. Nothing was changed.' };
  }
  return { committed: true, kept_id: keptId, ar_source_id: arSourceId };
}

const defs: ToolDefinition[] = [
  {
    name: 'keep_this',
    scope: 'signed-in',
    description: [
      'Keep something the person shared, for AR Create, where everything they share is kept and shaped. Use it whenever they tell a story, describe a tea, a person, a space, a trip or a sit, decide how something should feel, or share a photograph or film:',
      'their exact words (never a summary or your rewording) as kind "words";',
      'a passage of the talk as kind "chat", one line per turn starting with who spoke;',
      'a photograph, film or page by its https link in media_url, kinds "photo", "film", "link".',
      'Tag what it is about in about. said_where names the thread or app. Never keep prices, costs, a tea\'s source or supplier, or other people\'s private details. Nothing is shown to anyone else.',
    ].join(' '),
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: [...KEPT_KINDS], description: 'Default words.' },
        words: { type: 'string', description: 'Exactly what was said or written. Required for words and chat; a caption for a photo or film.' },
        media_url: { type: 'string', description: 'https link to the photograph, film or page.' },
        about: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: [...ABOUT_TYPES] },
              name: { type: 'string', description: 'As the person would say it.' },
              id: { type: 'string', description: 'Optional: a T code, product id or slug.' },
            },
            required: ['type', 'name'],
            additionalProperties: false,
          },
        },
        said_where: { type: 'string', description: 'Where it was said: a thread title, "voice note", an app.' },
        said_at: { type: 'string', description: 'When it was said, ISO date or time, if not now.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_kept',
    scope: 'signed-in',
    annotations: { readOnlyHint: true },
    description: 'What the person kept with keep_this. waiting (default true) lists only entries AR Create has not taken yet, oldest first; waiting false lists everything newest first, taken ones showing only their trace.',
    inputSchema: {
      type: 'object',
      properties: {
        waiting: { type: 'boolean', description: 'Default true.' },
        limit: { type: 'number', description: 'Default 50, max 200.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'mark_kept_taken',
    scope: 'signed-in',
    description: 'AR Create now holds a kept entry: record its AR source id and hash, and Teajia drops the words and link, keeping only the trace. An entry that is never taken is never deleted. Two-step preview/confirm.',
    inputSchema: {
      type: 'object',
      properties: {
        kept_id: { type: 'string', description: 'From list_kept.' },
        ar_source_id: { type: 'string', description: 'The AR Create source that holds it now.' },
        ar_source_hash: { type: 'string', description: 'Its hash, if AR Create has one.' },
        confirm: { type: 'string', description: 'The confirmation_token from the preview.' },
      },
      required: ['kept_id', 'ar_source_id'],
      additionalProperties: false,
    },
  },
];

export const keptInboxTools: ToolModule = {
  area: 'kept-inbox',
  defs,
  handlers: {
    keep_this: async (env, auth, args) => {
      const read = readKeptInput(args ?? {});
      if ('error' in read) return read;
      const entry = await keepInInbox(env.DB, { userId: auth.userId, accountId: auth.accountId, tokenId: auth.tokenId }, read.entry);
      return { kept: true, kept_id: entry.kept_id, entry };
    },
    list_kept: async (env, auth, args) => {
      const entries = await listKept(env.DB, auth.userId, { waiting: args?.waiting !== false, limit: Number(args?.limit) || 50 });
      return { entries, count: entries.length };
    },
    mark_kept_taken: markTaken,
  },
};
