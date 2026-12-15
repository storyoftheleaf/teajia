import React from 'react';
import { ScanFace } from 'lucide-react';
import { Button } from '../shared/Button';
import { VendorFaceSheet } from '../vendors/VendorFaceSheet';
import { useFaceVendors, type FaceVendor } from '../vendors/vendorFaces';
import { useStepParam } from '../../hooks/useStepParam';

/** The address that opens a Curate tea with its "Whose tea is it?" faces up. */
export const whoseTeaHref = (entryId: string) =>
  `/admin/compass?tab=library&entry=${encodeURIComponent(entryId)}&whose=1`;

/**
 * Whose tea is it, for a tea with no vendor yet (Adrian, 2026-12-15: "If I
 * don't give you the vendor name, you bring that up ... give me the pop-up").
 * Stands where the tea's supplier would be, and opens every vendor's face,
 * Chinese name and V code. `?whose=1` opens it straight away, so an agent can
 * send a link that lands on the faces.
 */
export const WhoseTeaButton: React.FC<{ onPick: (vendor: FaceVendor) => void | Promise<void> }> = ({ onPick }) => {
  const [whose, setWhose] = useStepParam('whose');
  const open = whose === '1';
  const faces = useFaceVendors({ enabled: open });
  return (
    <>
      <Button type="button" variant="quiet" onClick={() => setWhose('1')} data-testid="whose-tea-button"
        icon={<ScanFace size={16} strokeWidth={1.5} aria-hidden="true" />}>
        Whose tea is it?
      </Button>
      <VendorFaceSheet
        open={open}
        onClose={() => setWhose(null)}
        title="Whose tea is it?"
        vendors={faces.vendors}
        loading={faces.isLoading}
        onPick={vendor => { void onPick(vendor); }}
      />
    </>
  );
};
