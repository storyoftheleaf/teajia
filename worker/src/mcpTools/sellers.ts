/**
 * People who sell their own teas through Teajia, for assistants
 * (worker/src/sellers/). The owner invites a seller and gets back one private
 * link to pass on; the seller sets themselves up on it; the owner opens them.
 *
 * Teajia's own, since a seller's teas stand in Teajia's shop. Nothing here
 * sends a message, and opening is the only step a buyer can see.
 */
import {
  connectShop, decideSeller, inviteSeller, linkSameTea, listSellers, SellerInputError, sellerById, sellerPerson, sellerBySlug, sellerTeas, sellerWords, stageOf, type SellerRow,
} from '../sellers/sellers';
import { salesOf } from '../sellers/sales';
import { SellerShopError, shopHost } from '../sellers/shopify';
import { str } from './curateIntake';
import type { ToolAuth, ToolEnv, ToolHandler, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope } from './tickets';

type InviteTicket = { kind: 'sellers:invite'; accountId: string; userId: string; name: string; rate: number | null; contributorId: string | null; address: string | null };
type Decision = { open?: boolean; paused?: boolean; rate?: number; approve?: string[]; hide?: string[]; addresses?: string[]; shipsOnlyTo?: string[]; sameAs?: { tea: string; other: string } };
type ChangeTicket = { kind: 'sellers:change'; accountId: string; userId: string; slug: string; change: Decision };

const NOT_FOUND = { error: 'seller_not_found', message: 'seller is a slug from list_sellers.' };
const linkOf = (env: ToolEnv, seller: SellerRow) => `${(env.APP_URL || 'https://www.teajia.com').replace(/\/+$/, '')}/sell/${seller.link_token}`;
const said = (error: unknown) => {
  if (error instanceof SellerInputError || error instanceof SellerShopError) return { error: error.code, message: error.message };
  throw error;
};
const share = (value: unknown): number | null | undefined =>
  value === undefined || value === null ? null : typeof value === 'number' && value >= 0 && value <= 100 ? value : undefined;
const BAD_SHARE = { error: 'share', message: 'share_percent is a number from 0 to 100.' };
const teaIds = (value: unknown) => Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, 500) : undefined;

const invite: ToolHandler = async (env, auth, args) => {
  const confirm = str(args?.confirm, 100);
  if (confirm) {
    const ticket = await consumeTicket<InviteTicket, 'sellers:invite'>(env, confirm, 'sellers:invite', auth);
    if (!ticket || ticket.userId !== auth.userId) return INVALID_TICKET;
    try {
      const seller = await inviteSeller(env, { name: ticket.name, rate: ticket.rate, contributorId: ticket.contributorId, stewardAccountId: auth.accountId });
      const made = { committed: true, seller: seller.slug, link: linkOf(env, seller), note: 'Nothing was sent. Pass the link on yourself.' };
      if (!ticket.address) return made;
      // The invite stands even when the shop does not answer: they can give the address themselves.
      try { await connectShop(env, seller, ticket.address); }
      catch (error) { return { ...made, shop: said(error) }; }
      // They go by their shop's name from here, so the slug may have changed.
      return { ...made, seller: (await sellerById(env.DB, seller.account_id))!.slug, teas_brought_in: (await sellerTeas(env.DB, seller.account_id)).length };
    } catch (error) { return said(error); }
  }
  const name = str(args?.name, 120);
  const rate = share(args?.share_percent);
  const address = str(args?.shop_address, 300);
  if (!name) return { error: 'name', message: 'Say what the seller is called.' };
  if (rate === undefined) return BAD_SHARE;
  if (address && !shopHost(address)) return { error: 'shop_address', message: 'That is not a web address.' };
  const token = await issueTicket<InviteTicket>(env, {
    kind: 'sellers:invite', accountId: auth.accountId, userId: auth.userId, name, rate, contributorId: str(args?.contributor_id, 100), address,
  }, auth.tokenId);
  return previewEnvelope({
    action: 'invite_seller', name, share_percent: rate, shop_address: address,
    note: 'Makes a private shop and page for them and one private link. Nothing is public and nothing is sent.',
    ...(rate === null ? { still_open: ['share_percent: they cannot agree until it is set'] } : {}),
  }, token);
};

const summary = (env: ToolEnv, seller: SellerRow) => ({
  seller: seller.slug, name: seller.name, stage: stageOf(seller), paused: seller.paused === 1, shop: seller.shop_host,
  share_percent: seller.rate_offered, share_agreed: seller.rate_agreed, ships_from: seller.ships_from, ships_only_to: seller.ships_only_to && JSON.parse(seller.ships_only_to),
  link: linkOf(env, seller), last_read: seller.last_synced_at, trouble: seller.last_sync_error, sales_alerts_on: Boolean(seller.last_heard_at),
});

const list: ToolHandler = async env => ({ sellers: (await listSellers(env.DB)).map(seller => summary(env, seller)) });

const get: ToolHandler = async (env, _auth, args) => {
  const seller = await sellerBySlug(env.DB, str(args?.seller, 120) ?? '');
  if (!seller) return NOT_FOUND;
  const [teas, person, sales] = await Promise.all([sellerTeas(env.DB, seller.account_id), sellerPerson(env.DB, seller.person_id), salesOf(env.DB, seller)]);
  return {
    ...summary(env, seller), person, not_teas: JSON.parse(seller.left_out), sales,
    teas: teas.map(({ description: _words, original_words: _theirs, image_url, ...tea }) => ({ ...tea, has_photo: Boolean(image_url) })),
  };
};

const change: ToolHandler = async (env, auth, args) => {
  const confirm = str(args?.confirm, 100);
  if (confirm) {
    const ticket = await consumeTicket<ChangeTicket, 'sellers:change'>(env, confirm, 'sellers:change', auth);
    if (!ticket || ticket.userId !== auth.userId) return INVALID_TICKET;
    const seller = await sellerBySlug(env.DB, ticket.slug);
    if (!seller) return NOT_FOUND;
    try {
      await decideSeller(env, seller, ticket.change);
      if (ticket.change.sameAs && !await linkSameTea(env.DB, ticket.change.sameAs.tea, ticket.change.sameAs.other)) return { error: 'tea_not_found', message: 'Both teas are product ids.' };
    } catch (error) { return said(error); }
    return { committed: true, ...summary(env, (await sellerBySlug(env.DB, ticket.slug))!) };
  }
  const seller = await sellerBySlug(env.DB, str(args?.seller, 120) ?? '');
  if (!seller) return NOT_FOUND;
  const rate = share(args?.share_percent);
  if (rate === undefined) return BAD_SHARE;
  const same = args?.same_tea as { tea?: unknown; other?: unknown } | undefined;
  const wanted: Decision = {
    ...(typeof args?.open === 'boolean' ? { open: args.open } : {}), ...(typeof args?.paused === 'boolean' ? { paused: args.paused } : {}),
    ...(rate !== null ? { rate } : {}), ...(teaIds(args?.approve) ? { approve: teaIds(args?.approve) } : {}), ...(teaIds(args?.hide) ? { hide: teaIds(args?.hide) } : {}),
    ...(teaIds(args?.addresses) ? { addresses: teaIds(args?.addresses)!.map(word => word.toLowerCase().replace(/\.teajia\.com$/, '')) } : {}),
    ...(teaIds(args?.ships_only_to) ? { shipsOnlyTo: teaIds(args?.ships_only_to)!.map(code => code.trim().toUpperCase()) } : {}),
    ...(typeof same?.tea === 'string' && typeof same.other === 'string' ? { sameAs: { tea: same.tea, other: same.other } } : {}),
  };
  if (!Object.keys(wanted).length) return { error: 'nothing_to_change', message: 'Say what to change.' };
  if (wanted.open && !seller.agreed_at) return { error: 'not_agreed', message: `${seller.name} has not agreed the share yet. They do that on their link.` };
  const teas = await sellerTeas(env.DB, seller.account_id);
  const nameOf = (id: string) => teas.find(tea => tea.id === id)?.product_name ?? id;
  const token = await issueTicket<ChangeTicket>(env, { kind: 'sellers:change', accountId: auth.accountId, userId: auth.userId, slug: seller.slug, change: wanted }, auth.tokenId);
  return previewEnvelope({
    action: 'change_seller', seller: seller.name, ...wanted, approve: wanted.approve?.map(nameOf), hide: wanted.hide?.map(nameOf),
    ...(wanted.open ? {
      note: 'Opens their page and their own store with every tea they picked, where anyone can see and buy them.',
      addresses_from_the_next_deploy: (wanted.addresses ?? await sellerWords(env.DB, seller.account_id)).map(word => `${word}.teajia.com`),
      teas_going_on: teas.filter(tea => tea.picked && tea.gap !== 'weight').map(tea => tea.given_name ?? tea.product_name),
      picked_but_missing_a_weight: teas.filter(tea => tea.picked && tea.gap === 'weight').map(tea => tea.given_name ?? tea.product_name),
      health_words_left_out: teas.filter(tea => tea.picked && tea.health_words.length).length,
    } : {}),
    ...(wanted.open === false ? { note: 'Closes their store and hides their teas. Their own page stays up.' } : {}),
    ...(wanted.rate !== undefined && seller.agreed_at ? { note: `They agreed ${seller.rate_agreed}%. The new share counts once they agree it on their link.` } : {}),
  }, token);
};

const text = (description: string) => ({ type: 'string', description });
const ids = (description: string) => ({ type: 'array', items: { type: 'string' }, description });
const teajiaOnly = (_env: ToolEnv, auth: ToolAuth) => auth.creatorTier === 'platform_owner';

export const sellerTools: ToolModule = {
  area: 'sellers',
  defs: [
    {
      name: 'invite_seller', scope: 'sales:write', available: teajiaOnly,
      description: 'Invite someone to sell their own teas through Teajia, from the Shopify shop they already run. Buyers find the teas here and pay at the seller\'s own checkout. Makes a private shop and page and returns one private link for the owner to pass on; nothing is sent and nothing shows to buyers. The seller gives their shop, picks teas, tells their story and agrees the share there. Two steps: read the preview to the owner, then call again with confirm alone.',
      inputSchema: {
        type: 'object',
        properties: {
          name: text('What the seller or their shop is called.'),
          share_percent: { type: 'number', description: 'Teajia\'s share of each tea sold here, as the owner said it. Leave out if they have not agreed one; never suggest a number as theirs.' },
          shop_address: text('Their shop\'s web address, when the owner has it. Their teas then come in at once, hidden.'),
          contributor_id: text('Their page here, when they have one (list_contributors).'),
          confirm: { type: 'string' },
        },
        additionalProperties: false,
      },
    },
    {
      name: 'list_sellers', scope: 'sales:read', available: teajiaOnly,
      description: 'Everyone who sells through Teajia or is setting up: stage (invited, choosing, agreed, open), shop, share, private link, and any trouble reading their shop.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    },
    {
      name: 'get_seller', scope: 'sales:read', available: teajiaOnly,
      description: 'One seller whole: their teas with sizes and prices, what each still needs, health sentences kept off the page, what in their shop was not a tea, their page, and what sold here with the share owed. Never who bought.',
      inputSchema: { type: 'object', properties: { seller: text('Slug from list_sellers.') }, required: ['seller'], additionalProperties: false },
    },
    {
      name: 'change_seller', scope: 'sales:write', available: teajiaOnly,
      description: 'What the owner decides about a seller. open true opens their page and their own store with the teas they picked; none of them shows in the main shop; it is refused until the seller agreed the share. approve and hide are for single teas after that. A new share waits for the seller to agree it. Their words and photographs are edited like any tea or page. Two steps: read the preview to the owner, then call again with confirm alone.',
      inputSchema: {
        type: 'object',
        properties: {
          seller: text('Slug from list_sellers.'),
          open: { type: 'boolean' },
          paused: { type: 'boolean', description: 'true keeps the pages up and stops orders.' },
          share_percent: { type: 'number' },
          approve: ids('Teas the seller picked, by id from get_seller.'),
          hide: ids('Teas to take off the shelf, by id.'),
          addresses: ids('Their own words before teajia.com ("leaf" for leaf.teajia.com), the whole list. Each leads to their store from the first deploy after they are open, and does not exist before that.'),
          ships_only_to: ids('Sell their teas only to these countries for now, as two letters (US). An empty list goes back to everywhere their shop ships.'),
          same_tea: {
            type: 'object', description: 'Two people\'s lots of the same tea, by product id. Each keeps its own page and shows the other.',
            properties: { tea: { type: 'string' }, other: { type: 'string' } }, required: ['tea', 'other'], additionalProperties: false,
          },
          confirm: { type: 'string' },
        },
        additionalProperties: false,
      },
    },
  ],
  handlers: { invite_seller: invite, list_sellers: list, get_seller: get, change_seller: change },
};
