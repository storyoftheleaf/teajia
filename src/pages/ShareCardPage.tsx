/**
 * ShareCardPage, public invite link landing
 * Route: /share/:token
 *
 * Anyone with the link can view the shared capture card metadata.
 * Authenticated users can save their own received tea card.
 * Unauthenticated users are nudged to sign up.
 */

import { couldNotLoad } from '../lib/keepTrying';
import { LoadFailed } from '../components/shared/LoadFailed';
import React, { useState } from 'react';
import { useParams, useNavigate, Link, useLocation } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Check, Leaf } from 'lucide-react';
import { api, hasToken, isTokenScopedToAccount } from '../lib/api';
import { useAppStore } from '../lib/store';

const ShareCardPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const [saved, setSaved] = useState<{ accountId: string; userId: string; id: string } | null>(null);
  const claimed = saved?.accountId === accountId && saved?.userId === userId ? saved : null;

  const { data: invite, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['compass-invite', token],
    queryFn: () => api.compass.getInvite(token!),
    // Offline is a failed read with Try again, never a paused one that reads as not found.
    networkMode: 'always',
    enabled: !!token,
    retry: false,
  });

  const claimMutation = useMutation({
    mutationFn: async () => {
      if (!accountId || !userId) throw new Error('Choose your account before saving this card.');
      const result = await api.compass.claimInvite(token!, { accountId, userId });
      return { accountId, userId, id: result.receipt_id as string };
    },
    onSuccess: result => {
      if (isTokenScopedToAccount(result.accountId, result.userId)) setSaved(result);
    },
  });

  if (isLoading) {
    return (
      <div className="page-bleed min-h-screen bg-tea-bg flex items-center justify-center">
        <div className="text-center animate-pulse">
          <div className="w-12 h-12 rounded-full bg-tea-gold/10 mx-auto mb-4" />
          <div className="h-3 w-32 bg-tea-text-sec/10 rounded-md mx-auto" />
        </div>
      </div>
    );
  }

  if (isError && !invite && couldNotLoad(error)) {
    return (
      <div className="page-bleed min-h-screen bg-tea-bg flex items-center justify-center px-6">
        <LoadFailed centred sentence="Could not open this card just now." onRetry={() => void refetch()} />
      </div>
    );
  }

  // A missed check on a weak connection keeps the card already on screen.
  if (!invite || (isError && !couldNotLoad(error))) {
    return (
      <div className="page-bleed min-h-screen bg-tea-bg flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <h1 className="font-serif text-2xl text-tea-text mb-3">Link not found</h1>
          <p className="text-sm text-tea-text-sec mb-6">
            This shared card is no longer available.
          </p>
          <Link
            to="/"
            className="text-xs uppercase tracking-[0.2em] text-tea-gold hover:text-tea-text transition-colors"
          >
            Visit Teajia
          </Link>
        </div>
      </div>
    );
  }

  const meta = invite.shared_metadata || {};

  if (claimed) {
    return (
      <div className="page-bleed min-h-screen bg-tea-bg flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <div className="w-14 h-14 rounded-full bg-tea-gold/10 flex items-center justify-center mx-auto mb-5">
            <Check size={22} className="text-tea-gold" strokeWidth={1.5} />
          </div>
          <h1 className="font-serif text-2xl text-tea-text mb-3">Card saved</h1>
          <p className="text-sm text-tea-text-sec mb-6">
            {meta.name || 'This tea'} is saved to your received cards.
          </p>
          <button
            type="button"
            onClick={() => navigate(`/account/collection?card=${encodeURIComponent(claimed!.id)}`)}
            className="text-xs uppercase tracking-[0.2em] text-tea-gold hover:text-tea-text transition-colors"
          >
            Open saved card
          </button>
        </div>
      </div>
    );
  }
  const photo = meta.photo as string | undefined;
  const fromName = invite.source_user_name || invite.source_account_name || 'A taster';
  const returnPath = encodeURIComponent(`${location.pathname}${location.search}`);

  const metaFields: { label: string; value: string | number | undefined }[] = [
    { label: 'Type', value: meta.type },
    { label: 'Form', value: meta.form },
    { label: 'Year', value: meta.year },
    { label: 'Season', value: meta.season },
    { label: 'Region', value: meta.originRegion },
    { label: 'Category', value: meta.teawareCategory },
    { label: 'Material', value: meta.material },
    { label: 'Capacity', value: meta.capacityMl ? `${meta.capacityMl} ml` : undefined },
  ].filter((f) => f.value != null && f.value !== '');

  const isLoggedIn = hasToken();

  return (
    <div className="page-bleed min-h-screen bg-tea-bg">
      <div className="max-w-md mx-auto px-6 py-12 pb-12">

        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-3">
            <Leaf size={14} className="text-tea-gold" strokeWidth={1.5} />
            <span className="text-xs uppercase tracking-[0.3em] text-tea-text-sec">Tea record</span>
          </div>
          <p className="text-sm text-tea-text-sec mb-1">
            <span className="text-tea-text font-medium">{fromName}</span> is sharing a tea record with you
          </p>
          <p className="text-xs text-tea-text-dim mt-1">Keep your own copy of this tea card</p>
        </div>

        {/* Card */}
        <div className="bg-tea-surface rounded-xl overflow-hidden border border-tea-border mb-6">
          {photo && (
            <img
              src={photo}
              alt={meta.name || 'Tea'}
              className="w-full aspect-[4/3] object-cover"
            />
          )}
          <div className="p-4 space-y-3">
            <div>
              <h1 className="font-serif text-xl text-tea-text leading-snug">
                {meta.name || 'Untitled'}
              </h1>
              {meta.chineseName && (
                <p className="text-tea-text-sec text-base mt-0.5">{meta.chineseName}</p>
              )}
            </div>

            {metaFields.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {metaFields.map((f) => (
                  <span key={f.label} className="pill text-ui-11">
                    {f.value}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* CTA */}
        {isLoggedIn ? (
          <div className="space-y-3">
            <button
              type="button"
              disabled={claimMutation.isPending}
              onClick={() => claimMutation.mutate()}
              className="btn-primary btn-primary-lg w-full flex"
            >
              {claimMutation.isPending ? (
                <span className="inline-block w-4 h-4 border-2 border-tea-bg/30 border-t-tea-bg rounded-full animate-spin" />
              ) : (
                'Save card'
              )}
            </button>
            {claimMutation.isError && (
              <p className="text-xs text-tea-error text-center">
                {(claimMutation.error as Error)?.message || 'Could not save. Please try again.'}
              </p>
            )}
          </div>
        ) : (
          <div className="text-center space-y-4">
            <p className="text-sm text-tea-text-sec">
              Sign in to keep this tea card in your account.
            </p>
            <Link
              to={`/signin?returnTo=${returnPath}`}
              className="btn-primary btn-primary-lg block w-full"
            >
              Sign in to save
            </Link>
            <p className="text-xs text-tea-text-dim">
              New to Teajia?{' '}
              <Link to={`/signup?returnTo=${returnPath}`} className="text-tea-gold hover:underline">
                Create a free account
              </Link>
            </p>
          </div>
        )}

        {/* Footer */}
        <div className="text-center pt-10">
          <Link
            to="/"
            className="text-xs uppercase tracking-[0.3em] text-tea-text-dim hover:text-tea-text-sec transition-colors"
          >
            Teajia
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ShareCardPage;
