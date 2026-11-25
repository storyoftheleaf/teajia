import React from 'react';
import { usePrivateQueryScope } from '../../admin/hooks/usePrivateQueryScope';
import { VendorFace } from './VendorFace';
import { useFaceVendors, type FaceVendor } from './vendorFaces';

/**
 * The supplier's face beside their name on a tea.
 *
 * Adrian, 2026-11-25: "See how you have the tea shop owner? Can you put a
 * little thumbnail of what the owner looks like there, but make it look
 * classy?"
 *
 * Only the supplier's own face is shown, never their storefront or business
 * card, because the line is about the person. A tea names its supplier by
 * name, so the face is found only when exactly one vendor card carries that
 * name, as Stock finds it (`useSupplierCards`). Otherwise the line stays plain.
 */
export function supplierFaceFor(vendors: FaceVendor[], supplier: string | undefined): string | undefined {
  const name = supplier?.trim().toLowerCase();
  if (!name) return undefined;
  const named = vendors.filter(vendor => vendor.name.trim().toLowerCase() === name);
  return named.length === 1 && named[0].hasFace ? named[0].photo : undefined;
}

/** The owner-only "Source" line on a tea page, with the supplier's face in a hairline gold ring when their card has one. */
export const SupplierSourceLink: React.FC<{ supplier: string; onClick: () => void }> = ({ supplier, onClick }) => {
  const scope = usePrivateQueryScope();
  const { vendors } = useFaceVendors({ enabled: scope.ready });
  const face = supplierFaceFor(vendors, supplier);
  return (
    <button type="button" onClick={onClick} className={`alcove-source-link${face ? ' alcove-source-link--face' : ''}`}>
      {face && (
        <span className="supplier-face" aria-hidden="true" data-testid="supplier-face">
          <VendorFace name={supplier} photo={face} size={26} />
        </span>
      )}
      <span className="alcove-source-name">Source: {supplier}</span>
    </button>
  );
};
