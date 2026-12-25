import React, { useRef } from 'react';
import { ChevronRight, ScanFace } from 'lucide-react';
import { Button } from '../shared/Button';
import { VendorFace } from '../vendors/VendorFace';
import { VendorFaceSheet } from '../vendors/VendorFaceSheet';
import { useFaceVendors, type FaceVendor } from '../vendors/vendorFaces';
import type { SupplierList } from '../vendors/supplierKinds';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { useStepParam } from '../../hooks/useStepParam';
import { Figures } from './TeaSheetCard';

/**
 * Whose tea is it (Adrian, 2026-12-15: "If I don't give you the vendor name,
 * you bring that up ... give me the pop-up"). Opens every vendor's face,
 * Chinese name and V code. `?whose=1` opens it straight away, so an agent can
 * send a link that lands on the faces:
 * `/admin/stock?view=samples&panel=curate:<id>&whose=1`.
 *
 * `look="field"` is the vendor box at the top of Tea details: the vendor's
 * face, name and code once chosen, and one tap opens the faces to choose or
 * change. The quiet look is the plain "Whose tea is it?" button. `look="word"`
 * is the vendor's name inside a sentence on the Tea details sheet, its V code
 * in gold, one tap to the faces.
 */
export const WhoseTeaButton: React.FC<{
  onPick: (vendor: FaceVendor) => void | Promise<void>;
  look?: 'quiet' | 'field' | 'word';
  /** The vendor already on the tea, shown in the field and marked among the faces. */
  current?: { name: string; id?: string | null } | null;
  /** The tea's code (V33T1), shown in the field. */
  code?: string | null;
  /** Which sellers the faces show: tea sellers for a tea, teaware sellers for a piece. */
  list?: SupplierList;
}> = ({ onPick, look = 'quiet', current, code, list = 'tea' }) => {
  const [whose, setWhose] = useStepParam('whose');
  const open = whose === '1';
  const curateEntries = useTeaCompassStore(s => s.entries);
  const faces = useFaceVendors({ enabled: open || (look !== 'quiet' && !!current), list, keep: current?.name, entries: curateEntries });
  const picked = useRef(false);
  const currentFace = current
    ? faces.vendors.find(v => (current.id && v.id === current.id) || v.name.trim().toLowerCase() === current.name.trim().toLowerCase())
    : undefined;
  const openFaces = () => setWhose('1');
  return (
    <>
      {look === 'word' ? (
        <button type="button" onClick={openFaces} data-testid="whose-tea-button" aria-haspopup="dialog"
          aria-label={current ? `Vendor: ${current.name}. Change` : 'Whose tea is it? Pick the vendor by face'}
          className={`tea-sheet-word${current ? '' : ' tea-sheet-word--add'}`}>
          {current ? <>{currentFace?.code && <span className="tea-sheet-word__code"><Figures>{currentFace.code}</Figures> </span>}{current.name}</> : 'Whose tea is it?'}
        </button>
      ) : look === 'field' ? (
        <Button type="button" variant="field" onClick={openFaces} data-testid="whose-tea-button"
          aria-label={current ? `Vendor: ${current.name}. Change` : 'Whose tea is it? Pick the vendor by face'}
          className="tea-record-field tea-record-field--vendor">
          {current
            ? <VendorFace name={current.name} photo={currentFace?.photo} size={36} />
            : <span className="tea-record-field__face" aria-hidden="true"><ScanFace size={18} strokeWidth={1.5} /></span>}
          <span className="min-w-0 flex-1 text-left">
            <span className="tea-record-field__label">Vendor</span>
            <span className={`tea-record-field__value truncate ${current ? '' : 'text-tea-gold-lt'}`}>
              {current ? <>{(currentFace?.code) && <span className="mr-1.5 tabular-nums text-tea-gold">{currentFace.code}</span>}{current.name}</> : 'Whose tea is it?'}
            </span>
          </span>
          {code && <span className="shrink-0 text-ui-12 tabular-nums text-tea-text-sec" data-testid="library-card-code">{code}</span>}
          <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-tea-text-sec" />
        </Button>
      ) : (
        <Button type="button" variant="quiet" onClick={openFaces} data-testid="whose-tea-button"
          icon={<ScanFace size={16} strokeWidth={1.5} aria-hidden="true" />}>
          Whose tea is it?
        </Button>
      )}
      <VendorFaceSheet
        open={open}
        onClose={() => {
          // A pick already took `whose` out of the address (replacing its entry), so Back never lands on an empty step.
          if (picked.current) { picked.current = false; return; }
          setWhose(null);
        }}
        title="Whose tea is it?"
        vendors={faces.vendors}
        loading={faces.isLoading}
        selectedName={current?.name}
        onPick={vendor => {
          picked.current = true;
          setWhose(null, { refine: true }); // history: refine
          // The panel's own sync badge carries a failed save.
          void Promise.resolve(onPick(vendor)).catch(() => {});
        }}
      />
    </>
  );
};
