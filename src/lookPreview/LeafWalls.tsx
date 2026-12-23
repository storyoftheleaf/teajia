import React from 'react';
import type { InventoryItem } from '../types';
import type { TeaLedgerGroup } from '../components/shop/TeaLedger';
import { useStepParam } from '../hooks/useStepParam';
import { useNewLook } from './look';
import './looks.css';

const LEAF = '/photos/shop-teas/';
const PHOTO: Record<string, string> = {
  White: `${LEAF}ya-bao-cake-fcf2-wood2.webp`,
  Oolong: `${LEAF}jilong-kan-dancong-leaf.webp`,
  Red: `${LEAF}bingdao-old-method-red-leaf.webp`,
  Dark: `${LEAF}liu-bao-grade-4-leaf.webp`,
  Sheng: `${LEAF}wild-bulang-1990-leaf.webp`,
  Shou: `${LEAF}gong-ting-puer-1970s-leaf.webp`,
};

/** The shop's opening: a wall of real leaf for each type. One tap opens it to its teas, each with its own Add. */
export const LeafWalls: React.FC<{
  groups: TeaLedgerGroup[];
  han: Record<string, string>;
  notes: Record<string, string>;
  onOpenProduct: (item: InventoryItem) => void;
  price: (item: InventoryItem) => React.ReactNode;
}> = ({ groups, han, notes, onOpenProduct, price }) => {
  const newLook = useNewLook();
  const [open, setOpen] = useStepParam('leaf');
  if (!newLook) return null;
  return (
    <div className="leaf-walls" data-open={open ? '' : undefined} role="group" aria-label="Teas by leaf">
      {groups.filter(group => PHOTO[group.type]).map(group => {
        const isOpen = open === group.type;
        return (
          <section key={group.type} className="leaf-wall" data-open={isOpen ? '' : undefined} data-type={group.type}>
            <button type="button" className="leaf-wall__leaf" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : group.type)}>
              <img src={PHOTO[group.type]} alt="" decoding="async" />
              <span className="leaf-wall__shade" aria-hidden="true" />
              <span className="leaf-wall__name">
                <span className="leaf-wall__han" lang="zh" aria-hidden="true">{han[group.type]}</span>
                <span>
                  <span className="leaf-wall__word">{group.type}</span>
                  <span className="leaf-wall__count">{group.items.length} {group.items.length === 1 ? 'tea' : 'teas'}</span>
                </span>
              </span>
            </button>
            <div className="leaf-wall__drawer" inert={!isOpen}>
              <div className="leaf-wall__teas">
                <p className="leaf-wall__note">{notes[group.type]}</p>
                {group.items.map(item => (
                  <div key={item.id} className="leaf-tea">
                    <button type="button" className="leaf-tea__open" onClick={() => onOpenProduct(item)}>
                      <span className="leaf-tea__name">{item.name}</span>
                      <span className="leaf-tea__place">{[item.year, (item.origin || '').split(',')[0]].filter(Boolean).join(' · ')}</span>
                    </button>
                    {price(item)}
                  </div>
                ))}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
};
