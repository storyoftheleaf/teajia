import type { ToolModule, ToolHandler } from './registry';
import { readWaitingTeaNotes, setNotesUsed } from '../teaNotes';
import { readYourWords } from '../yourWords';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope, type TicketPayload } from './tickets';

// The notes Adrian leaves on teas and has not seen used yet (2026-12-22). An
// agent asked to "write up my notes" reads them here, writes, shows him the new
// words beside the old, and marks exactly the notes it used once they are in.

interface NotesUsedTicket extends TicketPayload { kind: 'mark_tea_notes_used'; userId: string; noteIds: string[] }

const list: ToolHandler = async (env, auth, args) => {
  if (args?.all === true) {
    const teas = await readYourWords(env, auth.accountId, auth.userId);
    return { teas: teas.map(tea => ({
      product_id: tea.productId, curate_tea_id: tea.sampleId, name: tea.name,
      words: tea.pieces.map(piece => ({ note_id: piece.noteId, words: piece.text, how: piece.how, left_at: piece.at, used: !!piece.usedAt, on_shop_page: piece.onPage, practical: piece.practical === true, highlighted: piece.marks.map(mark => mark.quote) })),
    })) };
  }
  const teas = await readWaitingTeaNotes(env, auth.accountId, auth.userId);
  return { teas, notes: teas.reduce((sum, tea) => sum + tea.notes.length, 0) };
};

const markUsed: ToolHandler = async (env, auth, args) => {
  if (typeof args?.confirm === 'string' && args.confirm) {
    const ticket = await consumeTicket<NotesUsedTicket, 'mark_tea_notes_used'>(env, args.confirm, 'mark_tea_notes_used', auth);
    if (!ticket || ticket.userId !== auth.userId) return INVALID_TICKET;
    return { committed: true, used: await setNotesUsed(env, auth.accountId, auth.userId, ticket.noteIds, true) };
  }
  const asked = new Set(Array.isArray(args?.note_ids) ? args.note_ids.filter((id: unknown): id is string => typeof id === 'string') : []);
  const teas = (await readWaitingTeaNotes(env, auth.accountId, auth.userId))
    .map(tea => ({ name: tea.name, notes: tea.notes.filter(note => asked.has(note.note_id)) })).filter(tea => tea.notes.length);
  const noteIds = teas.flatMap(tea => tea.notes.map(note => note.note_id));
  if (!noteIds.length) return { error: 'nothing_waiting', message: 'None of these notes is waiting. Read list_tea_notes.' };
  const token = await issueTicket<NotesUsedTicket>(env, { kind: 'mark_tea_notes_used', accountId: auth.accountId, userId: auth.userId, noteIds }, auth.tokenId);
  return previewEnvelope({
    action: 'mark_tea_notes_used',
    read_back: `Mark ${noteIds.length === 1 ? '1 note' : `${noteIds.length} notes`} as used in the writing: ${teas.map(tea => tea.name).join(', ')}.`,
    not_waiting: [...asked].filter(id => !noteIds.includes(id as string)),
  }, token);
};

export const teaNoteTools: ToolModule = {
  area: 'Notes left on teas',
  defs: [{
    name: 'list_tea_notes',
    scope: 'inventory:read',
    description: 'The notes the signed-in person left on teas, by voice or typed, that have not gone into the tea\'s writing yet. Grouped by tea, each with its note ids, exact words and date. product_id is the tea in Stock; null means it is still a sample (use curate_tea_id). highlighted: the parts they marked as relevant; build the writing on those first. Practical requests ("give me the numbers") are left out. all: true gives every word they ever left on teas instead, their tastings and the shop page notes included, each marked used, on_shop_page or practical. These are private words: use them as the source for that tea\'s writing, keep them in his voice, and never repeat a supplier, a cost or anything private from them. Reads only.',
    inputSchema: { type: 'object', properties: { all: { type: 'boolean', description: 'Every word, not only the notes still waiting.' } }, additionalProperties: false },
  }, {
    name: 'mark_tea_notes_used',
    scope: 'catalog:write',
    description: 'Mark notes as used once their words are in the tea\'s saved writing, so they stop waiting. Send only the note ids you actually used. Previews first; send confirm with the token to commit. The notes themselves are kept as they are.',
    inputSchema: {
      type: 'object',
      properties: {
        note_ids: { type: 'array', items: { type: 'string' }, description: 'From list_tea_notes.' },
        confirm: { type: 'string', description: 'The confirmation_token from the preview.' },
      },
      additionalProperties: false,
    },
  }],
  handlers: { list_tea_notes: list, mark_tea_notes_used: markUsed },
};
