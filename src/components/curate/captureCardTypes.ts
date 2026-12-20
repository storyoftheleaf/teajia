import type { MutableRefObject } from 'react';
import type { NoteThreadVoiceRecorder } from '../shared/NoteThread';
import type { CaptureFormLayout } from './captureFormLayout';

export interface CaptureCardActions {
  save: () => Promise<void>;
  openTasting: () => void;
  toggleBuy: () => void;
  /** 'flow': open the Buy panel as a sample (the parent's laptop action bar). */
  openSample: () => void;
}

export interface CaptureCardProps {
  entryId: string;
  onSaveStateChange?: (state: { busy: boolean; error: string }) => void;
  voiceRecorder?: NoteThreadVoiceRecorder;
  /** Called when user adds an item to the ledger, to switch to ledger tab */
  onSwitchToLedger?: () => void;
  /** Called when user commits/finalizes an entry */
  onCommit?: () => void;
  /** When set, shows a "← Library" back link at the top (navigated from Library via Edit) */
  onReturnToLibrary?: () => void;
  /** Start in collapsed (thin) mode */
  initialCollapsed?: boolean;
  /** Ref populated with action callbacks, used by parent to render pinned action bar */
  actionRef?: MutableRefObject<CaptureCardActions | null>;
  /** Optional Share action rendered in the capture context/header cluster. */
  onShare?: () => void;
  purchasePickerId?: string;
  /** Opens the reviewed acquisition form when Library hands this entry off. */
  openPurchasePicker?: boolean;
  onBuyExpandedChange?: (expanded: boolean) => void;
  /** Rapid batch-entry mode state, surfaced inside the Run chip's sheet */
  batchMode?: boolean;
  onToggleBatchMode?: () => void;
  /** Order and look of the Source form (see captureFormLayout.ts). When not
   *  given, `?form=flow` in the address selects 'flow'. */
  layout?: CaptureFormLayout;
}
