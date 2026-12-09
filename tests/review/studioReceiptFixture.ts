import { expect, type Page } from '../fixtures';
import { BALI, call, signIn } from './helpers';

export async function dispatchFixtureStudioShipment(page: Page) {
  const owner = await signIn(page, 'owner', { account: BALI });
  const tea = { product_id: 'ft-tea-white', product_name: 'Old tree white, test', quantity: 75.125, unit: 'g' };
  const vendor = 'Fixture studio supplier ' + crypto.randomUUID().slice(0, 6);
  const created = await call(page, owner, '/api/purchase-orders', {
    method: 'POST', data: { vendor_name: vendor, status: 'ordered', items_json: JSON.stringify([tea]) },
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const purchaseId = created.body.id as string;
  const hub = 'Fixture studio forwarder ' + crypto.randomUUID().slice(0, 6);
  const assigned = await call(page, owner, '/api/logistics/orders/' + purchaseId, {
    method: 'PUT', data: { logistics_company_name: hub, inbound_tracking_number: 'LOCAL-STUDIO-FIXTURE' },
  });
  expect(assigned.status, JSON.stringify(assigned.body)).toBe(200);
  const arrived = await call(page, owner, '/api/logistics/orders/' + purchaseId + '/arrive', {
    method: 'POST', data: {},
  });
  expect(arrived.status, JSON.stringify(arrived.body)).toBe(200);
  const logistics = await call(page, owner, '/api/logistics');
  const order = logistics.body.orders.find((row: { purchase_id: string }) => row.purchase_id === purchaseId);
  const line = order.lines[0].id as string;
  const packed = await call(page, owner, '/api/logistics/shipments', {
    method: 'POST', data: {
      idempotency_key: crypto.randomUUID(), logistics_company_name: hub, mode: 'sea',
      lines: [{ receipt_line_id: line, quantity: tea.quantity }],
    },
  });
  expect(packed.status, JSON.stringify(packed.body)).toBe(200);
  const shipmentId = packed.body.shipment.id as string;
  const dispatched = await call(page, owner, '/api/logistics/shipments/' + shipmentId + '/dispatch', {
    method: 'POST', data: {},
  });
  expect(dispatched.status, JSON.stringify(dispatched.body)).toBe(200);
  return { owner, tea, line, shipmentId };
}
