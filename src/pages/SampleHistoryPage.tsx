import { PageTop } from '../components/shared/PageTop';
import { Button } from '../components/shared/Button';
import { WhatThereIs, tableDoors } from '../components/teaTable/WhatThereIs';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, hasToken } from '../lib/api';
import { useAppStore } from '../lib/store';
import { usePrivateQueryScope } from '../admin/hooks/usePrivateQueryScope';

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function statusLabel(status: string): string {
  const lifecycle = status.toLowerCase();
  if (lifecycle === 'requested') return 'Requested';
  if (lifecycle === 'received' || lifecycle === 'untasted') return 'Received';
  return 'Tasted';
}

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s === 'tasted' || s === 'promoted' || s === 'love' || s === 'favorite') return 'text-tea-gold';
  return 'text-tea-text-sec';
}

/**
 * The samples sent to this person, request to arrival to tasting. On its own
 * page, and since 2026-09-29 also inside "orders" as "Samples sent to you",
 * where the Your Table tile now leads. `embedded` stays silent when empty.
 */
export function SampleHistorySection({ embedded = false }: { embedded?: boolean }) {
  // Sample records belong to the selected shop. A guest can read orders
  // without a membership, so don't ask for samples until a shop is active.
  const scope = usePrivateQueryScope();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['me', 'samples', ...scope.key],
    queryFn: () => api.me.samples(),
    enabled: scope.ready,
    retry: false,
    gcTime: 0,
  });
  const samples = scope.ready ? data?.samples ?? [] : [];
  if (embedded && (isLoading || isError || samples.length === 0)) return null;

  return (
    <section aria-label="Samples sent to you" data-testid="sample-history">
      {embedded && <h2 className="font-display text-ui-20 text-tea-text mb-4">Samples sent to you</h2>}
      {isLoading && (
        <div className="space-y-3" aria-label="Loading samples">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-20 rounded border border-tea-border bg-tea-surface/40 animate-pulse" />
          ))}
        </div>
      )}

      {isError && !isLoading && (
        <div role="status" className="rounded border border-tea-border bg-tea-surface p-6 text-center">
          <p className="text-ui-16 text-tea-text-sec">We couldn’t load your samples.</p>
          <Button variant="plain" type="button" className="btn-quiet tap-target" onClick={() => void refetch()}>Try again</Button>
        </div>
      )}

      {!isLoading && !isError && samples.length === 0 && (
        <div data-testid="samples-onward">
          <p className="text-ui-14 text-tea-text-sec">
            {scope.ready ? "Samples Teajia curates for you will appear here once they're sent."
              : 'Sample history is available when you have an active shop.'}
          </p>
          <WhatThereIs rooms={1} doors={tableDoors()} />
        </div>
      )}

      {!isLoading && !isError && samples.length > 0 && (
        <ul className="space-y-2">
          {samples.map(sample => (
            <li key={sample.id}>
              <article className="border-b border-tea-border py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to={`/s/${encodeURIComponent(sample.id)}`}
                        aria-label={`Open ${sample.tea_name} sample`}
                        className="tap-target inline-flex min-h-tap items-center text-ui-16 text-tea-text font-medium underline decoration-tea-border underline-offset-4 hover:decoration-tea-gold"
                      >
                        {sample.tea_name}
                      </Link>
                      <span className={`text-ui-12 ${statusTone(sample.status)}`}>
                        {statusLabel(sample.status)}
                      </span>
                    </div>
                    <p className="text-ui-12 text-tea-text-sec mt-1">{formatDate(sample.sent_at)}</p>
                    {sample.notes && (
                      <p className="text-ui-12 text-tea-text-sec mt-2 line-clamp-2">{sample.notes}</p>
                    )}
                    {statusLabel(sample.status) === 'Received' && (
                      <Link
                        to={`/s/${encodeURIComponent(sample.id)}?taste=1`}
                        aria-label={`Taste ${sample.tea_name} and add to Journal`}
                        className="tap-target mt-2 inline-flex min-h-tap items-center text-ui-12 text-tea-gold hover:text-tea-gold-lt"
                      >
                        Taste and add to Journal
                      </Link>
                    )}
                    {statusLabel(sample.status) === 'Tasted' && (
                      <Link
                        to={`/s/${encodeURIComponent(sample.id)}`}
                        aria-label={`View ${sample.tea_name} tasting`}
                        className="tap-target mt-2 inline-flex min-h-tap items-center text-ui-12 text-tea-text-sec hover:text-tea-text"
                      >
                        View tasting record
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Ask the shop for a sample in your own words, as a WhatsApp message (once on
 * Journey). Shown only when the shop has a WhatsApp number.
 */
function SampleRequest() {
  const number = useAppStore(state => (state.activeAccount as { whatsapp_number?: string } | null)?.whatsapp_number?.replace(/\D/g, '') ?? '');
  const [note, setNote] = useState('');
  if (!number) return null;
  const send = () => {
    const text = `Hi! I'd love to try a sample.\n\n${note.trim() ? `What I'm curious about: ${note.trim()}` : 'Could you suggest something for me?'}`;
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(text)}`, '_blank');
  };
  return (
    <section aria-labelledby="sample-request-heading" className="mt-10 rounded-md border border-tea-border bg-tea-surface p-5">
      <label id="sample-request-heading" htmlFor="sample-request-note" className="block text-ui-13 text-tea-text-sec mb-3">What are you curious to try?</label>
      <textarea
        id="sample-request-note"
        value={note}
        onChange={e => setNote(e.target.value)}
        placeholder="A tea type, region, or just a mood…"
        rows={2}
        className="w-full bg-tea-bg border border-tea-border rounded-md px-3 py-2 text-ui-14 text-tea-text placeholder:text-tea-text-dim resize-none focus:outline-none focus:border-tea-gold focus:ring-2 focus:ring-tea-gold/30 transition-colors"
      />
      <div className="mt-3 flex justify-end">
        <button type="button" onClick={send} className="btn-primary tap-target">Ask on WhatsApp</button>
      </div>
    </section>
  );
}

export default function SampleHistoryPage() {
  const navigate = useNavigate();
  const authed = hasToken();

  useEffect(() => {
    if (!authed) {
      navigate(`/signin?returnTo=${encodeURIComponent('/account/samples')}`, { replace: true });
    }
  }, [authed, navigate]);

  if (!authed) return null;

  return (
    <div className="page-column pb-nav-gap-lg animate-[fadeIn_0.5s_ease-out]">
      <PageTop back title="Your samples" line="Follow each sample from request to arrival, then continue into its tasting record." />

      <SampleHistorySection />
      <SampleRequest />
    </div>
  );
}
