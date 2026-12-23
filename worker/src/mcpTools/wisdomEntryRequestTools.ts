import type { ToolModule, ToolHandler } from './registry';
import { closeWisdomEntryRequests, readWisdomEntryRequests } from '../wisdomEntryRequests';
import { readWaitingTeaNotes } from '../teaNotes';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope, type TicketPayload } from './tickets';

// The writing list: "Write it now" on a tea's listing part (Adrian, 2026-12-16:
// "easy to activate and write it out rather than waiting forever") and "Rewrite"
// on its right-click menu in Stock (2026-12-22) each leave a request here. The
// writing agents read the open ones, run /tea-wisdom for all of them together,
// ship the entries, put the teas he asked for on the shop with
// set_tea_visibility, and take the finished rewrites off the list. His tap is
// his word for that tea: the chain ships its entry without waiting for "push".

interface FinishRewritesTicket extends TicketPayload { kind: 'finish_tea_rewrites'; productIds: string[] }

// Each tea to write comes with the notes he left on it that no writing has used yet.
const list: ToolHandler = async (env, auth) => {
  const [open, teas] = await Promise.all([readWisdomEntryRequests(env, auth.accountId), readWaitingTeaNotes(env, auth.accountId, auth.userId)]);
  const notes = new Map(teas.map(tea => [tea.product_id, tea.notes]));
  return { ...open, to_write: open.to_write.map(row => ({ ...row, his_notes: notes.get(row.product_id) ?? [] })) };
};

const finish: ToolHandler = async (env, auth, args) => {
  if (typeof args?.confirm === 'string' && args.confirm) {
    const ticket = await consumeTicket<FinishRewritesTicket, 'finish_tea_rewrites'>(env, args.confirm, 'finish_tea_rewrites', auth);
    if (!ticket) return INVALID_TICKET;
    await closeWisdomEntryRequests(env, auth.accountId, ticket.productIds);
    return { committed: true, finished: ticket.productIds };
  }
  const asked = new Set(Array.isArray(args?.product_ids) ? args.product_ids.filter((id: unknown): id is string => typeof id === 'string') : []);
  const teas = (await readWisdomEntryRequests(env, auth.accountId)).to_write.filter(row => row.rewrite && asked.has(row.product_id));
  if (!teas.length) return { error: 'nothing_to_finish', message: 'None of these teas is waiting for a rewrite. Read wisdom_entry_requests.' };
  const found = new Set(teas.map(row => row.product_id));
  const token = await issueTicket<FinishRewritesTicket>(env, {
    kind: 'finish_tea_rewrites', accountId: auth.accountId, productIds: [...found],
  }, auth.tokenId);
  return previewEnvelope({
    action: 'finish_tea_rewrites',
    read_back: `Take ${teas.map(row => row.name).join(', ')} off the writing list: rewritten and live.`,
    not_waiting: [...asked].filter(id => !found.has(id as string)),
  }, token);
};

export const wisdomEntryRequestTools: ToolModule = {
  area: 'Tea Wisdom entries asked for',
  defs: [{
    name: 'wisdom_entry_requests',
    scope: 'inventory:read',
    description: 'The writing list: teas Adrian pressed "Write it now" or "Rewrite" on. to_write: run /tea-wisdom for all of them together and ship the entries; his tap is his word to ship. rewrite: true means the tea already has its About this tea and he wants it written again; once live, take it off with finish_tea_rewrites. ready_to_list: entry shipped and he asked for the tea to go on the shop once ready: put it on with set_tea_visibility. Each with product id, name, Chinese name, type and when he asked. his_notes: what he said about that tea and no writing has used yet, highlighted being the parts he marked as relevant; write from them, then mark_tea_notes_used. Reads only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  }, {
    name: 'finish_tea_rewrites',
    scope: 'catalog:write',
    description: 'Take teas off the writing list once their rewritten About this tea is live on the site. Only for teas wisdom_entry_requests shows with rewrite: true. Previews first; send confirm with the token to commit. Changes nothing about the tea itself.',
    inputSchema: {
      type: 'object',
      properties: {
        product_ids: { type: 'array', items: { type: 'string' }, description: 'From wisdom_entry_requests.' },
        confirm: { type: 'string', description: 'The confirmation_token from the preview.' },
      },
      additionalProperties: false,
    },
  }],
  handlers: { wisdom_entry_requests: list, finish_tea_rewrites: finish },
};
