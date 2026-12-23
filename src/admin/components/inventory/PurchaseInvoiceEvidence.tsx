import '../../../styles/manage-rooms.css';
import React, { useState } from 'react';
import { TrackingTask } from './TrackingTask';
import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { api, type CurateImportSource } from '../../../lib/api';
import { useAppStore } from '../../../lib/store';

function InvoiceFile({ source }: { source: CurateImportSource }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const filename = String(source.metadata.filename || 'Invoice file');
  const download = async () => {
    setBusy(true); setError('');
    try {
      const blob = await api.curateImports.getEvidence(source.batch_id, source.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = filename; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch { setError('The original file could not be opened. Try again.'); }
    finally { setBusy(false); }
  };
  return <div><span>{filename}</span><button type="button" className="btn-secondary btn-sm btn-words purchase-tracking-button" disabled={busy} onClick={() => void download()}>{busy ? 'Opening…' : 'Download original'}</button>{error && <p role="alert">{error}</p>}</div>;
}

/** Read source evidence without opening the mutable intake workspace. */
export function PurchaseInvoiceEvidence({ importId, title, look }: { importId: string; title: string | null; /** Drawn as a named square, as the side bar's other actions are. */ look?: 'square' }) {
  const accountId = useAppStore(state => state.activeAccountId);
  const [open, setOpen] = useState(false);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['purchase-invoice-evidence', accountId, importId],
    queryFn: () => api.curateImports.get(importId), enabled: open, staleTime: 60_000,
  });
  return <><button type="button" className={look === 'square' ? 'stock-tea-rail-act' : 'tap-target'} aria-label="Invoice" onClick={() => setOpen(true)}><FileText size={17} aria-hidden="true" />{look === 'square' && <span>Invoice</span>}</button><TrackingTask open={open} onClose={() => setOpen(false)} title={title || "Source invoice"}>
    {open && <div className="purchase-tracking-history-content">
      <p>{data?.batch.title || title || 'Source invoice'}</p>
      {isPending && <p role="status">Loading source…</p>}
      {isError && <p role="alert">The invoice could not be loaded. <button type="button" className="tap-target underline" onClick={() => void refetch()}>Try again</button></p>}
      {data?.sources.map(source => <React.Fragment key={source.id}>
        {source.r2_object_key && <InvoiceFile source={source}/>}
        {source.pasted_text && <p className="whitespace-pre-wrap max-h-64 overflow-y-auto">{source.pasted_text}</p>}
      </React.Fragment>)}
      {data && !data.sources.some(source => source.r2_object_key || source.pasted_text) && <p className="text-tea-text-sec">No original file or source text was saved with this import.</p>}
    </div>}
  </TrackingTask></>;
}
