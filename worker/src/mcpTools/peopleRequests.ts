/**
 * What people ask the shop for, for agents.
 *
 * - `set_order_request_status`: mark a request from the shop (an order, or an
 *   "find me a tea" ask) seen, replied or closed. list_order_requests and
 *   convert_order_request already read and convert them; nothing could answer
 *   one without turning it into an invoice. Same UPDATE as PATCH
 *   /api/admin/inquiries/:id/status.
 * - Wholesale orders between shops: list, read and move one step. The step goes
 *   through `transitionWholesaleOrder` in index.ts, the same function the route
 *   calls, handed in as `env.wholesale`, so an agent's "shipped" checks the same
 *   party and moves the same stock as Adrian's.
 */
import type { ToolAuth, ToolDefinition, ToolEnv, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope, type TicketPayload } from './tickets';

const REQUEST_STATUSES = ['new', 'seen', 'replied', 'closed'] as const;
const WHOLESALE_STEPS = ['submitted', 'replied', 'confirmed', 'shipped', 'received', 'invoiced', 'cancelled'] as const;

interface RequestStatusTicket extends TicketPayload {
  kind: 'set_order_request_status';
  inquiryId: string;
  fromStatus: string;
  status: string;
}

interface WholesaleTicket extends TicketPayload {
  kind: 'move_wholesale_order' | 'receive_wholesale_order';
  orderId: string;
  fromStatus: string;
  body: Record<string, unknown>;
}

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function setOrderRequestStatus(env: ToolEnv, auth: ToolAuth, args: any) {
  const confirm = str(args?.confirm);
  if (confirm) {
    const t = await consumeTicket<RequestStatusTicket, 'set_order_request_status'>(env, confirm, 'set_order_request_status', auth);
    if (!t) return INVALID_TICKET;
    const res = await env.DB.prepare(
      "UPDATE inquiries SET status = ? WHERE id = ? AND account_id = ? AND COALESCE(status, 'new') = ?",
    ).bind(t.status, t.inquiryId, auth.accountId, t.fromStatus).run();
    if (!res.meta?.changes) return { error: 'request_changed', message: 'The request changed since the preview. Read it again with list_order_requests.' };
    return { committed: true, request_id: t.inquiryId, status: t.status };
  }
  const id = str(args?.request_id, 80);
  const status = str(args?.status, 20);
  if (!id) return { error: 'request_id_required', message: 'request_id is required. Find it with list_order_requests.' };
  if (!(REQUEST_STATUSES as readonly string[]).includes(status)) return { error: 'invalid_status', message: `status must be one of ${REQUEST_STATUSES.join(', ')}.` };
  const row = await env.DB.prepare(
    "SELECT id, name, ref_number, COALESCE(status, 'new') AS status, converted_invoice_id FROM inquiries WHERE (id = ? OR ref_number = ?) AND account_id = ?",
  ).bind(id, id, auth.accountId).first<Record<string, any>>();
  if (!row) return { error: 'not_found', message: 'No request with that id in this shop.' };
  const token = await issueTicket<RequestStatusTicket>(env, {
    kind: 'set_order_request_status', accountId: auth.accountId, inquiryId: row.id, fromStatus: row.status, status,
  }, auth.tokenId);
  return previewEnvelope({
    action: 'set_order_request_status',
    read_back: `Mark the request from ${row.name || 'someone'}${row.ref_number ? ` (${row.ref_number})` : ''} as ${status}.`,
    from_status: row.status,
    to_status: status,
    already_an_order: Boolean(row.converted_invoice_id),
  }, token);
}

async function listWholesaleOrders(env: ToolEnv, auth: ToolAuth, args: any) {
  const role = str(args?.role, 20);
  const status = str(args?.status, 20);
  let where = '(o.buyer_account_id = ? OR o.supplier_account_id = ?)';
  const binds: unknown[] = [auth.accountId, auth.accountId];
  if (role === 'buyer') { where = 'o.buyer_account_id = ?'; binds.splice(0, 2, auth.accountId); }
  else if (role === 'supplier') { where = 'o.supplier_account_id = ?'; binds.splice(0, 2, auth.accountId); }
  if (status) { where += ' AND o.status = ?'; binds.push(status); }
  const { results } = await env.DB.prepare(
    `SELECT o.id, o.status, o.buyer_account_id, o.supplier_account_id, o.subtotal_amount, o.shipping_amount, o.total_amount,
            o.currency, o.created_at, o.updated_at, o.submitted_at,
            o.invoice_id_buyer IS NOT NULL AND o.invoice_id_supplier IS NOT NULL AS invoiced,
            sa.name AS supplier_name, ba.name AS buyer_name,
            (SELECT COUNT(*) FROM wholesale_order_items WHERE order_id = o.id) AS item_count
       FROM wholesale_orders o
       LEFT JOIN accounts sa ON sa.id = o.supplier_account_id
       LEFT JOIN accounts ba ON ba.id = o.buyer_account_id
      WHERE ${where}
      ORDER BY o.updated_at DESC
      LIMIT 50`,
  ).bind(...binds).all<Record<string, any>>();
  const orders = (results ?? []).map(o => ({ ...o, invoiced: Boolean(o.invoiced), you_are: o.supplier_account_id === auth.accountId ? 'supplier' : 'buyer' }));
  return { orders, count: orders.length };
}

async function readWholesaleOrder(env: ToolEnv, auth: ToolAuth, orderId: string) {
  const order = await env.DB.prepare('SELECT * FROM wholesale_orders WHERE id = ?').bind(orderId).first<Record<string, any>>();
  if (!order || (order.buyer_account_id !== auth.accountId && order.supplier_account_id !== auth.accountId)) return null;
  return order;
}

async function getWholesaleOrder(env: ToolEnv, auth: ToolAuth, args: any) {
  const orderId = str(args?.order_id, 80);
  if (!orderId) return { error: 'order_id_required' };
  const order = await readWholesaleOrder(env, auth, orderId);
  if (!order) return { error: 'not_found', message: 'No wholesale order with that id that this shop is part of.' };
  const { results } = await env.DB.prepare(
    `SELECT i.*, tp.name AS tea_name FROM wholesale_order_items i
       LEFT JOIN tea_profiles tp ON tp.id = i.profile_id
      WHERE i.order_id = ?`,
  ).bind(orderId).all<Record<string, any>>();
  const { receive_claim_token: _claim, ...rest } = order;
  return { order: { ...rest, invoiced: Boolean(order.invoice_id_buyer && order.invoice_id_supplier), you_are: order.supplier_account_id === auth.accountId ? 'supplier' : 'buyer' }, items: results ?? [] };
}

async function readShipmentItems(env: ToolEnv, orderId: string) {
  const { results = [] } = await env.DB.prepare(
    `SELECT i.id, i.grams, tp.name AS tea_name FROM wholesale_order_items i
       LEFT JOIN tea_profiles tp ON tp.id = i.profile_id
      WHERE i.order_id = ?`,
  ).bind(orderId).all<Record<string, unknown>>();
  return results;
}

async function getIncomingWholesale(env: ToolEnv, auth: ToolAuth, args: any) {
  const orderId = str(args?.order_id, 80);
  const query = env.DB.prepare(
    `SELECT o.id, o.status, o.carrier, o.tracking_number, o.shipped_at, o.received_at,
            sa.name AS supplier_name
       FROM wholesale_orders o JOIN accounts sa ON sa.id = o.supplier_account_id
      WHERE o.buyer_account_id = ? AND o.status IN ('shipped', 'received')${orderId ? ' AND o.id = ?' : ''}
      ORDER BY o.status = 'shipped' DESC, o.updated_at DESC LIMIT 50`,
  );
  const { results: orders = [] } = await query.bind(auth.accountId, ...(orderId ? [orderId] : [])).all<Record<string, unknown>>();
  if (!orderId) return { orders, count: orders.length };
  if (!orders.length) return { error: 'not_found', message: 'No incoming wholesale shipment with that id.' };
  return { order: orders[0], items: await readShipmentItems(env, orderId) };
}

async function receiveWholesaleOrder(env: ToolEnv, auth: ToolAuth, args: any) {
  return moveWholesaleOrder(env, auth, args, 'receive_wholesale_order');
}

async function moveWholesaleOrder(
  env: ToolEnv,
  auth: ToolAuth,
  args: any,
  kind: WholesaleTicket['kind'] = 'move_wholesale_order',
) {
  if (!env.wholesale) return { error: 'not_available' };
  const canReceiveStock = kind === 'receive_wholesale_order' || Boolean(env.toolCalls?.can('receive_wholesale_order'));
  const canConfirmInvoicing = kind === 'move_wholesale_order';
  const confirm = str(args?.confirm);
  if (confirm) {
    const t = await consumeTicket<WholesaleTicket, WholesaleTicket['kind']>(env, confirm, kind, auth);
    if (!t) return INVALID_TICKET;
    const now = await readWholesaleOrder(env, auth, t.orderId);
    const alreadyReceived = t.body.to === 'received' && t.fromStatus === 'shipped' && now?.status === 'received';
    if (!now || (now.status !== t.fromStatus && !alreadyReceived)) {
      return { error: 'order_changed', message: 'The order changed since the preview. Read it again.' };
    }
    const res = await env.wholesale.transition({
      accountId: auth.accountId, userId: auth.userId, email: auth.userEmail, canReceiveStock, canConfirmInvoicing,
    }, t.orderId, t.body);
    const value = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (!res.ok) return { error: 'refused', status: res.status, ...value };
    return { committed: true, order_id: t.orderId, ...value };
  }
  const orderId = str(args?.order_id, 80);
  const to = kind === 'receive_wholesale_order' ? 'received' : str(args?.to, 20).toLowerCase();
  if (!orderId) return { error: 'order_id_required' };
  if (!(WHOLESALE_STEPS as readonly string[]).includes(to)) return { error: 'invalid_step', message: `to must be one of ${WHOLESALE_STEPS.join(', ')}.` };
  const order = await readWholesaleOrder(env, auth, orderId);
  if (!order) return { error: 'not_found', message: 'No wholesale order with that id that this shop is part of.' };
  const youAre = order.buyer_account_id === auth.accountId ? 'buyer' : 'supplier';
  if (to === 'received' || to === 'invoiced') {
    if (youAre !== 'buyer') return { error: 'buyer_required' };
    if (to === 'received' && !canReceiveStock) return { error: 'insufficient_mcp_scope', required_scope: 'stock:write' };
    if (to === 'received' && order.status !== 'shipped') return { error: 'shipment_required' };
    if (to === 'invoiced' && order.status !== 'received') return { error: 'stock_receipt_required' };
    if (to === 'invoiced' && order.invoice_id_buyer && order.invoice_id_supplier) return { error: 'already_invoiced' };
  }
  const body: Record<string, unknown> = { to };
  if (typeof args?.supplier_notes === 'string') body.supplier_notes = args.supplier_notes.slice(0, 2000);
  if (typeof args?.cancel_reason === 'string') body.cancel_reason = args.cancel_reason.slice(0, 500);
  if (args?.shipping_amount !== undefined) body.shipping_amount = args.shipping_amount;
  if (typeof args?.tracking_number === 'string') body.tracking_number = args.tracking_number.slice(0, 200);
  if (typeof args?.carrier === 'string') body.carrier = args.carrier.slice(0, 120);
  const items = to === 'received' ? await readShipmentItems(env, orderId) : null;
  const token = await issueTicket<WholesaleTicket>(env, {
    kind, accountId: auth.accountId, orderId, fromStatus: String(order.status), body,
  }, auth.tokenId);
  const readBack = to === 'received'
    ? `Record physical receipt of wholesale order ${orderId} and transfer all listed quantities from supplier stock to buyer stock.`
    : to === 'invoiced'
      ? `Create two unpaid invoices, one for the buyer and one for the supplier, for wholesale order ${orderId} after its stock receipt.`
      : `Move wholesale order ${orderId} from ${order.status} to ${to}, as the ${youAre}.`;
  return previewEnvelope({
    action: kind,
    read_back: readBack,
    from_status: order.status,
    to_status: to === 'invoiced' ? 'received' : to,
    ...(to === 'invoiced' ? { invoiced: true } : {}),
    ...(items ? { items } : {}),
    you_are: youAre,
    sent: body,
  }, token);
}

const defs: ToolDefinition[] = [
  {
    name: 'set_order_request_status',
    scope: 'sales:write',
    description: 'Mark a request that came in through the shop (an order or a "find me a tea" ask) as seen, replied or closed, after it has been answered in person. To turn it into an invoice use convert_order_request. Two-step: preview, then confirm.',
    inputSchema: {
      type: 'object',
      properties: {
        request_id: { type: 'string', description: 'request_id or reference from list_order_requests.' },
        status: { type: 'string', enum: [...REQUEST_STATUSES] },
        confirm: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_wholesale_orders',
    scope: 'sales:read',
    available: (_env, auth) => auth.canReadWholesaleFinances === true,
    description: 'Wholesale orders between this shop and another Teajia shop, newest first, saying whether this shop is the buyer or the supplier.',
    inputSchema: {
      type: 'object',
      properties: {
        role: { type: 'string', enum: ['buyer', 'supplier'], description: 'Only orders where this shop is this side.' },
        status: { type: 'string', description: 'draft, submitted, replied, confirmed, shipped, received or cancelled.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_wholesale_order',
    scope: 'sales:read',
    available: (_env, auth) => auth.canReadWholesaleFinances === true,
    description: 'One wholesale order with its lines.',
    inputSchema: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'], additionalProperties: false },
  },
  {
    name: 'get_incoming_wholesale',
    scope: 'inventory:read',
    available: (_env, auth) => auth.canReadWholesaleShipments === true,
    description: 'List incoming wholesale shipments where this shop is the buyer. Give order_id to read a shipment and its tea weights before recording physical receipt.',
    inputSchema: { type: 'object', properties: { order_id: { type: 'string' } }, additionalProperties: false },
  },
  {
    name: 'receive_wholesale_order',
    scope: 'stock:write',
    description: 'Record physical receipt of an entire wholesale shipment and add its tea weights to buyer stock. Read the shipment with get_incoming_wholesale and verify all goods arrived before previewing and confirming. Invoicing is a separate Sell action.',
    inputSchema: {
      type: 'object',
      properties: { order_id: { type: 'string' }, confirm: { type: 'string' } },
      additionalProperties: false,
    },
  },
  {
    name: 'move_wholesale_order',
    scope: 'sales:write',
    description: 'Move a wholesale order one step. A buyer submits or confirms invoicing (to: invoiced) after physical receipt. A supplier replies, confirms (with shipping_amount), or ships. Either side may cancel. Use receive_wholesale_order for physical receipt. Two-step: preview, then confirm.',
    inputSchema: {
      type: 'object',
      properties: {
        order_id: { type: 'string' },
        to: { type: 'string', enum: [...WHOLESALE_STEPS] },
        supplier_notes: { type: 'string' },
        shipping_amount: { type: 'number', minimum: 0 },
        tracking_number: { type: 'string' },
        carrier: { type: 'string' },
        cancel_reason: { type: 'string' },
        confirm: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
];

export const peopleRequestTools: ToolModule = {
  area: 'people-requests',
  defs,
  handlers: {
    set_order_request_status: setOrderRequestStatus,
    list_wholesale_orders: listWholesaleOrders,
    get_wholesale_order: getWholesaleOrder,
    get_incoming_wholesale: getIncomingWholesale,
    receive_wholesale_order: receiveWholesaleOrder,
    move_wholesale_order: moveWholesaleOrder,
  },
};
