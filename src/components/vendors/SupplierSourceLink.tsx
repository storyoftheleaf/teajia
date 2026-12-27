import React from 'react';
import { usePrivateQueryScope } from '../../admin/hooks/usePrivateQueryScope';
import { useSupplierCards } from '../../admin/components/inventory/useSupplierCards';
import { VendorFace } from './VendorFace';

/**
 * The owner-only "Source" line on a tea page, with the supplier's face in a
 * hairline ring when their card has one.
 *
 * Adrian, 2026-11-25: "See how you have the tea shop owner? Can you put a
 * little thumbnail of what the owner looks like there, but make it look
 * classy?"
 *
 * Only the supplier's own face is shown, never their storefront or business
 * card, because the line is about the person. A tea names its supplier by
 * name, so the card is found as Stock finds it (`useSupplierCards`): only when
 * exactly one vendor card carries that name. Otherwise the line stays plain.
 */
export const SupplierSourceLink: React.FC<{ supplier: string; onClick: () => void }> = ({ supplier, onClick }) => {
  const scope = usePrivateQueryScope();
  const cardOf = useSupplierCards({ enabled: scope.ready });
  const face = cardOf(supplier, undefined)?.face;
  return (
    <button type="button" onClick={onClick} className={`alcove-source-link${face ? ' alcove-source-link--face' : ''}`}>
      {face && (
        <span className="alcove-source-face" aria-hidden="true" data-testid="supplier-face">
          <VendorFace name={supplier} photo={face} size={26} />
        </span>
      )}
      <span className="alcove-source-name">Source: {supplier}</span>
    </button>
  );
};
