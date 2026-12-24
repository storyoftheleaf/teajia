// /thanks/:code: the thank-you for a whole table, for anyone the host sent the
// link to, with no account (worker/src/tableThanks.ts). Opens only while the
// host's yes stands.
import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { LoadFailed } from '../components/shared/LoadFailed';
import { PageOutline } from '../components/shared/SectionSkeleton';
import type { AddToCart } from '../components/thanks/ThanksTeaPath';
import { ThanksView } from '../components/thanks/ThanksView';
import { TYPOGRAPHY_CLASSES as T } from '../designTokens';
import { useHeldTitle } from '../hooks/useHeldTitle';
import { MY_SEATS_KEY } from '../lib/mySeatsTypes';
import { useAppStore } from '../lib/store';
import { readThanksPage, thanksGuestApi, type ThanksGuestState } from '../lib/tableThanks';

export default function TableThanksPage({ onAddToCart }: { onAddToCart?: AddToCart }) {
  useHeldTitle('Thank you · Teajia');
  const { code = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const userId = useAppStore(state => state.activeUserId);
  const page = useQuery({ queryKey: ['table-thanks', code], queryFn: () => readThanksPage(code), retry: 1, staleTime: 60_000 });
  const guestKey = ['table-thanks-guest', code, userId];
  const guest = useQuery({ queryKey: guestKey, queryFn: () => thanksGuestApi.read(code), enabled: Boolean(page.data), retry: false, staleTime: 60_000 });
  const onGuest = (state: ThanksGuestState) => client.setQueryData(guestKey, state);
  const keep = useMutation({
    mutationFn: () => thanksGuestApi.save(code, { keep: true }),
    retry: false,
    onSuccess: state => { onGuest(state); void client.invalidateQueries({ queryKey: MY_SEATS_KEY }); },
  });

  // Back from making the account: they asked to keep it before they left, so it is kept.
  const asked = useRef(false);
  const returning = params.get('keep') === '1';
  useEffect(() => {
    if (!returning || !userId || !page.data || asked.current) return;
    asked.current = true;
    keep.mutate();
    setParams(current => { const next = new URLSearchParams(current); next.delete('keep'); return next; }, { replace: true });
  }, [returning, userId, page.data, keep, setParams]);

  if (page.isPending) return <PageOutline />;
  if (page.isError) return <div className="page-column py-10"><LoadFailed sentence="Could not open the page just now." onRetry={() => void page.refetch()} /></div>;
  if (!page.data) {
    return (
      <div className="page-column py-10">
        <h1 className={T.h1}>This page is not open</h1>
        <p className={`${T.body} mt-3`}>Ask your host to send the link again.</p>
        <Link to="/tea-table" className="btn-secondary tap-target mt-6">See the Tea table</Link>
      </div>
    );
  }
  return (
    <ThanksView page={page.data} onAddToCart={onAddToCart} actions={{
      code, guest: guest.data, signedIn: Boolean(userId), onGuest, onKeep: () => keep.mutate(), keeping: keep.isPending, keepFailed: keep.isError,
    }} />
  );
}
