// Writing to one person about teas: some to recommend, or one to send as a
// sample. The teas are chosen on the shared list first; the message is then
// read, given a personal note, and copied or opened in WhatsApp.
import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { Button } from '../../components/shared/Button';
import { Modal } from '../../components/shared/Modal';
import { usePickStep } from '../../components/shared/TeaPickDialog';
import { pickType, type PickTea } from '../../components/shared/teaPick';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import { useProducts } from '../hooks/useAdminData';
import type { Customer, Product } from '../types';
import { StockPickDialog } from './StockPickDialog';

type About = 'recommend' | 'sample';

// A sample may be offered of any tea on sale; only teas in stock are recommended.
const toSample = (product: Product) => product.status === 'Active' && product.type !== 'Teaware';
const toRecommend = (product: Product) => toSample(product) && product.stockGrams > 0;

/** The message as it goes out; empty until a tea is chosen. */
export function teaMessage(about: About, firstName: string, teas: Product[], note: string, lastEventTitle?: string): string {
  if (!teas.length) return '';
  const nameOf = (tea: Product) => tea.givenName || tea.productName;
  const kindOf = (tea: Product) => [tea.type, tea.originRegion].filter(Boolean).join(', ');
  const own = note.trim() ? [note.trim(), ''] : [];
  if (about === 'sample') return [
    `Hi ${firstName}!`, '',
    `I have a sample of ${nameOf(teas[0])} I'd love to send you: ${kindOf(teas[0])}.`, '',
    ...own,
    `Would you be interested? Just let me know and I'll get it sorted.`,
  ].join('\n');
  return [
    `Hi ${firstName}! 🍵`, '',
    lastEventTitle ? `Following our session at ${lastEventTitle}, I thought of a few teas you'd enjoy:` : `I've been thinking about teas I'd love for you to try:`, '',
    ...teas.flatMap(tea => [
      `• ${nameOf(tea)}${kindOf(tea) ? ` · ${kindOf(tea)}` : ''}`,
      ...(tea.tastingNotes?.length ? [`  ${tea.tastingNotes.slice(0, 2).join(', ')}`] : []),
    ]), '',
    ...own,
    `Interested in any of these? I can arrange a sample or put together an order.`,
  ].join('\n');
}

export const TeaMessageModal: React.FC<{
  about: About;
  onClose: () => void;
  customer: Customer;
  triedTeaIds: string[];
  preferredTypes: string[];
  lastEventTitle?: string;
}> = ({ about, onClose, customer, triedTeaIds, preferredTypes, lastEventTitle }) => {
  const { data: products = [] } = useProducts();
  const [chosen, setChosen] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const { open, show, hide } = usePickStep('person_tea');
  // It starts on the list: there is nothing to say until a tea is chosen.
  useEffect(() => { show(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const firstName = customer.name.split(' ')[0];
  const teas = chosen.flatMap(id => products.find(product => product.id === id) ?? []);
  const message = teaMessage(about, firstName, teas, note, lastEventTitle);
  const whatsapp = customer.contacts.find(contact => contact.channel === 'whatsapp')?.handle || customer.whatsapp || customer.phone;
  const known = useCallback((tea: PickTea) => (triedTeaIds.includes(tea.id) ? 'Had it already'
    : preferredTypes.includes(tea.type) ? `Likes ${pickType(tea.type)}` : null), [triedTeaIds, preferredTypes]);
  const toggle = (tea: PickTea) => setChosen(ids => ids.includes(tea.id) ? ids.filter(id => id !== tea.id) : about === 'sample' ? [tea.id] : [...ids, tea.id]);
  const copy = async () => {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (open) return (
    <StockPickDialog title={about === 'sample' ? `A sample for ${firstName}` : `Teas for ${firstName}`} param="person_tea" keep={about === 'sample' ? toSample : toRecommend} note={known}
      toggle={{ on: id => chosen.includes(id), toggle }}
      onClose={() => { hide(); if (!chosen.length) onClose(); }}
      confirm={{ label: 'Write the message', onConfirm: hide, disabled: !chosen.length }} />
  );
  return (
    <Modal isOpen onClose={onClose} title={`Message to ${firstName}`} variant="sheet" clearBottomNav initialFocus="container" className="sm:!max-w-lg">
      <div className="space-y-4 px-4 py-4 sm:px-6">
        <label className="block">
          <span className={`${TYPOGRAPHY_CLASSES.label} mb-1.5 block text-tea-text-sec`}>Your own note</span>
          <textarea value={note} onChange={event => setNote(event.target.value)} rows={2} className="input-field w-full resize-none text-ui-16" />
        </label>
        <p className="max-h-[40dvh] overflow-y-auto whitespace-pre-wrap bg-tea-bg p-3 font-body text-ui-14 leading-relaxed text-tea-text">{message}</p>
        <Button variant="quiet" size="sm" onClick={show}>{teas.length ? 'Change the teas' : 'Choose teas'}</Button>
        <div className="flex items-center justify-between gap-3">
          <Button variant="secondary" icon={copied ? <Check size={13} /> : <Copy size={13} />} disabled={!message} onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</Button>
          {whatsapp && message && (
            <a href={buildWhatsAppUrl(whatsapp, message)} target="_blank" rel="noopener noreferrer" className="btn-primary">
              <MessageCircle size={13} aria-hidden /> WhatsApp
            </a>
          )}
        </div>
      </div>
    </Modal>
  );
};
