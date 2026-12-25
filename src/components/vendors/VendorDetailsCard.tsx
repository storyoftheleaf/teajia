import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Check, Copy, ExternalLink, MapPin, Plus, X } from 'lucide-react';
import { Button } from '../shared/Button';
import { InlineField } from './InlineField';
import { VendorFace } from './VendorFace';
import { VendorFaceAdjustButton, VendorFacePhotoButton } from './VendorFacePhotoButton';
import { vendorFacePhoto } from './vendorFaces';
import { useVendorSave } from './useVendorSave';
import { contactHref, fullAddress, mapsHref, placeFromAddress } from './vendorLinks';
import type { ContactChannel, ContactEntry, Customer } from '../../admin/types';
// Fills the Wisdom data before this screen draws (wisdomData.ts).
import '../../wisdom/reference/wisdomDataEager';

/**
 * The top of a vendor's page: their face, and every detail Adrian keeps on
 * them, each one editable where it sits (tap, change, save).
 *
 * Contacts are the vendor's `contacts` list, the record every picker and the
 * invoice composer read. The old single email, phone and WhatsApp columns are
 * kept in step with the first contact of each kind.
 */

export type VendorRecord = Customer & { chinese_name?: string | null };

export const CONTACT_CHANNELS: Array<{ channel: ContactChannel; label: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'] }> = [
  { channel: 'wechat', label: 'WeChat' },
  { channel: 'whatsapp', label: 'WhatsApp', inputMode: 'tel' },
  { channel: 'phone', label: 'Phone', inputMode: 'tel' },
  { channel: 'email', label: 'Email', inputMode: 'email' },
  { channel: 'line', label: 'Line' },
  { channel: 'instagram', label: 'Instagram' },
  { channel: 'telegram', label: 'Telegram' },
  { channel: 'website', label: 'Website', inputMode: 'url' },
  { channel: 'other', label: 'Other' },
];
const channelLabel = (channel: string) => CONTACT_CHANNELS.find(c => c.channel === channel)?.label ?? channel;

/** The vendor's contacts, with the old flat columns folded in when the list has none of that kind. */
export function vendorContacts(vendor: Pick<Customer, 'contacts' | 'email' | 'phone' | 'whatsapp'>): ContactEntry[] {
  // Older rows were written as {type, value}; read them as {channel, handle} so they show.
  const list: ContactEntry[] = Array.isArray(vendor.contacts)
    ? (vendor.contacts as Array<ContactEntry & { type?: string; value?: string }>)
      .filter(c => c && typeof c === 'object')
      .map(c => ({ ...c, channel: (c.channel ?? c.type ?? 'other') as ContactChannel, handle: c.handle ?? c.value ?? '' }))
      .filter(c => c.handle)
    : [];
  const legacy: ContactEntry[] = [];
  const has = (channel: ContactChannel) => list.some(c => c.channel === channel);
  if (vendor.whatsapp && !has('whatsapp')) legacy.push({ channel: 'whatsapp', handle: vendor.whatsapp });
  if (vendor.phone && !has('phone')) legacy.push({ channel: 'phone', handle: vendor.phone });
  if (vendor.email && !has('email')) legacy.push({ channel: 'email', handle: vendor.email });
  return [...list, ...legacy];
}

/** The first way to reach a vendor, in CONTACT_CHANNELS order, as one line: a chat app is named, a number or address stands alone. */
export function firstContactLine(vendor: Pick<Customer, 'contacts' | 'email' | 'phone' | 'whatsapp'>): string {
  const rank = (channel: string) => { const at = CONTACT_CHANNELS.findIndex(c => c.channel === channel); return at < 0 ? CONTACT_CHANNELS.length : at; };
  const [first] = vendorContacts(vendor).filter(c => c.handle.trim()).sort((a, b) => rank(a.channel) - rank(b.channel));
  if (!first) return '';
  return first.channel === 'wechat' || first.channel === 'whatsapp' ? `${channelLabel(first.channel)} ${first.handle}` : first.handle;
}

/** The save for a new contacts list: the list itself, and the flat columns kept in step. */
export function contactsPatch(contacts: ContactEntry[]): Record<string, unknown> {
  const first = (channel: ContactChannel) => contacts.find(c => c.channel === channel)?.handle || null;
  return { contacts, email: first('email'), phone: first('phone'), whatsapp: first('whatsapp') };
}

/** Shop and place under the name. A shop recorded under the vendor's own name is not repeated. */
export function vendorSubtitle(vendor: Pick<Customer, 'name' | 'company' | 'city' | 'country'>): string {
  const same = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
  const shop = vendor.company && !same(vendor.company, vendor.name) ? vendor.company : null;
  return [shop, [vendor.city, vendor.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
}

export const VendorDetailsCard: React.FC<{ vendor: VendorRecord; vendorId: string }> = ({ vendor, vendorId }) => {
  const save = useVendorSave(vendorId);
  const contacts = vendorContacts(vendor);
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ['curate-vendor-profile', vendorId], queryFn: () => api.curateWorkspace.vendor(vendorId) });
  const vendorCode: string | null = profile.data?.vendor_code || null;
  // Every vendor has a V code (V1, V2 ...); a code typed here is shown instead.
  const shortCode: string | null = profile.data?.short_code || null;
  const shownCode = vendorCode || shortCode;
  const saveCode = async (value: string) => {
    await api.curateWorkspace.saveVendor(vendorId, { vendor_code: value.trim() || null });
    await queryClient.invalidateQueries({ queryKey: ['curate-vendor-profile', vendorId] });
  };
  const [adding, setAdding] = useState(false);
  const [newChannel, setNewChannel] = useState<ContactChannel>('wechat');
  const [newHandle, setNewHandle] = useState('');
  const [contactError, setContactError] = useState('');
  const [savingContact, setSavingContact] = useState(false);
  const [copied, setCopied] = useState<number | 'address' | null>(null);
  const address = fullAddress(vendor);
  const copyText = async (key: number | 'address', text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(c => c === key ? null : c), 1500); }
    catch { setContactError("Couldn't copy. Press and hold it to copy."); }
  };

  const saveContacts = async (next: ContactEntry[]) => save(contactsPatch(next));
  const addContact = async () => {
    const handle = newHandle.trim();
    if (!handle) { setContactError('Type the handle or number first.'); return; }
    setSavingContact(true);
    setContactError('');
    try {
      await saveContacts([...contacts, { channel: newChannel, handle }]);
      setNewHandle('');
      setAdding(false);
    } catch {
      setContactError("That didn't save. Try again.");
    } finally {
      setSavingContact(false);
    }
  };
  const removeContact = async (index: number) => {
    setContactError('');
    try { await saveContacts(contacts.filter((_, i) => i !== index)); }
    catch { setContactError("That didn't save. Try again."); }
  };

  return (
    <section className="bg-tea-surface border border-tea-border rounded-xl p-4 sm:p-5 space-y-5" data-testid="vendor-details">
      <div className="flex items-start gap-4">
        <div className="w-24 sm:w-28 shrink-0">
          <VendorFace name={vendor.name} photo={vendorFacePhoto(vendor)} shape="tile" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <h2 className="h3 break-words">{vendor.name}</h2>
          {shownCode && <p className="text-ui-10 text-tea-text-sec" data-testid="vendor-code">Code {shownCode}{vendorCode && shortCode && vendorCode.toUpperCase() !== shortCode.toUpperCase() ? ` · ${shortCode}` : ''}</p>}
          {vendorSubtitle(vendor) && (
            <p className="text-ui-13 text-tea-text-sec break-words">{vendorSubtitle(vendor)}</p>
          )}
          <div className="flex flex-wrap items-start gap-2">
            <VendorFacePhotoButton vendorId={vendorId} vendorName={vendor.name} hasFace={!!vendor.face_photo} />
            {vendorFacePhoto(vendor) && <VendorFaceAdjustButton vendorId={vendorId} vendorName={vendor.name} photo={vendorFacePhoto(vendor)!} look="inline" />}
          </div>
        </div>
      </div>

      <div>
        <h3 className="type-label text-tea-text-sec mb-1">Details</h3>
        <div className="divide-y divide-tea-border">
          <InlineField label="Name" required value={vendor.name}
            onSave={name => save({ name, expected_old_name: vendor.name })} />
          <InlineField label="Chinese name" value={vendor.chinese_name} onSave={v => save({ chinese_name: v || null })} />
          <InlineField label="Shop" value={vendor.company} onSave={v => save({ company: v || null })} />
          {profile.isSuccess && <InlineField label="Vendor code" value={vendorCode} onSave={saveCode} />}
          <div>
            {/* One line: paste the whole address as Google Maps or the vendor writes it. It gets the full width;
                the map and copy taps sit underneath, under the address itself. */}
            {/* The city and country come from the address itself, so there is one thing to keep right. */}
            <InlineField label="Address" value={address} placeholder="Paste the whole address"
              onSave={v => save(v ? { address: v, ...(placeFromAddress(v) ?? {}) } : { address: null, city: null, country: null })} />
            {address && <div className="-mt-1 pb-2 ml-[6.75rem] flex flex-wrap gap-2">
              <a href={mapsHref(address)!} target="_blank" rel="noreferrer" aria-label={`Open ${address} in Google Maps`}
                className="btn-quiet btn-sm inline-flex items-center gap-1.5">
                <MapPin size={14} strokeWidth={1.5} aria-hidden="true" /><span>Map</span>
              </a>
              <Button type="button" variant="quiet" size="sm" onClick={() => void copyText('address', address)}
                aria-label={copied === 'address' ? 'Copied the address' : 'Copy the address'}
                icon={copied === 'address' ? <Check size={14} strokeWidth={1.5} aria-hidden="true" /> : <Copy size={14} strokeWidth={1.5} aria-hidden="true" />}>
                {copied === 'address' ? 'Copied' : 'Copy'}
              </Button>
            </div>}
          </div>
        </div>
      </div>

      <div>
        <h3 className="type-label text-tea-text-sec mb-1">Contacts</h3>
        <ul className="divide-y divide-tea-border">
          {contacts.map((contact, index) => {
            const meta = CONTACT_CHANNELS.find(c => c.channel === contact.channel);
            return (
              <li key={`${contact.channel}:${index}`} className="flex items-start gap-1">
                <div className="min-w-0 flex-1">
                  <InlineField
                    label={contact.label ? `${channelLabel(contact.channel)} (${contact.label})` : channelLabel(contact.channel)}
                    value={contact.handle}
                    required
                    inputMode={meta?.inputMode}
                    onSave={handle => saveContacts(contacts.map((c, i) => i === index ? { ...c, handle } : c))}
                  />
                </div>
                {(() => {
                  // One tap reaches them: open the chat, call or mail where the channel has a link, copy where it has none (WeChat, Line).
                  const href = contactHref(contact.channel, contact.handle);
                  const name = channelLabel(contact.channel);
                  return href ? (
                    <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer"
                      aria-label={`Open ${name} ${contact.handle}`}
                      className="btn-icon tap-target mt-1 shrink-0 inline-flex items-center justify-center">
                      <ExternalLink size={14} strokeWidth={1.5} aria-hidden="true" />
                    </a>
                  ) : (
                    <Button type="button" variant="icon" onClick={() => void copyText(index, contact.handle)}
                      aria-label={copied === index ? `Copied ${contact.handle}` : `Copy ${name} ${contact.handle}`}
                      className="tap-target mt-1 shrink-0"
                      icon={copied === index ? <Check size={14} strokeWidth={1.5} aria-hidden="true" /> : <Copy size={14} strokeWidth={1.5} aria-hidden="true" />} />
                  );
                })()}
                <Button
                  type="button"
                  variant="icon"
                  onClick={() => void removeContact(index)}
                  aria-label={`Remove ${channelLabel(contact.channel)} ${contact.handle}`}
                  className="tap-target mt-1 shrink-0"
                  icon={<X size={14} strokeWidth={1.5} aria-hidden="true" />}
                />
              </li>
            );
          })}
        </ul>
        {contacts.length === 0 && !adding && <p className="py-2 text-ui-13 text-tea-text-sec">No contacts yet.</p>}
        {adding ? (
          <div className="pt-3 space-y-2">
            <div className="flex flex-wrap gap-2">
              <select
                value={newChannel}
                onChange={e => setNewChannel(e.target.value as ContactChannel)}
                aria-label="Contact type"
                className="input-field min-h-tap px-3 py-2 text-ui-16"
              >
                {CONTACT_CHANNELS.map(c => <option key={c.channel} value={c.channel}>{c.label}</option>)}
              </select>
              <input
                value={newHandle}
                onChange={e => setNewHandle(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') { e.preventDefault(); void addContact(); }
                  if (e.key === 'Escape') { setAdding(false); setNewHandle(''); }
                }}
                aria-label="Handle or number"
                placeholder="Handle or number"
                inputMode={CONTACT_CHANNELS.find(c => c.channel === newChannel)?.inputMode}
                autoComplete="off"
                autoFocus
                className="input-field min-h-tap min-w-0 flex-1 basis-48 px-3 py-2 text-ui-16"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="quiet" size="sm" onClick={() => { setAdding(false); setNewHandle(''); setContactError(''); }}>Cancel</Button>
              <Button type="button" variant="primary" size="sm" loading={savingContact} onClick={() => void addContact()}>Add</Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="quiet" size="sm" className="mt-2" icon={<Plus size={14} strokeWidth={1.5} aria-hidden="true" />} onClick={() => setAdding(true)}>
            Add contact
          </Button>
        )}
        {contactError && <p role="alert" className="mt-1 text-ui-12 text-tea-error">{contactError}</p>}
      </div>
    </section>
  );
};
