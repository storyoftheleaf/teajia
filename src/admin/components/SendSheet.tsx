import React from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import { Button } from '../../components/shared/Button';
import { payLinkWhatsAppHref } from './OrderPayLink';
import { SendRecordPanel } from './SendRecordPanel';
import { sendName } from './SentIndexRow';
import { canRemove, sendStates, sentDay } from './sendStates';
import { Sheet } from './Sheet';
import { CAPS, Dot, Waits } from './sendType';
import { useToast } from './Toast';
import type { SendSummary } from '../types';

/**
 * One send written out the way the invoice itself reads: what it is and its
 * number, who it went to, the teas with what the person did to each, the
 * discount and the total, what happened to it, and what can be done with it.
 * Beside the index on a wide screen, under its row on a phone.
 */

const ACTION = `flex min-h-tap items-center ${CAPS} text-tea-text-sec transition-colors hover:text-tea-gold-lt focus:outline-none focus-visible:text-tea-gold-lt`;

/** What can be done with a send, as words: its link copied, sent, opened, the send edited or taken away. */
export const SendActions: React.FC<{ send: SendSummary; onRemove: () => void; onEdit?: () => void; canShare?: boolean }> = ({ send, onRemove, onEdit, canShare = true }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const shareFor = async (): Promise<{ url: string | null; whatsapp: string | null; receipt?: boolean }> => {
    if (send.link) return { url: send.link, whatsapp: null };
    const share = await api.invoices.mintPayLink(send.id, { receipt: true });
    return { url: share?.url ?? null, whatsapp: share?.customer_whatsapp ?? null, receipt: share?.receipt };
  };
  const linkFor = async () => (await shareFor()).url;
  const copyLink = async () => {
    try {
      const url = await linkFor();
      if (!url) throw new Error('This one has no link to send');
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showToast(`Link for ${send.title} copied.`, 'success');
    } catch (err) {
      showToast(err instanceof Error && err.message ? err.message : 'The link could not be copied.', 'error');
    }
  };
  const openLink = async () => {
    // Open the tab first so a pop-up blocker allows it, then point it at the link.
    const tab = window.open('', '_blank');
    try {
      const url = await linkFor();
      if (!url) throw new Error('This one has no link to open');
      if (tab) tab.location.href = url; else window.location.href = url;
    } catch (err) {
      tab?.close();
      showToast(err instanceof Error && err.message ? err.message : 'The link could not be opened.', 'error');
    }
  };
  const whatsApp = async () => {
    const tab = window.open('', '_blank');
    try {
      const { url, whatsapp, receipt } = await shareFor();
      if (!url) throw new Error('This one has no link to send');
      const href = receipt
        ? buildWhatsAppUrl(whatsapp ?? '', `Here is your receipt for ${send.title}: ${url}`)
        : send.kind === 'invoice'
        ? payLinkWhatsAppHref(url, send.title, whatsapp)
        : buildWhatsAppUrl(whatsapp ?? '', url);
      if (tab) tab.location.href = href; else window.location.href = href;
    } catch (err) {
      tab?.close();
      showToast(err instanceof Error && err.message ? err.message : 'WhatsApp could not be opened.', 'error');
    }
  };
  const edit = onEdit ?? (() => navigate(send.kind === 'invoice'
    ? `/admin/activity?tab=orders&edit=${encodeURIComponent(send.id)}`
    : `/admin/collections/${encodeURIComponent(send.collection_id ?? '')}`));

  return (
    <div className="flex flex-wrap items-center gap-x-5">
      {canShare && <>
        <Button variant="plain" type="button" onClick={copyLink} className={ACTION}>{copied ? 'Copied' : 'Copy link'}</Button>
        <Button variant="plain" type="button" onClick={whatsApp} className={ACTION}>WhatsApp</Button>
        <Button variant="plain" type="button" onClick={openLink} className={ACTION}>Open</Button>
      </>}
      <Button variant="plain" type="button" onClick={edit} className={ACTION}>Edit</Button>
      {canRemove(send) && (
        <Button variant="plain" type="button" onClick={onRemove} className={`${ACTION} ml-auto`}>{send.kind === 'invoice' ? 'Delete' : 'Remove'}</Button>
      )}
    </div>
  );
};

export const SendSheet: React.FC<{
  send: SendSummary;
  isCopy: boolean;
  onRemove: () => void;
  className?: string;
}> = ({ send, isCopy, onRemove, className = '' }) => {
  const words = sendStates(send).filter(state => state.part !== 'pay');
  return (
    <Sheet
      label={`${send.title}, ${sendName(send)}`}
      kind={send.kind === 'invoice' ? 'Invoice' : 'Collection link'}
      refText={<span className="block truncate">{send.title}</span>}
      refIsFigure={send.kind === 'invoice'}
      title={sendName(send)}
      sub={<>
        {sentDay(send.sent_at, true)}<Dot />{send.teas} {send.teas === 1 ? 'tea' : 'teas'}
        {words.map(state => <React.Fragment key={state.part}><Dot />{state.label}</React.Fragment>)}
        {isCopy && <><Dot /><Waits>Looks like a copy</Waits></>}
      </>}
      className={className}
    >
      <SendRecordPanel kind={send.kind} id={send.id} plain className="mt-6" />

      {send.live && (
        <div className="mt-6 border-t border-tea-border pt-2">
          <SendActions send={send} onRemove={onRemove} />
        </div>
      )}
    </Sheet>
  );
};
