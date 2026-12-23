import type { PaymentMethod, PublicPaymentMethodsResponse } from '../components/profile/types';

/** One way to pay, from the worker's row. */
export function normalizePaymentMethod(row: any): PaymentMethod {
  return {
    id: String(row?.id ?? ''),
    account_id: row?.account_id ?? null,
    method_type: row?.method_type,
    label: String(row?.label ?? ''),
    recipient_name: String(row?.recipient_name ?? ''),
    account_identifier: row?.account_identifier ?? null,
    instructions: row?.instructions ?? null,
    external_url: row?.external_url ?? null,
    qr_image_url: row?.qr_image_url ?? null,
    position: Number.isFinite(Number(row?.position)) ? Number(row.position) : 0,
    is_published: Boolean(row?.is_published),
  };
}

/** The ways to pay as the pay page reads them, from their own read or carried in pay-access. */
export function publicPaymentMethodsFrom(slug: string, data: any): PublicPaymentMethodsResponse {
  const rows = Array.isArray(data?.methods) ? data.methods : Array.isArray(data?.payment_methods) ? data.payment_methods : [];
  const account = data?.account ?? data?.store ?? data?.resolved_store ?? null;
  const associationRows = Array.isArray(data?.available_accounts)
    ? data.available_accounts
    : Array.isArray(data?.associations)
    ? data.associations
    : Array.isArray(data?.accounts)
      ? data.accounts
      : Array.isArray(data?.contributor?.accounts)
        ? data.contributor.accounts
        : Array.isArray(data?.contributor?.associations)
          ? data.contributor.associations
          : [];
  return {
    contributor: {
      slug,
      display_name: String(data?.contributor?.display_name ?? slug),
      portrait_url: data?.contributor?.portrait_url ?? null,
      associations: associationRows.map((account: any) => ({
        account_id: String(account.account_id ?? account.id ?? account.slug ?? ''),
        account_slug: String(account.account_slug ?? account.slug ?? ''),
        account_name: String(account.account_name ?? account.name ?? ''),
        public_role: account.public_role ?? null,
        is_host: Boolean(account.is_host),
        display_order: Number.isFinite(Number(account.display_order)) ? Number(account.display_order) : 0,
        account_kind: account.account_kind ?? undefined,
      })),
    },
    account: account ? { slug: String(account.slug), name: String(account.name) } : null,
    resolution: data?.resolution === 'account' ? 'account' : 'default',
    hasAnyMethod: data?.has_any_method === true,
    methods: rows.map(normalizePaymentMethod),
    // Passed through rather than rebuilt. This mapper hand-writes its
    // result, so a field the worker adds reaches nothing until it is named
    // here, and dropping one raises no type error at all.
    context: data?.context ?? null,
  };
}
