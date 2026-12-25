import { PageTop } from '../../components/shared/PageTop';
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Link2, Loader2, RefreshCw, UserRoundCheck, Wand2 } from 'lucide-react';
import { api } from '../../lib/api';
import { CONTACT_RELATIONSHIP_TAXONOMY } from '../../lib/contactTaxonomy';
import { ContactRelationshipKind, Customer } from '../types';
import { useToast } from './Toast';

type AuditSuggestion = {
  id: string;
  action: 'add_relationship' | 'link_contributor';
  kind?: ContactRelationshipKind;
  customer_id?: string;
  customer_name?: string;
  contributor_id?: string;
  contributor_name?: string;
  reason: string;
  source_entity_type: string;
  source_entity_id: string;
  confidence: 'high' | 'medium';
};

type AdminContributor = {
  id: string;
  display_name: string;
  chinese_name?: string | null;
  role?: string | null;
  is_published?: number;
  contact_customer_id?: string | null;
  contact_name?: string | null;
};

const relationLabel = (kind?: ContactRelationshipKind) =>
  kind ? CONTACT_RELATIONSHIP_TAXONOMY[kind]?.shortLabel ?? kind : 'Link';

const PeopleAuditView: React.FC = () => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [savingContributorId, setSavingContributorId] = useState<string | null>(null);

  const auditQuery = useQuery({
    queryKey: ['people-relationship-audit'],
    queryFn: () => api.people.getRelationshipAudit(),
    staleTime: 1000 * 60,
  });

  const contributorsQuery = useQuery({
    queryKey: ['admin-contributors'],
    queryFn: () => api.people.listAdminContributors(),
    staleTime: 1000 * 60 * 3,
  });

  const customersQuery = useQuery({
    queryKey: ['customers', 'people-audit-options'],
    queryFn: () => api.customers.list(),
    staleTime: 1000 * 60 * 3,
  });

  const suggestions: AuditSuggestion[] = auditQuery.data?.suggestions ?? [];
  const relationshipSuggestions = suggestions.filter(s => s.action === 'add_relationship');
  const contributorLinkSuggestions = suggestions.filter(s => s.action === 'link_contributor');
  const contributors: AdminContributor[] = contributorsQuery.data?.contributors ?? [];
  const customers: Customer[] = customersQuery.data ?? [];

  const customerOptions = useMemo(
    () => customers.slice().sort((a, b) => a.name.localeCompare(b.name)),
    [customers],
  );

  const applyMutation = useMutation({
    mutationFn: () => api.people.applyRelationshipAudit(),
    onSuccess: async (result: any) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['people-relationship-audit'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-contributors'] }),
        queryClient.invalidateQueries({ queryKey: ['customers'] }),
      ]);
      showToast(
        `Applied ${result.relationships_added ?? 0} relationship update${(result.relationships_added ?? 0) === 1 ? '' : 's'}.`,
        'success',
      );
    },
    onError: () => showToast('The suggestions were not applied. Try again.', 'error'),
  });

  const handleContributorContactChange = async (contributorId: string, customerId: string) => {
    setSavingContributorId(contributorId);
    try {
      await api.people.updateContributorContact(contributorId, customerId || null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-contributors'] }),
        queryClient.invalidateQueries({ queryKey: ['people-relationship-audit'] }),
        queryClient.invalidateQueries({ queryKey: ['customers'] }),
      ]);
      showToast(customerId ? 'Contributor linked to contact.' : 'Contributor contact link cleared.', 'success');
    } catch {
      showToast('Could not update contributor contact link.', 'error');
    } finally {
      setSavingContributorId(null);
    }
  };

  if (auditQuery.isLoading || contributorsQuery.isLoading || customersQuery.isLoading) {
    return (
      <div className="h-full flex items-center justify-center bg-tea-bg">
        <Loader2 size={22} className="animate-spin text-tea-text-sec" />
      </div>
    );
  }

  return (
    <div className="min-h-full bg-tea-bg pb-nav-gap">
      <div className="max-w-6xl mx-auto px-4 md:px-6 lg:px-10 space-y-6">
        <PageTop
          room
          title="Check your people"
          line="Someone who has bought from you, supplied a tea or sat at your table but is not marked that way, or a host whose page is not joined to a contact, shows up here. Apply suggestions adds the marks and joins them."
          aside={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => auditQuery.refetch()}
              className="btn-secondary"
            >
              <RefreshCw size={14} />
              Refresh
            </button>
            <button
              onClick={() => applyMutation.mutate()}
              disabled={suggestions.length === 0 || applyMutation.isPending}
              className="btn-primary"
            >
              {applyMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
              Apply suggestions
            </button>
          </div>
          }
        />

        <div className="room-group flex flex-wrap gap-x-12 gap-y-4 !pt-4">
          <div>
            <p className="text-ui-10 uppercase tracking-[0.14em] text-tea-text-sec">To mark</p>
            <p className="mt-1 font-display text-ui-28 lining-nums text-tea-text">{relationshipSuggestions.length}</p>
          </div>
          <div>
            <p className="text-ui-10 uppercase tracking-[0.14em] text-tea-text-sec">To join</p>
            <p className="mt-1 font-display text-ui-28 lining-nums text-tea-text">{contributorLinkSuggestions.length}</p>
          </div>
          <div>
            <p className="text-ui-10 uppercase tracking-[0.14em] text-tea-text-sec">Hosts</p>
            <p className="mt-1 font-display text-ui-28 lining-nums text-tea-text">{contributors.length}</p>
          </div>
        </div>

        <section className="room-list !border-b-0">
          <div className="py-3 border-b border-tea-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-tea-gold" />
              <h2 className="font-serif text-tea-text">People to mark</h2>
            </div>
            <span className="text-ui-10 uppercase tracking-[0.14em] text-tea-text-sec">{relationshipSuggestions.length}</span>
          </div>
          {relationshipSuggestions.length === 0 ? (
            <div className="py-5 text-sm text-tea-text-sec">Everyone is marked. Nothing to do here.</div>
          ) : (
            <div className="divide-y divide-tea-border">
              {relationshipSuggestions.map(suggestion => (
                <div key={suggestion.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-tea-text">{suggestion.customer_name}</span>
                      <span className="text-ui-10 uppercase tracking-[0.12em] bg-tea-elevated text-tea-text-sec px-2 py-1 rounded-full">
                        {relationLabel(suggestion.kind)}
                      </span>
                    </div>
                    <p className="text-ui-11 text-tea-text-sec mt-1 leading-relaxed">{suggestion.reason}</p>
                  </div>
                  <span className="text-ui-10 uppercase tracking-[0.12em] text-tea-text-sec shrink-0">
                    {suggestion.source_entity_type}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="room-list !border-b-0">
          <div className="py-3 border-b border-tea-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Link2 size={16} className="text-tea-gold" />
              <h2 className="font-serif text-tea-text">Hosts and their contacts</h2>
            </div>
            <span className="text-ui-10 uppercase tracking-[0.14em] text-tea-text-sec">{contributors.length}</span>
          </div>
          {contributors.length === 0 ? (
            <div className="py-5 text-sm text-tea-text-sec">No hosts yet.</div>
          ) : (
            <div className="divide-y divide-tea-border">
              {contributors.map(contributor => (
                <div key={contributor.id} className="py-3 grid grid-cols-1 md:grid-cols-[1fr_320px] gap-3 md:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-tea-text">{contributor.display_name}</span>
                      {contributor.role && (
                        <span className="text-ui-10 uppercase tracking-[0.12em] text-tea-text-sec">{contributor.role}</span>
                      )}
                    </div>
                    <p className="text-ui-11 text-tea-text-sec mt-1">
                      {contributor.contact_name ? `Linked to ${contributor.contact_name}` : 'No private contact link yet'}
                    </p>
                  </div>
                  <div className="flex min-w-0 items-center gap-2">
                    <UserRoundCheck size={14} className="text-tea-text-sec shrink-0" />
                    <select
                      aria-label={`Linked contact for ${contributor.display_name}`}
                      value={contributor.contact_customer_id ?? ''}
                      onChange={e => handleContributorContactChange(contributor.id, e.target.value)}
                      disabled={savingContributorId === contributor.id}
                      className="w-full min-w-0 min-h-control bg-transparent border border-tea-border px-3 text-sm text-tea-text focus:outline-none focus:border-tea-gold/50"
                    >
                      <option value="">No linked contact</option>
                      {customerOptions.map(customer => (
                        <option key={customer.id} value={customer.id}>{customer.name}</option>
                      ))}
                    </select>
                    {savingContributorId === contributor.id && <Loader2 size={14} className="animate-spin text-tea-text-sec shrink-0" />}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default PeopleAuditView;
