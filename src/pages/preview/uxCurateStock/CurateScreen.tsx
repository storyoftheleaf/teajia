// The phone's Curate Library, from the shop's own parts: BrowseView (tabs,
// supplier lines, cards, Waiting and its rows, the View sheet, Sort your
// tasting, the full TastingSession), the Tea details sheet
// (CompassEntryDetailPanel), Bring in, and the real CaptureCard that "Reorder
// shop stock" opens. This file stands in for TeaCompass/index.tsx in Library
// mode, which needs the whole admin to render: it holds the search, the open
// record and the reorder, as index.tsx does. The cards are put in the shop's
// own Curate store; the preview's in-memory storage (installStub) keeps them
// off the device's real Library.
import '../../../styles/manage-rooms.css';
import { useState } from 'react';
import { BrowseView } from '../../../components/TeaCompass/BrowseView';
import { CompassEntryDetailPanel } from '../../../components/TeaCompass/CompassEntryDetailPanel';
import { CaptureCard } from '../../../components/TeaCompass/CaptureCard';
import { BringInSheet } from '../../../components/curate/BringInSheet';
import { BottomSheet } from '../../../components/shared/BottomSheet';
import { isLow } from '../../../admin/components/inventory/phone/groupStock';
import { useTeaCompassStore } from '../../../lib/teaCompassStore';
import { seedEntries } from './fixtures';
import { previewKeepsStorage } from './installStub';
import { useOpenStep } from './useOpenStep';
import { useTypedParam } from './useTypedParam';

// Put the made-up cards in the shop's own Curate store once, as the page
// loads, and only when the store is on the preview's in-memory storage.
// Today and New sign a made-up shop in and read its cards (previewSession.ts).
const roomsVersion = typeof window !== 'undefined' && /^(today|new)$/.test(new URLSearchParams(window.location.search).get('v') ?? '');
if (previewKeepsStorage() && !roomsVersion) useTeaCompassStore.setState({ entries: seedEntries(), hydrationStatus: 'ready', browseLayout: 'list', browseSort: 'recent', libraryFilters: {} });

const RUNNING_LOW = { title: 'Running low', isLow };

export function CurateScreen({ version }: { version: 'now' | '3' }) {
  const three = version === '3';
  // Today the search is the page's own state and is lost on Back or a tab
  // switch; version 3 keeps it in the address as a refinement.
  const [ownQuery, setOwnQuery] = useState('');
  const [addressQuery, setAddressQuery] = useTypedParam('q');
  const query = three ? addressQuery : ownQuery;
  const setQuery = (value: string) => { if (three) setAddressQuery(value); else setOwnQuery(value); };

  const record = useOpenStep('entry');
  const reorder = useOpenStep('reorder');
  const bring = useOpenStep('bring');
  const taste = useOpenStep('taste');

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-tea-bg" data-testid="curate-screen">
      <div data-testid="curate-scroll" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-nav">
        <BrowseView
          onEditEntry={record.open}
          onNewCapture={() => bring.open('1')}
          externalSearchQuery={query}
          onSearchChange={setQuery}
          onBringIn={() => bring.open('1')}
          onAcquireEntry={reorder.open}
          onOpenDetail={record.open}
          tastingStep={three ? { id: taste.value, onChange: (id, how) => { if (how === 'close' || !id) taste.close(); else if (how === 'move') taste.move(id); else taste.open(id); } } : undefined}
          sequenceInView={three}
          reviewInView={three}
          runningLow={three ? RUNNING_LOW : undefined}
        />
      </div>
      <BottomSheet open={!!record.value} onOpenChange={open => { if (!open) record.close(); }} title="Tea details" large className="library-details-sheet">
        {record.value && <CompassEntryDetailPanel embedded entryId={record.value} onClose={record.close}
          onAcquire={id => { record.close(); window.setTimeout(() => reorder.open(id), 0); }} />}
      </BottomSheet>
      <BringInSheet open={!!bring.value} onOpenChange={open => { if (!open) bring.close(); }} onImport={bring.close} onNewTea={bring.close} onNewTeaware={bring.close} />
      {/* "Reorder shop stock": the tea's own capture with its purchase picker open, as Curate opens it. */}
      {reorder.value && (
        <div className="fixed inset-0 z-modal flex flex-col bg-tea-bg" data-testid="preview-reorder">
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-nav pt-2">
            <CaptureCard entryId={reorder.value} openPurchasePicker onReturnToLibrary={reorder.close} />
          </div>
        </div>
      )}
    </div>
  );
}
