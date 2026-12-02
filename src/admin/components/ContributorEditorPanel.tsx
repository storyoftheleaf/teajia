import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../lib/api';
import { familyApi } from '../../lib/familyApi';
import { FAMILY_PAGE_TIERS, FAMILY_PAGE_WORDS, type FamilyPageTier } from '../../lib/familyContract';
import { useAppStore } from '../../lib/store';
import {
  CONTRIBUTOR_LINK_PLATFORMS,
  type AdminContributor,
  type AdminContributorLink,
  type ContributorAccountRef,
  type ContributorGalleryImage,
  type ContributorLinkPlatform,
  type ContributorWrite,
} from '../../types';
import { ACTION, LABEL, LINE_SANS, Line, Prose, QUESTION, QUIET } from './contributorEditor/parts';
import { GALLERY_IMAGE_LIMIT } from './contributorEditor/GalleryPlace';
import { EditorRow, EditorSheet, type SheetId } from './contributorEditor/CardParts';
import { MISSING_BEGINNINGS, personPageParts, tidyLinks, type PersonValue } from './contributorEditor/PersonPage';
import { imagesFrom, personPhotoUploader, PhotoUploadContext } from './contributorEditor/photoUpload';

// The shop's contributor editor: the same card and rows a tea master sees on
// their own page (PersonPage), plus the two rows only the shop sees, Shops and
// Page settings, and the save, publish, review and delete controls. Style
// rules, and the list of what this screen deliberately does not use:
// docs/CONTRIBUTOR_EDITOR.md.

function linkValueLabel(platform: ContributorLinkPlatform): string {
  switch (platform) {
    case 'wechat': return 'WeChat ID';
    case 'instagram': return 'Instagram handle';
    case 'website': return 'Website URL';
    default: return 'Value';
  }
}


/** "Mei Lin" becomes "mei-lin": the page address offered while the name is typed. */
export function slugFromName(name: string): string {
  return name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

type Props = {
  contributor: AdminContributor | null;
  onClose: () => void;
  onSaved: () => void;
  /** The owner changed the person's word. The list behind the panel reads it again. */
  onWordChanged?: () => void;
};

const emptyWrite = (): ContributorWrite => ({
  id: '', display_name: '', business_name: '', chinese_name: '', role: '', pronouns: '', location_line: '', active_since: '',
  beginnings: '', now_text: '', now_stamp: '', now_updated_at: '', inspirations: '', closing: '', avatar_url: '', portrait_url: '',
  portrait_caption: '', portrait_focus: null, avatar_focus: null, voice_clip_url: '', voice_clip_caption: '', pouring_today_product_id: '', pouring_today_note: '',
  where_to_find_text: '', user_id: '', face_of_account_id: null, links: [], gallery_images: [],
});

function contributorWrite(contributor: AdminContributor): ContributorWrite {
  const result = emptyWrite();
  for (const key of Object.keys(result) as Array<keyof ContributorWrite>) {
    if (key in contributor) (result as Record<string, unknown>)[key] = contributor[key as keyof AdminContributor];
  }
  return result;
}

function liveContributor(contributor: AdminContributor): AdminContributor {
  return contributor.draft_diff?.live
    ? { ...contributor, ...contributor.draft_diff.live } as AdminContributor
    : contributor;
}

type EditableAssociation = {
  account_id: string;
  account_slug: string;
  account_name: string;
  public_role: string | null;
  is_host: boolean;
  display_order: number;
};

export function shouldPersistContributorAssociations(changed: boolean): boolean {
  return changed;
}

export function canEditContributorAssociation(accountId: string, activeAccountId: string | null, platformRole: string | null): boolean {
  return Boolean(platformRole || (activeAccountId && accountId === activeAccountId));
}

function editableAssociations(rows: ContributorAccountRef[] | undefined): EditableAssociation[] {
  return (rows ?? []).map((row, index) => ({
    account_id: row.account_id || row.account_slug || row.slug,
    account_slug: row.account_slug || row.slug,
    account_name: row.account_name || row.name,
    public_role: row.public_role ?? null,
    is_host: Boolean(row.is_host),
    display_order: Number.isInteger(row.display_order) ? row.display_order : index,
  })).sort((a, b) => a.display_order - b.display_order);
}

function reviewValue(value: unknown): string {
  if (value == null || value === '') return 'Not set';
  if (Array.isArray(value)) return value.length ? value.map(item => typeof item === 'string' ? item : JSON.stringify(item)).join(', ') : 'None';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

const FIELD_WORDS: Record<string, string> = {
  display_name: 'Name', chinese_name: 'Name in Chinese', role: 'What they do', location_line: 'Where they are',
  beginnings: 'How tea began', now_text: 'What they are working on now', closing: 'Last line', inspirations: 'Who taught them',
  portrait_url: 'Portrait', portrait_focus: 'Where the face is', avatar_url: 'Small photo', links: 'Ways to reach them',
};

function statusWord(contributor: AdminContributor | null): string {
  if (!contributor) return 'Not saved';
  if (contributor.has_pending_draft) return 'In review';
  return contributor.is_published === 1 ? 'Published' : 'Draft';
}

export const ContributorEditorPanel: React.FC<Props> = ({ contributor, onClose, onSaved, onWordChanged }) => {
  const memberships = useAppStore(state => state.memberships);
  const activeAccountId = useAppStore(state => state.activeAccountId);
  const platformRole = useAppStore(state => state.platformRole);
  const [persistedContributor, setPersistedContributor] = useState<AdminContributor | null>(contributor);
  const [form, setForm] = useState<ContributorWrite>(() => contributor ? contributorWrite(liveContributor(contributor)) : emptyWrite());
  const [slugTouched, setSlugTouched] = useState(Boolean(contributor));
  const [associations, setAssociations] = useState<EditableAssociation[]>(() => editableAssociations(contributor?.accounts));
  const [associationsLoaded, setAssociationsLoaded] = useState(() => !contributor || Array.isArray(contributor.accounts));
  const [associationsDirty, setAssociationsDirty] = useState(false);
  const [availableAccounts, setAvailableAccounts] = useState<Array<{ id: string; slug: string; name: string; account_kind?: 'platform' | 'location' | 'master' }>>(() => memberships.map(item => ({ id: item.account_id, slug: item.slug, name: item.account_name, account_kind: item.account_kind })));
  const [newAssociationId, setNewAssociationId] = useState('');
  const [contactId, setContactId] = useState(contributor?.contact_customer_id ?? '');
  const [customers, setCustomers] = useState<Array<{ id: string; name: string }>>([]);
  const [customersLoaded, setCustomersLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestingChanges, setRequestingChanges] = useState(false);
  const [reviewerNote, setReviewerNote] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pageTier, setPageTier] = useState<FamilyPageTier | null>(contributor?.page_tier ?? null);
  const [wordSaving, setWordSaving] = useState(false);
  // The owner's hand on the people list: a founding member, and a pin to the top of their group.
  const [listPlace, setListPlace] = useState({ founding: Number(contributor?.founding_member) === 1, pinned: Boolean(contributor?.list_pinned_at) });
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const sheetRef = useRef<SheetId | null>(null);
  const sheetOpener = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const takePortrait = useRef<((files: File[]) => void) | null>(null);
  const takeGallery = useRef<((files: File[]) => void) | null>(null);
  const isNew = !persistedContributor;
  const uploading = Object.values(busy).some(Boolean);

  // One part of the page open at a time. Focus goes to the sheet's close X
  // and comes back to the row that opened it.
  const openSheet = useCallback((id: SheetId, from?: HTMLElement | null) => {
    sheetOpener.current = from ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    sheetRef.current = id;
    setSheet(id);
    window.setTimeout(() => document.getElementById(`sheet-${id}-close`)?.focus(), 0);
  }, []);
  const closeSheet = useCallback(() => {
    sheetRef.current = null;
    setSheet(null);
    const opener = sheetOpener.current;
    window.setTimeout(() => opener?.focus(), 0);
  }, []);
  const closeSheetRef = useRef(closeSheet);
  closeSheetRef.current = closeSheet;

  useEffect(() => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    return () => returnFocusRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!persistedContributor) return;
    let cancelled = false;
    void api.people.getContributorAccounts(persistedContributor.id).then(result => {
      if (!cancelled) {
        setAssociations(editableAssociations(result.accounts));
        setAssociationsLoaded(true);
      }
    }).catch(() => {
      // Keep the contributor projection as a safe fallback while older workers roll out.
    });
    if (platformRole) {
      void api.platform.listAccounts().then(result => {
        if (!cancelled) setAvailableAccounts(result.accounts.map(item => ({ id: item.id, slug: item.slug, name: item.name, account_kind: item.account_kind ?? item.kind })));
      }).catch(() => {
        // Membership accounts remain available if platform discovery is unavailable.
      });
    }
    return () => { cancelled = true; };
  }, [persistedContributor?.id, platformRole]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && sheetRef.current) {
        event.preventDefault();
        closeSheetRef.current();
        return;
      }
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]), select:not([disabled]), summary, a[href], [tabindex]:not([tabindex="-1"])'))
        .filter(node => !node.closest('[inert]') && (node.offsetParent !== null || node === document.activeElement));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, saving]);

  const setField = (field: keyof ContributorWrite, value: any) => setForm(current => ({ ...current, [field]: value }));
  const setName = (name: string) => setForm(current => ({ ...current, display_name: name, ...(isNew && !slugTouched ? { id: slugFromName(name) } : {}) }));
  const markBusy = useCallback((key: string) => (value: boolean) => setBusy(current => current[key] === value ? current : { ...current, [key]: value }), []);
  // The small round photo follows the portrait unless someone once gave it a photo of its own.
  const setPortrait = useCallback((next: { url: string | null; focus: string | null }) => setForm(current => {
    const follows = !current.avatar_url || current.avatar_url === current.portrait_url;
    return { ...current, portrait_url: next.url ?? '', portrait_focus: next.focus, ...(follows ? { avatar_url: next.url ?? '', avatar_focus: next.focus } : {}) };
  }), []);
  const updateGallery = useCallback((change: (images: ContributorGalleryImage[]) => ContributorGalleryImage[]) => setForm(current => ({ ...current, gallery_images: change(current.gallery_images ?? []) })), []);

  const loadCustomers = async () => {
    if (customersLoaded) return;
    setCustomersLoaded(true);
    try {
      const result = await api.customers.list();
      setCustomers(Array.isArray(result) ? result : result?.customers ?? []);
    } catch { setCustomers([]); }
  };

  const validate = (publishing: boolean) => {
    if (uploading) return 'A photo is still arriving. Save once it has landed.';
    if (isNew && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.id?.trim() ?? '')) return 'The page address takes lowercase letters, numbers and hyphens.';
    if (!form.display_name?.trim()) return 'A name is needed before it can be saved.';
    if ((form.closing?.length ?? 0) > 200) return 'The closing line must be 200 characters or fewer.';
    for (const link of tidyLinks(form.links ?? [])) {
      if (!(CONTRIBUTOR_LINK_PLATFORMS as readonly string[]).includes(link.platform)) return 'Choose Website, Instagram, WeChat or Other for each way to reach you.';
      if (!link.value?.trim()) return `A way to reach you is missing its ${linkValueLabel(link.platform).toLowerCase()}.`;
      if (link.platform === 'website') {
        try { if (new URL(link.value).protocol !== 'https:') return 'A website address starts with https://'; }
        catch { return 'A website address starts with https://'; }
      }
      if (link.qr_image_url) {
        try { new URL(link.qr_image_url); } catch { return 'The QR image URL must be a valid URL.'; }
      }
    }
    if ((form.gallery_images?.length ?? 0) > GALLERY_IMAGE_LIMIT) return `The gallery holds at most ${GALLERY_IMAGE_LIMIT} photos.`;
    for (const image of form.gallery_images ?? []) {
      if (!image.image_url?.trim()) return 'Every gallery photo needs an image.';
      if ((image.caption?.length ?? 0) > 280) return 'A gallery caption must be 280 characters or fewer.';
    }
    if (publishing && !form.beginnings?.trim()) return MISSING_BEGINNINGS;
    return null;
  };

  const persist = async (publishing = false) => {
    const approvingPendingDraft = publishing && !isNew && persistedContributor?.has_pending_draft === true;
    const validation = approvingPendingDraft ? null : validate(publishing);
    if (validation) {
      setError(validation);
      // Take them to the part that is missing, rather than naming it and leaving them to find it.
      if (validation === MISSING_BEGINNINGS && sheetRef.current !== 'words') openSheet('words', null);
      return;
    }
    setSaving(true); setError(null);
    try {
      if (approvingPendingDraft) {
        await api.people.publishContributor(persistedContributor.id);
        onSaved();
        return;
      }
      // gallery_images is its own table, not a column on `contributors`, so
      // it is never part of this payload -- it saves through its own
      // endpoint below, the same reason associations save through theirs.
      const { face_of_account_id: _legacyHost, gallery_images: _gallery, ...rest } = form;
      const payload = { ...rest, links: tidyLinks(rest.links ?? []) };
      const result = isNew
        ? await api.people.createContributor(payload)
        : await api.people.updateContributor(persistedContributor.id, payload);
      if (isNew) setPersistedContributor(result.contributor);
      const id = result.contributor.id;
      if (contactId !== (contributor?.contact_customer_id ?? '')) await api.people.updateContributorContact(id, contactId || null);
      if (associationsLoaded && shouldPersistContributorAssociations(associationsDirty)) {
        const writableAssociations = associations.filter(association => canEditContributorAssociation(association.account_id, activeAccountId, platformRole));
        await api.people.updateContributorAccounts(id, writableAssociations.map((association, index) => ({
          account_id: association.account_id,
          public_role: association.public_role,
          is_host: association.is_host,
          display_order: index,
        })));
      }
      // Sent every save, empty array included: a full-array replace is
      // idempotent, and this is the only way an emptied gallery is ever
      // recorded as empty rather than left holding its last saved rows.
      await api.people.updateContributorGalleryImages(id, (form.gallery_images ?? []).map(image => ({
        id: image.id, image_url: image.image_url, caption: image.caption, focus: image.focus ?? null,
      })));
      if (publishing) await api.people.publishContributor(id);
      onSaved();
    } catch (caught: any) {
      setError(caught?.message || 'Could not save this contributor. Try again.');
    } finally { setSaving(false); }
  };

  const requestChanges = async () => {
    if (!persistedContributor || !reviewerNote.trim()) return;
    setSaving(true); setError(null);
    try {
      await api.people.requestContributorChanges(persistedContributor.id, reviewerNote.trim());
      onSaved();
    } catch (caught: any) {
      setError(caught?.message || 'Could not request profile changes.');
    } finally { setSaving(false); }
  };

  const addAssociation = () => {
    const account = availableAccounts.find(item => item.id === newAssociationId);
    if (!account || associations.some(item => item.account_id === account.id)) return;
    setAssociations(current => [...current, {
      account_id: account.id,
      account_slug: account.slug,
      account_name: account.name,
      public_role: 'Host',
      is_host: false,
      display_order: current.length,
    }]);
    setAssociationsDirty(true);
    setNewAssociationId('');
  };

  const updateAssociation = (id: string, patch: Partial<EditableAssociation>) => {
    setAssociations(current => current.map(item => item.account_id === id ? { ...item, ...patch } : item));
    setAssociationsDirty(true);
  };
  const moveAssociation = (index: number, nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= associations.length) return;
    const reordered = [...associations];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(nextIndex, 0, moved);
    setAssociations(reordered.map((item, position) => ({ ...item, display_order: position })));
    setAssociationsDirty(true);
  };

  const deleteForGood = async () => {
    if (!persistedContributor || saving) return;
    setSaving(true); setError(null);
    try { await api.people.deleteContributor(persistedContributor.id); onSaved(); }
    catch (caught: any) { setError(caught?.message || 'Could not delete this profile.'); setConfirmingDelete(false); }
    finally { setSaving(false); }
  };

  const chooseListPlace = async (change: { founding?: boolean; pinned?: boolean }) => {
    if (!persistedContributor || wordSaving) return;
    setWordSaving(true);
    setError(null);
    try {
      const saved = await familyApi.shop.setListPlace(persistedContributor.id, change);
      setListPlace({ founding: saved.founding, pinned: saved.pinned });
      onWordChanged?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That could not be changed. Try again.');
    } finally {
      setWordSaving(false);
    }
  };

  // The owner's word for this person. Only the word changes: the address and the page stay as they are.
  const chooseWord = async (tier: FamilyPageTier) => {
    if (!persistedContributor || wordSaving || tier === pageTier) return;
    setWordSaving(true);
    setError(null);
    try {
      await familyApi.shop.setPageTier(persistedContributor.id, tier);
      setPageTier(tier);
      onWordChanged?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The word could not be changed. Try again.');
    } finally {
      setWordSaving(false);
    }
  };

  const unpublish = async () => {
    if (!persistedContributor || saving) return;
    setSaving(true); setError(null);
    try { await api.people.unpublishContributor(persistedContributor.id); onSaved(); }
    catch (caught: any) { setError(caught?.message || 'Could not unpublish this contributor.'); }
    finally { setSaving(false); }
  };


  // A photo pasted anywhere that is not a text field goes where a photo is
  // wanted next: the portrait while there is none, the gallery after that.
  const onPanelPaste = (event: React.ClipboardEvent) => {
    if (event.defaultPrevented) return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const files = imagesFrom(event.clipboardData.items, true);
    if (!files.length) return;
    const take = form.portrait_url ? takeGallery.current : takePortrait.current;
    if (!take) return;
    event.preventDefault();
    take(files);
  };

  // Their portrait, face and gallery are kept under this person, not among the shop's product photos.
  const uploadPersonPhoto = useMemo(() => personPhotoUploader(persistedContributor?.id ?? null), [persistedContributor?.id]);
  const pending = persistedContributor?.has_pending_draft === true;
  const published = persistedContributor?.is_published === 1;
  const slug = persistedContributor?.id ?? form.id ?? '';
  const belongWords = associations.map(association => association.public_role ? `${association.account_name}, ${association.public_role.toLowerCase()}` : association.account_name);

  const person: PersonValue = {
    display_name: form.display_name ?? '',
    business_name: form.business_name ?? '',
    chinese_name: form.chinese_name ?? '',
    role: form.role ?? '',
    location_line: form.location_line ?? '',
    now_text: form.now_text ?? '',
    beginnings: form.beginnings ?? '',
    closing: form.closing ?? '',
    portrait_url: form.portrait_url ?? '',
    portrait_focus: form.portrait_focus ?? null,
    links: form.links ?? [],
    gallery_images: form.gallery_images ?? [],
  };
  const { card, sheets } = personPageParts({
    value: person,
    onChange: patch => {
      const { display_name, links: nextLinks, ...rest } = patch;
      if (display_name !== undefined) setName(display_name);
      setForm(current => ({ ...current, ...rest, ...(nextLinks ? { links: nextLinks as AdminContributorLink[] } : {}) }));
    },
    onPortrait: setPortrait,
    onGallery: updateGallery,
    markBusy,
    sheet,
    openSheet,
    closeSheet,
    takePortrait,
    takeGallery,
    afterName: isNew ? (
      <div>
        <label htmlFor="f-page-address" className={LABEL}>Page address</label>
        <div className="mt-1 flex min-w-0 items-baseline border-b border-tea-border focus-within:border-tea-gold">
          <span className="shrink-0 font-sans text-ui-14 text-tea-text-dim">teajia.com/people/</span>
          <input
            id="f-page-address"
            className="min-h-tap min-w-0 flex-1 border-0 bg-transparent px-0 py-2 font-sans text-ui-15 text-tea-text placeholder:text-tea-text-dim/60 focus:outline-none focus:ring-0"
            value={form.id ?? ''}
            placeholder="mei-lin"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={event => { setSlugTouched(true); setField('id', event.target.value.toLowerCase()); }}
          />
        </div>
        <p className="mt-1.5 font-sans text-ui-12 text-tea-text-dim">Follows the name. Fixed once saved.</p>
      </div>
    ) : null,
    extraRows: (
      <>
        <EditorRow id="belong" title="Shops" description={belongWords.length ? belongWords.join('; ') : 'The shops this person belongs to'} state={associations.length ? (associations.some(item => item.is_host) ? 'Hosts' : 'Linked') : 'Not yet'} onOpen={openSheet} />
        <EditorRow id="behind" title="Page settings" description={isNew ? 'Their sign-in and private contact' : 'Address, sign-in, take down or delete'} state="Only you see this" onOpen={openSheet} />
      </>
    ),
  });

  return (
    <PhotoUploadContext.Provider value={uploadPersonPhoto}>
      <div className="fixed inset-0 z-drawer bg-tea-bg/80" aria-hidden onClick={saving ? undefined : onClose} />
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? 'Create contributor' : 'Edit contributor'}
        onPaste={onPanelPaste}
        className="sidebar-inset fixed inset-0 z-modal flex flex-col bg-tea-bg"
      >
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-tea-border px-3 sm:px-6">
          <button ref={closeButtonRef} type="button" onClick={onClose} disabled={saving} aria-label="Close" className="tap-target rounded-md p-2 text-tea-text-sec hover:text-tea-text disabled:opacity-50"><X size={18} strokeWidth={1.5} /></button>
          <p className="min-w-0 truncate font-display text-ui-20 text-tea-text">{form.display_name?.trim() || (isNew ? 'A new person' : persistedContributor?.display_name)}</p>
          <div className="ml-auto flex shrink-0 items-center gap-5">
            {published && slug && (
              <span className="hidden sm:inline"><a href={`/people/${encodeURIComponent(slug)}`} target="_blank" rel="noreferrer" className="tap-target font-sans text-ui-12 text-tea-text-sec underline decoration-tea-border underline-offset-4 hover:text-tea-text">Open the page</a></span>
            )}
            <p className="font-sans text-ui-10 uppercase tracking-caps text-tea-text-sec">{statusWord(persistedContributor)}</p>
          </div>
        </header>

        <div className="relative flex-1 min-h-0">
          <div className="h-full overflow-y-auto" inert={sheet ? true : undefined}>
            <div className="mx-auto w-full max-w-[920px] px-6 pb-nav-gap-lg pt-8 sm:px-10 lg:pb-16 lg:pt-10">
              {pending && persistedContributor && (
                <div className="mb-10 border-l border-tea-gold/40 pl-5">
                  <p className="font-display text-ui-20 text-tea-text">Submitted changes awaiting review</p>
                  <p className="mt-1 max-w-[52ch] font-body text-ui-14 leading-relaxed text-tea-text-sec">{persistedContributor.display_name} sent changes to their page. Below is the page as it is now. Approving publishes this exact draft.</p>
                  {persistedContributor.draft_diff && (
                    <dl className="mt-4">
                      <div className="grid grid-cols-2 gap-4 border-b border-tea-border pb-2">
                        <dt className={LABEL}>Live profile</dt>
                        <dd className={LABEL}>Submitted draft</dd>
                      </div>
                      {persistedContributor.draft_diff.changed_fields.map(field => (
                        <div key={field} className="border-b border-tea-border py-3">
                          <p className="font-sans text-ui-12 text-tea-text-dim">{FIELD_WORDS[field] ?? field.replace(/_/g, ' ')}</p>
                          <div className="mt-1 grid grid-cols-2 gap-4 font-body text-ui-14 leading-relaxed">
                            <p className="break-words text-tea-text-sec">{reviewValue(persistedContributor.draft_diff?.live[field])}</p>
                            <p className="break-words text-tea-text">{reviewValue(persistedContributor.draft_diff?.pending[field])}</p>
                          </div>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              )}
              {card}
            </div>
          </div>

          {sheets}

          <EditorSheet id="belong" title="Shops" note="The shops this person belongs to. Their home shop holds their teas; others are places they guest or work with." open={sheet === 'belong'} onClose={closeSheet}>
            <div className="space-y-7">
              {associations.length > 0 && (
                <ul>
                  {associations.map((association, index) => {
                    const editable = canEditContributorAssociation(association.account_id, activeAccountId, platformRole);
                    return (
                      <li key={association.account_id} className="border-b border-tea-border py-4 first:pt-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <div className="min-w-0">
                            <p className="font-display text-ui-20 text-tea-text">{association.account_name}</p>
                            <p className="font-body text-ui-13 italic text-tea-text-sec">{availableAccounts.find(item => item.id === association.account_id)?.account_kind === 'master' ? 'Their home shop' : 'A place they guest or work with'}</p>
                          </div>
                          <div className="flex flex-wrap gap-x-5">
                            <button type="button" aria-label={`Move ${association.account_name} up`} disabled={!editable || index === 0} onClick={() => moveAssociation(index, index - 1)} className={QUIET}>Earlier</button>
                            <button type="button" aria-label={`Move ${association.account_name} down`} disabled={!editable || index === associations.length - 1} onClick={() => moveAssociation(index, index + 1)} className={QUIET}>Later</button>
                            <button type="button" aria-label={`Remove ${association.account_name}`} disabled={!editable} onClick={() => { setAssociations(current => current.filter(item => item.account_id !== association.account_id)); setAssociationsDirty(true); }} className={QUIET}>Remove</button>
                          </div>
                        </div>
                        <div className="mt-2 grid gap-x-8 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                          <Line id={`f-role-${association.account_id}`} label="Public role" disabled={!editable} value={association.public_role ?? ''} onChange={event => updateAssociation(association.account_id, { public_role: event.target.value || null })} placeholder="Host, guest, writer" />
                          <label className="tap-target flex min-h-tap cursor-pointer items-center gap-3 font-sans text-ui-13 text-tea-text-sec"><input type="checkbox" disabled={!editable} checked={association.is_host} onChange={event => updateAssociation(association.account_id, { is_host: event.target.checked })} className="h-4 w-4 accent-tea-gold" /> Host profile</label>
                        </div>
                        {!editable && <p className="mt-2 font-sans text-ui-12 text-tea-text-dim">Switch to this shop to change it.</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                <div className="min-w-0 flex-1">
                  <label htmlFor="f-add-account" className={LABEL}>Add a shop</label>
                  <select id="f-add-account" value={newAssociationId} onChange={event => setNewAssociationId(event.target.value)} className={`mt-1 ${LINE_SANS}`}>
                    <option value="">Choose a shop</option>
                    {availableAccounts.filter(item => canEditContributorAssociation(item.id, activeAccountId, platformRole) && !associations.some(association => association.account_id === item.id)).map(item => <option key={item.id} value={item.id}>{item.name}{item.account_kind === 'master' ? ', their home shop' : ''}</option>)}
                  </select>
                </div>
                <button type="button" onClick={addAssociation} disabled={!newAssociationId} className={ACTION}>Add</button>
              </div>
            </div>
          </EditorSheet>

          <EditorSheet id="behind" title="Page settings" note="Only you see this. Nothing here is printed on the page." open={sheet === 'behind'} onClose={closeSheet}>
            <div className="space-y-7">
              {!isNew && <p className="font-sans text-ui-13 text-tea-text-sec">teajia.com/people/<span className="text-tea-text">{slug}</span></p>}
              {!isNew && (
                <div data-testid="section-page-word">
                  <p className={LABEL}>On Teajia as</p>
                  <div role="radiogroup" aria-label="On Teajia as" className="mt-1 flex flex-wrap items-baseline gap-x-5">
                    {FAMILY_PAGE_TIERS.map(tier => {
                      const on = pageTier === tier;
                      return (
                        <label key={tier} className={`tap-target inline-flex min-h-tap cursor-pointer items-center border-b font-display text-ui-17 transition-colors ${on ? 'border-tea-gold text-tea-text' : 'border-transparent text-tea-text-sec hover:text-tea-text'}`}>
                          <input type="radio" className="sr-only" name="page-word" value={tier} checked={on} disabled={wordSaving} onChange={() => void chooseWord(tier)} />
                          {FAMILY_PAGE_WORDS[tier]}
                        </label>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 font-sans text-ui-12 leading-relaxed text-tea-text-dim">{pageTier === null ? 'Not chosen yet. This page keeps what it had: its own words, its approval step and its Pay.' : 'Changes the word on the page. The address and everything written stay. Pay shows for hosts only, and only family pages go live without your approval.'}</p>
                </div>
              )}
{!isNew && (
                <div data-testid="section-people-list">
                  <p className={LABEL}>On the people list</p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-5">
                    {([['founding', 'Founding member'], ['pinned', 'Pinned to the top']] as const).map(([key, says]) => {
                      const on = listPlace[key];
                      return (
                        <label key={key} className={`tap-target inline-flex min-h-tap cursor-pointer items-center border-b font-display text-ui-17 transition-colors ${on ? 'border-tea-gold text-tea-text' : 'border-transparent text-tea-text-sec hover:text-tea-text'}`}>
                          <input type="checkbox" className="sr-only" checked={on} disabled={wordSaving} onChange={() => void chooseListPlace({ [key]: !on })} data-testid={`people-list-${key}`} />
                          {says}
                        </label>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 font-sans text-ui-12 leading-relaxed text-tea-text-dim">A person shows on the list once they have a photograph: one on their page, or one they shared from a tasting. Nothing on the list says why anyone sits where they do.</p>
                </div>
              )}
              <Line label="Their sign-in" id="f-their-sign-in" value={form.user_id ?? ''} onChange={event => setField('user_id', event.target.value)} autoCapitalize="none" placeholder="The account that may edit this page" hint="With it they can change their own page. A family page takes their changes at once; any other page sends them to you to approve." />
              <div>
                <label htmlFor="f-private-contact" className={LABEL}>Private contact</label>
                <select id="f-private-contact" className={`mt-1 ${LINE_SANS}`} value={contactId} onFocus={loadCustomers} onChange={event => setContactId(event.target.value)}>
                  <option value="">No linked contact</option>
                  {contactId && !customers.some(customer => customer.id === contactId) && <option value={contactId}>{contributor?.contact_name || 'Linked contact'}</option>}
                  {customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                </select>
                <p className="mt-1.5 font-sans text-ui-12 leading-relaxed text-tea-text-dim">Who they are in your customer list.</p>
              </div>

              {!isNew && persistedContributor && (
                <div className="border-t border-tea-border pt-6" data-testid="section-delete">
                  {published && !pending && (
                    <div className="mb-6">
                      <button type="button" onClick={unpublish} disabled={saving} className={QUIET}>Unpublish</button>
                      <p className="mt-1 font-sans text-ui-12 text-tea-text-dim">Takes the page down. It stays here, unpublished.</p>
                    </div>
                  )}
                  {persistedContributor.is_published === 1 ? (
                    <p className="font-body text-ui-15 leading-relaxed text-tea-text-sec">Unpublish it first. A published page can only be taken down, not deleted.</p>
                  ) : confirmingDelete ? (
                    <div className="border-l-2 border-tea-error pl-4" role="alertdialog" aria-labelledby="delete-confirm-text">
                      <p id="delete-confirm-text" className="max-w-[52ch] font-body text-ui-15 leading-relaxed text-tea-text">
                        Delete {persistedContributor.display_name} for good? The page, its photos, links and drafts go with it, and it cannot be brought back.
                      </p>
                      <div className="mt-3 flex items-center justify-between gap-4">
                        <button type="button" onClick={() => setConfirmingDelete(false)} disabled={saving} className="tap-target min-h-tap font-sans text-ui-14 text-tea-text-sec hover:text-tea-text">Keep it</button>
                        <button type="button" onClick={deleteForGood} disabled={saving} className="tap-target inline-flex min-h-tap items-center border-b border-tea-error font-display text-ui-17 text-tea-error disabled:opacity-50">{saving ? 'Deleting…' : 'Delete for good'}</button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setConfirmingDelete(true)} className={`${QUIET} text-tea-error`}>Delete this profile</button>
                  )}
                </div>
              )}
            </div>
          </EditorSheet>
        </div>

        {error && <p role="alert" className="shrink-0 border-t border-tea-error/40 bg-tea-bg px-5 py-3 font-body text-ui-15 leading-relaxed text-tea-text sm:px-8">{error}</p>}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-tea-border bg-tea-bg px-5 pt-2 pb-nav-gap sm:px-8 lg:pb-2">
          <button type="button" onClick={onClose} disabled={saving} className="tap-target min-h-tap px-2 font-sans text-ui-14 text-tea-text-sec hover:text-tea-text disabled:opacity-50">Cancel</button>
          <div className="flex min-w-0 items-center justify-end gap-x-5">
            {uploading && <span className="hidden font-sans text-ui-12 text-tea-text-dim sm:inline" role="status">A photo is arriving</span>}
            {pending && <button type="button" onClick={() => setRequestingChanges(current => !current)} disabled={saving} className={QUIET}>Request changes</button>}
            {!pending && (isNew || !published) && <button type="button" onClick={() => persist(true)} disabled={saving || uploading} className={ACTION} aria-label="Publish contributor"><span className="sm:hidden">Publish</span><span className="hidden sm:inline">Publish contributor</span></button>}
            {pending && <button type="button" aria-label="Approve submitted changes" onClick={() => persist(true)} disabled={saving} className="btn-primary btn-primary-lg tap-target">{saving ? 'Approving…' : <><span className="sm:hidden">Approve</span><span className="hidden sm:inline">Approve submitted changes</span></>}</button>}
            {!pending && <button type="button" aria-label={isNew ? 'Save draft' : 'Save changes'} onClick={() => persist(false)} disabled={saving || uploading} className="btn-primary btn-primary-lg tap-target">{saving ? 'Saving…' : isNew ? 'Save draft' : <><span className="sm:hidden">Save</span><span className="hidden sm:inline">Save changes</span></>}</button>}
          </div>
        </footer>
        {requestingChanges && pending && (
          <div className="absolute inset-x-0 bottom-0 z-modal border-t border-tea-border bg-tea-elevated px-6 pt-5 pb-nav-gap sm:px-8 lg:pb-5">
            <Prose label="What should they change?" labelClassName={QUESTION} id="f-revise" autoFocus minRows={3} maxLength={800} value={reviewerNote} onChange={event => setReviewerNote(event.target.value)} />
            <div className="mt-3 flex justify-between gap-3">
              <button type="button" onClick={() => { setRequestingChanges(false); setReviewerNote(''); }} className="tap-target min-h-tap font-sans text-ui-14 text-tea-text-sec hover:text-tea-text">Cancel</button>
              <button type="button" onClick={requestChanges} disabled={saving || !reviewerNote.trim()} className="btn-primary btn-primary-lg tap-target">Send it back</button>
            </div>
          </div>
        )}
      </aside>
    </PhotoUploadContext.Provider>
  );
};
