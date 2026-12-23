import { X, ChevronUp, ChevronDown, Plus } from 'lucide-react';
import { Button } from '../../../components/shared/Button';
import { usePickStep } from '../../../components/shared/TeaPickDialog';
import type { Product } from '../../types';
import { StockPickDialog } from '../StockPickDialog';

const anyTea = (product: Product) => product.type !== 'Teaware' && product.status !== 'Archived';

interface PickedTea {
  id: string;
  name: string;
}

interface TeaPickerProps {
  picked: PickedTea[];
  onChange: (next: PickedTea[]) => void;
}

export function TeaPicker({ picked, onChange }: TeaPickerProps) {
  const picking = usePickStep('tasting_tea');
  const remove = (id: string) => {
    onChange(picked.filter(p => p.id !== id));
  };

  const move = (id: string, direction: -1 | 1) => {
    const idx = picked.findIndex(p => p.id === id);
    if (idx < 0) return;
    const next = [...picked];
    const swap = idx + direction;
    if (swap < 0 || swap >= next.length) return;
    [next[idx], next[swap]] = [next[swap], next[idx]];
    onChange(next);
  };

  return (
    <div className="space-y-4">
      {/* Order pills */}
      {picked.length > 0 && (
        <div className="space-y-2">
          <p className="text-ui-11 uppercase tracking-[0.14em] text-tea-text-sec">
            Order ({picked.length})
          </p>
          <ul className="space-y-1.5">
            {picked.map((p, i) => (
              <li
                key={p.id}
                className="flex items-center gap-2 rounded-xl bg-tea-elevated px-3 py-2"
              >
                <span className="font-display text-ui-13 text-tea-gold-lt w-7 text-center">
                  {romanShort(i)}
                </span>
                <span className="flex-1 text-ui-13 text-tea-text truncate">{p.name}</span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={i === 0}
                    onClick={() => move(p.id, -1)}
                    className="p-1 text-tea-text-sec hover:text-tea-text disabled:opacity-30 tap-target"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={i === picked.length - 1}
                    onClick={() => move(p.id, 1)}
                    className="p-1 text-tea-text-sec hover:text-tea-text disabled:opacity-30 tap-target"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove"
                    onClick={() => remove(p.id)}
                    className="p-1 text-tea-text-sec hover:text-tea-text tap-target"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Button type="button" variant="secondary" icon={<Plus size={14} />} onClick={picking.show}>
        {picked.length ? 'Add or change teas' : 'Choose teas'}
      </Button>
      {picking.open && (
        <StockPickDialog title="Teas to taste" param="tasting_tea" onClose={picking.hide} keep={anyTea}
          toggle={{
            on: id => picked.some(tea => tea.id === id),
            toggle: tea => picked.some(one => one.id === tea.id) ? remove(tea.id) : onChange([...picked, { id: tea.id, name: tea.name }]),
          }} />
      )}
    </div>
  );
}

const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
function romanShort(i: number): string { return ROMAN[i] ?? String(i + 1); }
