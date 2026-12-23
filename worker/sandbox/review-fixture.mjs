// The review run's extra rows (https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-review-run.md, O1).
//
// Fabricated data only, for the offline fixture shop, loaded only when the
// rig prepares a state folder (TEAJIA_REVIEW_FIXTURES=true), so no earlier
// walk sees a row it did not expect.
//
// The walks need one table in each time. Ana already has one finished
// (fh-event) and one a week ahead (fh-event-next). This adds the third:
//   - "Ana's table, on now" (event rv-event-now, slug rv-ana-table-now),
//     in her private account, door 'link', started 30 minutes ago and
//     ending in 90 minutes, 4 seats, with one confirmed guest, "Lin Now"
//     (attendee rv-seat-lin, guest page /m/rv-magic-lin), and one plain tea.
// Times are relative to the moment the state folder is prepared.
import { createHash } from 'node:crypto';
import { fewHosts } from './few-hosts-fixture.mjs';

export const reviewFixture = {
  now: { eventId: 'rv-event-now', eventSlug: 'rv-ana-table-now', guest: { attendeeId: 'rv-seat-lin', magicToken: 'rv-magic-lin', name: 'Lin Now' }, tea: 'rv-menu-now' },
};

const f = fewHosts;
const r = reviewFixture.now;
const iso = offset => `strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '${offset}')`;

const passwordHash = password => createHash('sha256').update(password).digest('hex');

export const reviewStatements = [
  // The second guest on the first-table fixture can sign in without a shop membership.
  `INSERT INTO users (id, email, name, password_hash, role, username, session_version, email_verified_at, created_at)
   VALUES ('rv-user-sol', 'sol@sandbox.test', 'Sol Walker', '${passwordHash('sol')}', 'user', 'sol', 0, datetime('now'), datetime('now'))`,
  // Separate staff per review width so one owner's removal cannot alter the other walk.
  ...[320, 390].flatMap(width => [
    `INSERT INTO users (id, email, name, password_hash, role, username, session_version, email_verified_at)
     VALUES ('rv-store-staff-${width}', 'storestaff${width}@sandbox.test', 'Fixture shop staff ${width}',
             '${passwordHash(`storestaff${width}`)}', 'user', 'storestaff${width}', 0, datetime('now'))`,
    `INSERT INTO account_members (id, account_id, user_id, role, status, joined_at, permissions)
     VALUES ('rv-store-staff-bali-${width}', 'acc_teajia_bali', 'rv-store-staff-${width}', 'staff',
             'active', datetime('now', '-1 day'), '{"bundles":["sell"]}'),
            ('rv-store-staff-aus-${width}', 'acc_teajia_australia', 'rv-store-staff-${width}', 'staff',
             'active', datetime('now'), '{"bundles":["stock"]}')`,
  ]),
  ...[320, 390].flatMap(width => [
    `INSERT INTO users (id, email, name, password_hash, role, username, session_version, email_verified_at)
     VALUES ('rv-stock-staff-${width}', 'stockstaff${width}@sandbox.test', 'Fixture stock staff ${width}',
             '${passwordHash(`stockstaff${width}`)}', 'user', 'stockstaff${width}', 0, datetime('now'))`,
    `INSERT INTO account_members (id, account_id, user_id, role, status, joined_at, permissions)
     VALUES ('rv-stock-staff-bali-${width}', 'acc_teajia_bali', 'rv-stock-staff-${width}', 'staff',
             'active', datetime('now'), '{"bundles":["stock","sell"]}')`,
  ]),
  // The same contact can buy tea and sit with guests, with separate staff capabilities.
  ...[
    ['contactgather', ['gather']], ['contactsell', ['sell']],
    ...[320, 390].map(width => [`contactdual${width}`, ['sell', 'gather']]),
  ].flatMap(([user, bundles]) => {
    return [
      `INSERT INTO users (id, email, name, password_hash, role, username, session_version, email_verified_at)
        VALUES ('rv-${user}', '${user}@sandbox.test', 'Fixture ${user} clerk', '${passwordHash(user)}',
          'user', '${user}', 0, datetime('now'))`,
      `INSERT INTO account_members (id, account_id, user_id, role, status, permissions)
        VALUES ('rv-member-${user}', 'acc_teajia_bali', 'rv-${user}', 'staff', 'active', '${JSON.stringify({ bundles })}')`,
    ];
  }),
  `INSERT INTO customers (id, account_id, name)
    VALUES ('rv-people-history', 'acc_teajia_bali', 'Fixture mixed contact')`,
  `INSERT OR IGNORE INTO contact_relationships (account_id, customer_id, kind) VALUES
    ('acc_teajia_bali', 'rv-people-history', 'buyer'), ('acc_teajia_bali', 'rv-people-history', 'event_guest')`,
  `INSERT INTO contact_private_notes (account_id, customer_id, body)
    VALUES ('acc_teajia_bali', 'rv-people-history', 'Fixture owner memory')`,
  `INSERT INTO products (id, account_id, product_name, type, cost_amount, cost_currency, is_public)
    VALUES ('rv-people-bought', 'acc_teajia_bali', 'Fixture purchase-only oolong', 'Oolong', 5, 'USD', 0)`,
  `INSERT INTO invoices (id, account_id, invoice_number, customer_name, customer_id, status)
    VALUES ('rv-people-order', 'acc_teajia_bali', 'FIXTURE-HISTORY', 'Fixture mixed contact', 'rv-people-history', 'Filled')`,
  `INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale)
    VALUES ('rv-people-line', 'acc_teajia_bali', 'rv-people-order', 'rv-people-bought', 15.125, 2)`,
  `INSERT INTO events (id, account_id, slug, title, event_date, status)
    VALUES ('rv-people-sit', 'acc_teajia_bali', 'rv-people-sit', 'Fixture closed sit', '2026-11-21', 'active')`,
  `INSERT INTO event_attendees (id, account_id, event_id, customer_id, full_name, status, attended, magic_token)
    VALUES ('rv-people-seat', 'acc_teajia_bali', 'rv-people-sit', 'rv-people-history', 'Fixture mixed contact', 'confirmed', 1, 'rv-people-fixture-seat')`,
  `INSERT INTO event_tea_menu (id, account_id, event_id, custom_name, brew_order)
    VALUES ('rv-people-menu', 'acc_teajia_bali', 'rv-people-sit', 'Fixture event-only white', 1)`,
  `INSERT INTO event_tasting_notes (id, account_id, event_id, attendee_id, tea_menu_id, impression)
    VALUES ('rv-people-tasted', 'acc_teajia_bali', 'rv-people-sit', 'rv-people-seat', 'rv-people-menu', 'Fixture event impression')`,
  // One live seat offer with two guests in line behind it, independently per phone width.
  ...[320, 390].flatMap(width => [
    `INSERT INTO events (id, account_id, slug, title, event_date, event_end_date, status,
       lifecycle_status, total_capacity, timezone, door, public_visibility, claim_window_minutes)
     VALUES ('rv-offered-table-${width}', 'acc_teajia_bali', 'rv-offered-table-${width}', 'Fixture offered seat ${width}',
       ${iso('+2 days')}, ${iso('+50 hours')}, 'active', 'published', 1, 'UTC', 'link', 'unlisted', 30)`,
    ...[1, 2, 3].flatMap(position => [
      `INSERT INTO event_attendees (id, account_id, event_id, full_name, status, magic_token, waitlist_position, claim_expires_at)
       VALUES ('rv-offer-guest-${width}-${position}', 'acc_teajia_bali', 'rv-offered-table-${width}',
         'Fixture waitlist guest ${position}', 'waitlist', 'rv-offer-token-${width}-${position}', ${position},
         ${position === 1 ? iso('+1 hour') : 'NULL'})`,
      `INSERT INTO event_party_members (id, account_id, event_id, participation_id, full_name, is_primary, seat_status)
       VALUES ('rv-offer-seat-${width}-${position}', 'acc_teajia_bali', 'rv-offered-table-${width}',
         'rv-offer-guest-${width}-${position}', 'Fixture waitlist guest ${position}', 1, 'requested')`,
    ]),
  ]),
  ...[320, 390].flatMap(width => ['held', 'race', 'cancelled', 'begun'].flatMap(scenario => {
    const event = `rv-capacity-${scenario}-${width}`;
    return [
      `INSERT INTO events (id, account_id, slug, title, event_date, event_end_date, status,
         lifecycle_status, total_capacity, timezone, door, public_visibility, claim_window_minutes)
       VALUES ('${event}', 'acc_teajia_bali', '${event}', 'Fixture companion capacity ${width}',
         ${iso('+2 days')}, ${iso('+50 hours')}, 'active', 'published', ${scenario === 'held' ? 2 : 3}, 'UTC', 'link', 'unlisted', 30)`,
      ...[1, 2].flatMap(position => {
        const guest = `${event}-${position}`;
        const waiting = scenario === 'held' && position === 2;
        return [
          `INSERT INTO event_attendees (id, account_id, event_id, full_name, status, magic_token, waitlist_position, claim_expires_at)
           VALUES ('${guest}', 'acc_teajia_bali', '${event}', 'Fixture capacity guest ${position}',
             '${waiting ? 'waitlist' : 'confirmed'}', '${guest}', ${waiting ? 1 : 'NULL'}, ${waiting ? iso('+1 hour') : 'NULL'})`,
          `INSERT INTO event_party_members (id, account_id, event_id, participation_id, full_name, is_primary, seat_status)
           VALUES ('seat-${guest}', 'acc_teajia_bali', '${event}', '${guest}', 'Fixture capacity guest ${position}',
             1, '${waiting ? 'requested' : 'confirmed'}')`,
        ];
      }),
    ];
  })),
  `INSERT INTO users (id, email, name, password_hash, role, username, session_version, email_verified_at)
   VALUES ('rv-wholesale-operator', 'buyerops@sandbox.test', 'Fixture Wholesale Buyer', '${passwordHash('buyerops')}', 'user', 'buyerops', 0, datetime('now'))`,
  `INSERT INTO account_members (id, account_id, user_id, role, status)
   VALUES ('rv-wholesale-aus', 'acc_teajia_australia', 'rv-wholesale-operator', 'owner', 'active')`,
  `INSERT INTO tea_profiles (id, slug, originated_by_account_id, curated_by_account_id, name, type, status)
   VALUES ('rv-wholesale-tea', 'rv-wholesale-tea', 'acc_teajia_bali', 'acc_teajia_bali', 'Fixture wholesale tea', 'White', 'published')`,
  `INSERT INTO product_listings (id, account_id, profile_id, stock_grams, status, is_public)
   VALUES ('rv-wholesale-listing', 'acc_teajia_bali', 'rv-wholesale-tea', 500, 'active', 0)`,
  // Both shipped orders intentionally share the eighth-character invoice prefix.
  ...[320, 390].flatMap(width => [1, 2].flatMap(sequence => {
    const id = `abcde${width}${String(sequence).repeat(24)}`;
    const grams = sequence === 1 ? 5.125 : 7.125;
    return [
      `INSERT INTO wholesale_orders (id, supplier_account_id, buyer_account_id, status, currency,
          subtotal_amount, shipping_amount, total_amount, shipping_address, shipped_at)
        VALUES ('${id}', 'acc_teajia_bali', 'acc_teajia_australia', 'shipped', 'USD',
          ${grams}, 0, ${grams}, 'Fixture reference address', ${iso('-1 hour')})`,
      `INSERT INTO wholesale_order_items (id, order_id, supplier_listing_id, profile_id, grams,
          unit_price_amount, unit_price_currency, line_total)
        VALUES ('line-${id}', '${id}', 'rv-wholesale-listing', 'rv-wholesale-tea', ${grams}, 1, 'USD', ${grams})`,
    ];
  })),
  ...[320, 390].flatMap(width => ['ship-wins', 'cancel-wins', 'draft-revision'].flatMap(scenario => {
    const id = `rv-wholesale-${scenario}-${width}`;
    const draft = scenario === 'draft-revision';
    return [
      `INSERT INTO wholesale_orders
        (id, supplier_account_id, buyer_account_id, status, currency, subtotal_amount, shipping_amount, total_amount, shipping_address, submitted_at, confirmed_at)
       VALUES ('${id}', 'acc_teajia_bali', 'acc_teajia_australia', '${draft ? 'draft' : 'confirmed'}',
         'USD', 20, 0, 20, 'Fixture address', ${draft ? 'NULL' : iso('-2 hours')}, ${draft ? 'NULL' : iso('-1 hour')})`,
      `INSERT INTO wholesale_order_items (id, order_id, supplier_listing_id, profile_id, grams, unit_price_amount, unit_price_currency, line_total)
        VALUES ('line-${id}', '${id}', 'rv-wholesale-listing', 'rv-wholesale-tea', 80, 0.25, 'USD', 20)`,
    ];
  })),
  // A separate buyer quotes in yuan. Each width can receive both freight cases independently.
  `INSERT INTO accounts (id, slug, name, status, public_enabled, currency_default)
   VALUES ('rv-quote-buyer', 'rv-quote-buyer', 'Fixture Yuan Buyer', 'active', 0, 'Yuan')`,
  `INSERT INTO users (id, email, name, password_hash, role, username, session_version, email_verified_at)
   VALUES ('rv-quote-user', 'buyerquote@sandbox.test', 'Fixture Quote Buyer', '${passwordHash('buyerquote')}',
     'user', 'buyerquote', 0, datetime('now'))`,
  `INSERT INTO account_members (id, account_id, user_id, role, status)
   VALUES ('rv-quote-membership', 'rv-quote-buyer', 'rv-quote-user', 'owner', 'active')`,
  ...[320, 390].flatMap(width => ['pending', 'free'].flatMap(freight => {
    const id = `rv-yuan-quote-${width}-${freight}`;
    return [
      `INSERT INTO tea_profiles (id, slug, originated_by_account_id, curated_by_account_id, name, type,
          status, network_visible, wholesale_margin_pct)
        VALUES ('${id}', '${id}', 'acc_teajia_bali', 'acc_teajia_bali', 'Fixture Yuan tea ${width} ${freight}',
          'White', 'published', 1, 50)`,
      `INSERT INTO product_listings (id, account_id, profile_id, stock_grams, status, is_public,
          fixed_retail_price_usd, cost_amount, shipping_rate_per_kg, markup_multiplier)
        VALUES ('list-${id}', 'acc_teajia_bali', '${id}', 180, 'active', 0, ${3.6 / 7.1}, NULL, NULL, NULL)`,
    ];
  })),
  // A person receives a Bali invoice while holding two unrelated shop memberships.
  `INSERT INTO accounts (id, slug, name, status, public_enabled)
   VALUES ('rv-guest-table', 'rv-guest-table', 'Fixture guest table', 'active', 0)`,
  `INSERT INTO users (id, email, name, password_hash, role, username, session_version, email_verified_at)
   VALUES ('rv-guest-buyer', 'guestbuyer@sandbox.test', 'Fixture Buyer', '${passwordHash('guestbuyer')}', 'user', 'guestbuyer', 0, datetime('now'))`,
  `INSERT INTO account_members (id, account_id, user_id, role, status)
   VALUES ('rv-buyer-aus', 'acc_teajia_australia', 'rv-guest-buyer', 'owner', 'active'),
          ('rv-buyer-table', 'rv-guest-table', 'rv-guest-buyer', 'owner', 'active')`,
  `INSERT INTO users (id, email, name, password_hash, role, session_version)
   VALUES ('rv-invoice-seller-user', 'seller@sandbox.test', 'Fixture seller', 'disabled-fixture-login', 'user', 0)`,
  `INSERT INTO contributors (id, account_id, display_name, user_id, is_published)
   VALUES ('rv-invoice-seller', 'acc_teajia_bali', 'Fixture seller', 'rv-invoice-seller-user', 1)`,
  `INSERT INTO contributor_accounts (contributor_id, account_id)
   VALUES ('rv-invoice-seller', 'acc_teajia_bali')`,
  `INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name, sold_by_user_id, display_currency)
   VALUES ('rv-guest-invoice', 'acc_teajia_bali', 'RV-GUEST-001', 'Draft', 'unpaid', 'Fixture Buyer', 'rv-invoice-seller-user', 'USD')`,
  `INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale, quantity_unit)
   VALUES ('rv-guest-invoice-line', 'acc_teajia_bali', 'rv-guest-invoice', 'ft-tea-red', 30, 0.4, 'g')`,
  `INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token)
   VALUES ('rv-guest-invoice-link', 'acc_teajia_bali', 'rv-invoice-seller', 'rv-guest-invoice', '${'b'.repeat(32)}')`,
  // The named invoice seller remains the sender after losing shop access.
  ...[320, 390].flatMap(width => {
    const id = `rv-sent-preview-${width}`;
    return [
      `INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name,
          sold_by_user_id, payment_recipient_user_id, display_currency)
        VALUES ('${id}', 'acc_teajia_bali', 'RV-SENT-${width}', 'Draft', 'unpaid', 'Fixture recipient ${width}',
          'rv-guest-buyer', 'rv-invoice-seller-user', 'USD')`,
      `INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale, quantity_unit)
        VALUES ('line-${id}', 'acc_teajia_bali', '${id}', 'ft-tea-red', 30, 0.4, 'g')`,
      `INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token, open_count, last_opened_at)
        VALUES ('share-${id}', 'acc_teajia_bali', 'rv-invoice-seller', '${id}', '${String(width).repeat(10)}aa', 3, '2026-11-24 09:00:00')`,
    ];
  }),
  // A transferred paid receipt remains the same order but each holder has a private Tea Chest.
  ...[320, 390].flatMap(width => {
    const id = `rv-paid-chest-${width}`;
    return [
      // A private purchase must not unpublish the shared tea used by other guests and widths.
      `INSERT INTO products (id, account_id, product_name, type, status, is_public, shown_in_shop, catalog_visible, cost_amount, cost_currency, shipping_rate_per_kg, markup_multiplier)
        VALUES ('rv-private-tea-${width}', 'acc_teajia_bali', 'Fixture paid chest tea ${width}', 'White', 'Active', 0, 0, 0, 120, 'Yuan', NULL, NULL)`,
      `INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name,
          sold_by_user_id, display_currency, payment_date)
        VALUES ('${id}', 'acc_teajia_bali', 'RV-CHEST-${width}', 'Filled', 'paid', 'Fixture shared receipt',
          'rv-invoice-seller-user', 'USD', datetime('now'))`,
      `INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, custom_name, quantity, price_at_sale, quantity_unit)
        VALUES ('line-${id}', 'acc_teajia_bali', '${id}', 'rv-private-tea-${width}', 'Fixture paid chest tea ${width}', 50.125, 0.4, 'g')`,
      `INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token)
        VALUES ('share-${id}', 'acc_teajia_bali', 'rv-invoice-seller', '${id}', '${String(width).repeat(10)}cc')`,
      `INSERT INTO invoice_payments (id, invoice_id, account_id, amount_usd, currency, status, claimed_by, confirmed_at)
        VALUES ('payment-${id}', '${id}', 'acc_teajia_bali', 20.05, 'USD', 'confirmed', 'operator', datetime('now'))`,
    ];
  }),
  `INSERT INTO customers (id, account_id, name, user_id)
   VALUES ('rv-independent-buyer', 'acc_teajia_bali', 'Fixture Buyer', 'rv-guest-buyer')`,
  ...[320, 390].flatMap(width => [
    `INSERT INTO invoices (id, account_id, invoice_number, status, payment_status, customer_name, sold_by_user_id, display_currency, customer_id)
     VALUES ('rv-released-invoice-${width}', 'acc_teajia_bali', 'RV-RELEASE-${width}', 'Draft', 'unpaid', 'Fixture Buyer', 'rv-invoice-seller-user', 'USD', NULL),
            ('rv-linked-invoice-${width}', 'acc_teajia_bali', 'RV-LINKED-${width}', 'Pending', 'unpaid', 'Fixture Buyer', 'rv-invoice-seller-user', 'USD', 'rv-independent-buyer')`,
    `INSERT INTO invoice_line_items (id, account_id, invoice_id, product_id, quantity, price_at_sale, quantity_unit)
     VALUES ('rv-release-tea-${width}', 'acc_teajia_bali', 'rv-released-invoice-${width}', 'ft-tea-red', 13.25, 0.4, 'g'),
            ('rv-retained-tea-${width}', 'acc_teajia_bali', 'rv-linked-invoice-${width}', 'rv-private-tea-${width}', 17.5, 0.5, 'g')`,
    `INSERT INTO payment_share_links (id, account_id, contributor_id, invoice_id, token)
     VALUES ('rv-release-link-${width}', 'acc_teajia_bali', 'rv-invoice-seller', 'rv-released-invoice-${width}', '${String(width).repeat(10)}bb')`,
  ]),
  `INSERT INTO events (id, account_id, slug, title, event_date, event_end_date, status, lifecycle_status, total_capacity, timezone,
     requires_approval, public_visibility, network_discovery, host_user_id, door, location_name, area_hint)
   VALUES ('${r.eventId}', '${f.accountId}', '${r.eventSlug}', 'Ana’s table, on now', ${iso('-30 minutes')}, ${iso('+90 minutes')},
     'active', 'published', 4, 'Asia/Makassar', 0, 'unlisted', 0, '${f.host.id}', 'link', 'Ana’s home', 'Ubud')`,
  `INSERT INTO event_tea_menu (id, account_id, event_id, product_id, custom_name, brew_order) VALUES
     ('${r.tea}', '${f.accountId}', '${r.eventId}', NULL, 'A roasted oolong for the afternoon', 1)`,
  `INSERT INTO event_attendees (id, account_id, event_id, full_name, email, phone_number, magic_token, status, attended) VALUES
     ('${r.guest.attendeeId}', '${f.accountId}', '${r.eventId}', '${r.guest.name}', NULL, NULL, '${r.guest.magicToken}', 'confirmed', 0)`,
];
