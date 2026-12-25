/**
 * Client proposals for assistants (worker/src/clientProposals.ts): a talk with
 * someone who wants a tea space becomes a private page for them to read.
 *
 * The talk comes in with the draft only so the client's quotes can be checked
 * against it. It is not kept: not in the ticket, the proposal or the log.
 * Sharing opens a link and sends nothing; the owner passes it on themselves.
 */
import {
  changeProposal, closeProposalLink, createProposal, getProposal, listProposals, openProposalLink, ProposalInputError,
  readProposal, spaceToShow, stillOpen, type ProposalDraft,
} from '../clientProposals';
import { str } from './curateIntake';
import type { ToolAuth, ToolEnv, ToolHandler, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope } from './tickets';

type WriteTicket = { kind: 'proposals:write'; accountId: string; userId: string; id: string | null; version: number; draft: ProposalDraft };
type LinkTicket = { kind: 'proposals:link'; accountId: string; userId: string; id: string; version: number; open: boolean };

const NOT_FOUND = { error: 'proposal_not_found', message: 'proposal_id is from list_space_proposals.' };
const CHANGED = { error: 'proposal_changed', message: 'It changed since this preview. Nothing was written; read it again.' };
const linkOf = (env: ToolEnv, token: string | null) =>
  token && `${(env.APP_URL || 'https://www.teajia.com').replace(/\/+$/, '')}/proposal/${token}`;

const writeProposal: ToolHandler = async (env, auth, args) => {
  const confirm = str(args?.confirm, 100);
  if (confirm) {
    const ticket = await consumeTicket<WriteTicket, 'proposals:write'>(env, confirm, 'proposals:write', auth);
    if (!ticket || ticket.userId !== auth.userId) return INVALID_TICKET;
    if (!ticket.id) {
      return { committed: true, proposal_id: await createProposal(env.DB, auth.accountId, auth.userId, ticket.draft), still_open: stillOpen(ticket.draft) };
    }
    if (!await changeProposal(env.DB, auth.accountId, ticket.id, ticket.version, ticket.draft)) return CHANGED;
    return { committed: true, proposal_id: ticket.id, still_open: stillOpen(ticket.draft) };
  }

  const id = str(args?.proposal_id, 100);
  const current = id ? await getProposal(env.DB, auth.accountId, id) : null;
  if (id && !current) return NOT_FOUND;
  let draft: ProposalDraft;
  try {
    draft = readProposal(args ?? {}, current, auth.accountId);
  } catch (error) {
    if (error instanceof ProposalInputError) return { error: error.code, message: error.message };
    throw error;
  }
  if (draft.like_space_id && !await spaceToShow(env.DB, draft.like_space_id)) {
    return { error: 'space_not_shown', message: 'like_space_id is a tea space Teajia set up that is already shown.' };
  }
  const token = await issueTicket<WriteTicket>(env, {
    kind: 'proposals:write', accountId: auth.accountId, userId: auth.userId, id, version: current?.version ?? 0, draft,
  }, auth.tokenId);
  return previewEnvelope({
    action: id ? 'change_proposal' : 'new_proposal',
    proposal: draft,
    still_open: stillOpen(draft),
    client_sees_it_now: Boolean(current?.link_token),
  }, token);
};

const listTool: ToolHandler = async (env, auth) => ({
  proposals: (await listProposals(env.DB, auth.accountId)).map(({ link_token, ...row }) => ({ ...row, url: linkOf(env, link_token) })),
});

const getTool: ToolHandler = async (env, auth, args) => {
  const found = await getProposal(env.DB, auth.accountId, str(args?.proposal_id, 100) ?? '');
  if (!found) return NOT_FOUND;
  const { link_token, ...proposal } = found;
  return { proposal, still_open: stillOpen(found), url: linkOf(env, link_token) };
};

const shareProposal: ToolHandler = async (env, auth, args) => {
  const confirm = str(args?.confirm, 100);
  if (confirm) {
    const ticket = await consumeTicket<LinkTicket, 'proposals:link'>(env, confirm, 'proposals:link', auth);
    if (!ticket || ticket.userId !== auth.userId) return INVALID_TICKET;
    if (!ticket.open) {
      return await closeProposalLink(env.DB, auth.accountId, ticket.id) ? { committed: true, proposal_id: ticket.id, url: null } : CHANGED;
    }
    const link = await openProposalLink(env.DB, auth.accountId, ticket.id, ticket.version);
    return link ? { committed: true, proposal_id: ticket.id, url: linkOf(env, link) } : CHANGED;
  }

  const found = await getProposal(env.DB, auth.accountId, str(args?.proposal_id, 100) ?? '');
  if (!found) return NOT_FOUND;
  const open = args?.close !== true;
  if (!open && !found.link_token) return { error: 'not_shared', message: 'It has no open link.' };
  const missing = stillOpen(found);
  if (open && (missing.includes('purpose') || missing.includes('brings'))) {
    return { error: 'proposal_unfinished', message: 'Say what the space is for and what Teajia brings first.', still_open: missing };
  }
  const { link_token: _token, ...proposal } = found;
  const token = await issueTicket<LinkTicket>(env, {
    kind: 'proposals:link', accountId: auth.accountId, userId: auth.userId, id: found.id, version: found.version, open,
  }, auth.tokenId);
  return previewEnvelope({
    action: open ? 'open_proposal_link' : 'close_proposal_link',
    proposal: open ? proposal : { id: found.id, client_name: found.client_name, title: found.title },
    ...(open ? { still_open: missing } : {}),
    note: open
      ? 'Opens a private page for anyone who has the link. Nothing is sent to the client.'
      : 'The client can no longer open it. Sharing it again makes a new link.',
  }, token);
};

const text = (description: string) => ({ type: 'string', description });
// The page speaks as Teajia and is signed by it, so only the site's owner writes one.
const teajiaOnly = (_env: ToolEnv, auth: ToolAuth) => auth.creatorTier === 'platform_owner';
const photoField = text('A site photograph ("/photos/...") or one of this shop\'s own uploads.');

export const clientProposalTools: ToolModule = {
  area: 'client-proposals',
  defs: [
    {
      name: 'write_space_proposal', scope: 'sales:write', available: teajiaOnly,
      description: 'Draft or change a proposal for someone who wants a tea space, from a talk with them. Without proposal_id it starts a new one; with it, only the parts given change (null clears a part). Everything comes from the talk or the owner: never invent a fact, a date or a price. What the talk did not answer comes back in still_open; ask the owner. The talk is used to check the client\'s quotes and is not stored. If the client already has the link, a confirmed change shows to them at once. Two steps: read the preview to the owner, then call again with confirm alone.',
      inputSchema: {
        type: 'object',
        properties: {
          proposal_id: { type: 'string' },
          client_name: text('As they are called: "Mara".'),
          title: text('The space in a few words: "A courtyard in Fremantle".'),
          talked_on: text('YYYY-MM-DD.'),
          cover: photoField,
          talk: text('The transcript or notes, needed whenever heard is given. Checked, then dropped.'),
          heard: { type: 'array', items: { type: 'string' }, description: 'Up to 4 things the client said, word for word.' },
          purpose: text('What the space is for.'),
          kept: { type: 'array', items: { type: 'string' }, description: 'What they already have and keep.' },
          brings: {
            type: 'array', description: 'What Teajia brings for the space to reach its goal.',
            items: { type: 'object', properties: { title: { type: 'string' }, words: { type: 'string' }, photo: photoField }, required: ['title'], additionalProperties: false },
          },
          steps: {
            type: 'array', description: 'How it unfolds, in order.',
            items: { type: 'object', properties: { when: { type: 'string' }, title: { type: 'string' }, words: { type: 'string' } }, required: ['title'], additionalProperties: false },
          },
          after: { type: 'array', items: { type: 'string' }, description: 'What comes after the opening.' },
          price: {
            type: ['object', 'null'], description: 'Only a price the owner has said for this client.',
            properties: { amount: { type: 'number' }, currency: { type: 'string' }, covers: { type: 'string' }, said_by_owner: { type: 'boolean' } },
            required: ['amount', 'currency', 'said_by_owner'], additionalProperties: false,
          },
          like_space_id: text('A shown tea space that Teajia set up, to show beside it.'),
          confirm: { type: 'string' },
        },
        additionalProperties: false,
      },
    },
    {
      name: 'list_space_proposals', scope: 'sales:read', available: teajiaOnly,
      description: 'Proposals for clients\' tea spaces, latest first, with the private link of each one that has been shared.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    },
    {
      name: 'get_space_proposal', scope: 'sales:read', available: teajiaOnly,
      description: 'One client proposal in full, what is still open in it, and its private link if shared.',
      inputSchema: { type: 'object', properties: { proposal_id: { type: 'string' } }, required: ['proposal_id'], additionalProperties: false },
    },
    {
      name: 'share_space_proposal', scope: 'sales:write', available: teajiaOnly,
      description: 'Open a private link to a proposal and return it for the owner to send, or end the link with close. Sends nothing itself. Two steps: read the preview, then call again with confirm alone after the owner agrees.',
      inputSchema: {
        type: 'object',
        properties: { proposal_id: { type: 'string' }, close: { type: 'boolean' }, confirm: { type: 'string' } },
        additionalProperties: false,
      },
    },
  ],
  handlers: {
    write_space_proposal: writeProposal, list_space_proposals: listTool, get_space_proposal: getTool, share_space_proposal: shareProposal,
  },
};
