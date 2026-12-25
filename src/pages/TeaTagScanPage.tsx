import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, getTokenClaims, hasToken, hydrateAccountStateFromToken } from '../lib/api';
import { authPagePath } from '../lib/authNavigation';
import { codeLetter, parseShortCode } from '../lib/shortCodes';
import { selectHasBundle, useAppStore } from '../lib/store';
import { SiteNotFound } from '../components/SiteNotFound';
import { EmblemLoader } from '../components/shared/EmblemLoader';
import { sharedTeaRecordHref } from '../lib/sharedTeaRecord';

interface CodedRow { id: string; vendor_id?: string | null; linked_customer_id?: string | null; vendor_tea_number?: number | null; category?: string | null }
interface VendorRow { id: string; vendor_short_code?: string | null }

/** The Curate tea a tag's code names, or null. A tag carries the shop's own V
 *  number (`vendor_short_code`), never a hand-typed vendor code. */
export function teaForTagCode(code: string, vendors: readonly VendorRow[], entries: readonly CodedRow[]): string | null {
  const parsed = parseShortCode(code);
  if (!parsed || parsed.tea == null) return null;
  const vendorIds = new Set(vendors.filter(vendor => vendor.vendor_short_code?.trim().toUpperCase() === parsed.vendor).map(vendor => vendor.id));
  if (!vendorIds.size) return null;
  const match = entries.find(entry => vendorIds.has(entry.linked_customer_id || entry.vendor_id || '')
    && Number(entry.vendor_tea_number) === parsed.tea && codeLetter(entry.category) === (parsed.kind ?? 'T'));
  return match?.id ?? null;
}

/** Whoever is signed in may open a tea's record (the same rule as Curate's). */
function canOpenCurate(): boolean {
  const state = useAppStore.getState();
  const role = getTokenClaims()?.role;
  return state.isDevAdmin || role === 'admin' || role === 'owner' || selectHasBundle(state, 'catalog');
}

/**
 * /q/<code>: where a printed tea tag's QR lands (Adrian, 2026-12-03: "These
 * are just personal, for scanning"). It opens the tea's own record in
 * Stock with one replace, so Back leaves the tag. Signed out, it signs in
 * first and comes back here. No Curate, or a code that names no tea: the
 * site's own not-found page, the same for both. A scan writes nothing.
 */
const TeaTagScanPage: React.FC = () => {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!hasToken()) { navigate(authPagePath('signin', `/q/${code}`), { replace: true }); return; }
    hydrateAccountStateFromToken();
    if (!parseShortCode(code)?.tea || !canOpenCurate()) { setMissing(true); return; }
    let current = true;
    Promise.all([api.customers.list(), api.compass.list()]).then(([vendors, data]) => {
      if (!current) return;
      const entries = Array.isArray(data) ? data : (data?.entries ?? []);
      const id = teaForTagCode(code, Array.isArray(vendors) ? vendors : [], entries);
      if (id) navigate(sharedTeaRecordHref(id), { replace: true });
      else setMissing(true);
    }).catch(() => { if (current) setMissing(true); });
    return () => { current = false; };
  }, [code, navigate]);
  return missing ? <SiteNotFound /> : <EmblemLoader />;
};

export default TeaTagScanPage;
