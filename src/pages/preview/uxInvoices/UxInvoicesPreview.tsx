import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { useStepParam } from '../../../hooks/useStepParam';
import { UxPreviewContext } from '../../../lib/uxPreviewVariant';
import { useAppStore } from '../../../lib/store';
import { ToastProvider, useToast } from '../../../admin/components/Toast';
import { QuickInvoiceModal } from '../../../admin/components/QuickInvoiceModal';
import SentView from '../../../admin/views/SentView';
import ProfilePaymentPage from '../../ProfilePaymentPage';
import { Button } from '../../../components/shared/Button';
import { getTokenClaims } from '../../../lib/api';
import { PREVIEW_SELLER, PREVIEW_TOKEN, previewProducts } from './fixtures';

/**
 * UX preview: invoices and Everything sent (preview branch, never merged).
 * The real screens on fake data, with a Now / 1 / 2 / 3 switch in the address
 * so back and forward move between versions.
 */
type Screen = 'make' | 'sent' | 'pay';

const VERSIONS: Array<{ id: string; label: string; screen: Screen | null; line: string }> = [
  { id: '', label: 'Now', screen: null, line: 'The three screens as they work today.' },
  { id: '1', label: '1', screen: 'make', line: 'The same invoice form, with the message Sam gets shown at the top and one button that sends it.' },
  { id: '2', label: '2', screen: 'sent', line: 'Everything sent tells you the next move on each invoice, and does it there.' },
  { id: '3', label: '3', screen: 'pay', line: 'The buyer says "I’ve paid" on the pay link in one tap, no account.' },
];

const SCREENS: Array<{ id: Screen; label: string }> = [
  { id: 'make', label: 'Make an invoice' },
  { id: 'sent', label: 'Everything sent' },
  { id: 'pay', label: 'Buyer’s pay link' },
];

const PREVIEW_PRODUCTS = previewProducts();

// A signed-in seller, faked for this tab only (the stub answers every call).
// A real sign-in on this browser is left alone and its account is used.
function fakePreviewSeller() {
  const claims = getTokenClaims();
  if (claims?.active_account_id) {
    useAppStore.setState({ activeAccountId: claims.active_account_id });
    return;
  }
  const part = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '');
  try { sessionStorage.setItem('teajia_token', `${part({ alg: 'none' })}.${part({ sub: 'user-preview', active_account_id: 'acct-preview' })}.preview`); } catch { /* the form still shows */ }
  useAppStore.setState({ activeAccountId: 'acct-preview' });
}
fakePreviewSeller();

const MakeInvoice: React.FC = () => {
  const { showToast } = useToast();
  const [open, setOpen] = React.useState(true);
  const [made, setMade] = React.useState(0);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-4">
      <p className="text-ui-14 text-tea-text-sec">Sam took a whole Bulang cake, 50 g of the Red Robe and a small clay teapot. Try adding another tea: type V1T2, V1, V3T1 100 or a name such as silver.</p>
      {made > 0 && <p className="text-ui-13 text-tea-text-sec">Invoices made in this preview: {made}</p>}
      <Button onClick={() => setOpen(true)}>Make an invoice</Button>
      <QuickInvoiceModal
        isOpen={open}
        onClose={() => setOpen(false)}
        onSuccess={() => setMade(n => n + 1)}
        products={PREVIEW_PRODUCTS}
        showToast={(msg, type) => showToast(msg, (type as 'success' | 'error' | undefined) ?? 'success')}
        prefill={{
          customerName: 'Sam Ortega',
          items: [
            { name: 'Bulang Old Tree', productId: 'p-v3t1', quantity: 357, unit: 'g', price: 0.3 },
            { name: 'Red Robe', productId: 'p-v1t1', quantity: 50, unit: 'g', price: 0.8 },
            { name: 'Small clay teapot', productId: 'p-pot', quantity: 1, unit: 'pcs', price: 24 },
          ],
        }}
      />
    </div>
  );
};

const PayLink: React.FC = () => (
  <Routes location={{ pathname: `/ux-preview/invoices/people/${PREVIEW_SELLER.slug}/pay`, search: `?t=${PREVIEW_TOKEN}&amount=64.00&currency=USD`, hash: '', state: null, key: 'ux-preview' }}>
    <Route path="people/:slug/pay" element={<ProfilePaymentPage />} />
  </Routes>
);

export default function UxInvoicesPreview() {
  const [v, setV] = useStepParam('v');
  const [screenParam, setScreen] = useStepParam('screen', 'make');
  const version = VERSIONS.find(row => row.id === v) ?? VERSIONS[0];
  const screen: Screen = version.screen ?? (SCREENS.some(row => row.id === screenParam) ? screenParam as Screen : 'make');

  return (
    <ToastProvider>
      <UxPreviewContext.Provider value={Number(version.id || 0)}>
        <div className="bg-tea-bg min-h-full">
          <div className="sticky top-0 z-20 border-b border-tea-border bg-tea-surface px-4 py-3">
            <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3">
              <span className="label-caps text-tea-text-sec">Try</span>
              <div className="mode-switch" role="group" aria-label="Version">
                {VERSIONS.map(row => (
                  <Button key={row.label} variant="quiet" size="sm" aria-pressed={version.id === row.id} data-testid={`ux-v-${row.label}`}
                    onClick={() => setV(row.id || null, { only: true })}>
                    {row.label}
                  </Button>
                ))}
              </div>
              <p className="w-full text-ui-13 text-tea-text-sec">{version.line} Fake shop, nothing is sent.</p>
              {!version.screen && (
                <div className="flex flex-wrap gap-2">
                  {SCREENS.map(row => (
                    <Button key={row.id} variant="chip" aria-pressed={screen === row.id} onClick={() => setScreen(row.id)}>{row.label}</Button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {/* Remounted per version, so each starts fresh. */}
          <div key={`${version.id}-${screen}`}>
            {screen === 'make' && <MakeInvoice />}
            {screen === 'sent' && <SentView />}
            {screen === 'pay' && <PayLink />}
          </div>
        </div>
      </UxPreviewContext.Provider>
    </ToastProvider>
  );
}
