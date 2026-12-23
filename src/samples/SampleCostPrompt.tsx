import React, { useId, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { enteredNumber } from '../admin/productUpdatePayload';
import { CURRENCY_LABELS } from '../components/TeaCompass/PricingRow';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface Props {
  name: string;
  defaultCurrency: string;
  onSave: (cost: { amount: number; currency: string }) => Promise<boolean>;
  onClose: () => void;
}

export function SampleCostPrompt({ name, defaultCurrency, onSave, onClose }: Props) {
  const title = useId();
  const dialog = useFocusTrap(true, { initialFocus: 'input' });
  const [text, setText] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const close = () => { if (!pending.current) onClose(); };

  async function submit() {
    // Enter in the price field and the submit button share one write.
    if (pending.current) return;
    const amount = enteredNumber(text);
    if (amount === null || amount < 0) {
      setInvalid(true);
      return;
    }
    pending.current = true;
    setSaving(true);
    try {
      if (await onSave({ amount, currency })) onClose();
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-modal flex items-end lg:items-center justify-center bg-black/60"
      onClick={close}
    >
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 24, opacity: 0 }}
        ref={dialog} role="dialog" aria-modal="true" aria-labelledby={title}
        onKeyDown={event => { if (event.key === 'Escape') close(); }}
        onClick={(event) => event.stopPropagation()}
        className="max-h-full overflow-y-auto w-full lg:max-w-sm rounded-t-xl lg:rounded-xl border border-tea-border bg-tea-elevated p-4 pb-nav-gap lg:pb-4"
      >
        <p id={title} className="text-ui-16 text-tea-text">What did this cost?</p>
        <p className="mt-1 text-ui-12 text-tea-text-sec">
          {name} goes on the shelf at three times what it cost, so this is the one
          thing a sample cannot say for itself. Enter 0 if it was a gift.
        </p>

        <div className="mt-4 flex items-center gap-2">
          <select
            value={currency} disabled={saving}
            onChange={(event) => setCurrency(event.target.value)}
            aria-label="Currency"
            className="min-h-tap shrink-0 cursor-pointer rounded-md border border-tea-border bg-tea-surface px-2 text-ui-16 text-tea-text outline-none focus:border-tea-gold"
          >
            {Object.entries(CURRENCY_LABELS).filter(([code]) => code !== 'UNK').map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
          <input
            type="number"
            inputMode="decimal"
            value={text} readOnly={saving}
            onChange={(event) => {
              setInvalid(false);
              setText(event.target.value);
            }}
            onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
            placeholder="Price paid"
            aria-label="Price paid"
            aria-invalid={invalid}
            className={`min-h-tap w-full min-w-0 rounded-md border bg-tea-surface px-3 text-ui-16 text-tea-text outline-none placeholder:text-tea-text-dim focus:border-tea-gold ${invalid ? 'border-tea-gold' : 'border-tea-border'}`}
          />
        </div>
        {invalid && (
          <p role="alert" className="mt-2 text-ui-12 text-tea-text-sec">
            Enter what it cost, or 0 if it was a gift. Leaving it empty is not an answer.
          </p>
        )}

        <div className="mt-5 flex items-center justify-between">
          <button
            type="button"
            disabled={saving}
            onClick={close}
            className="tap-target min-h-tap px-1 text-ui-12 text-tea-text-sec hover:text-tea-text disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={submit}
            className="btn-secondary tap-target"
          >
            {saving ? 'Adding' : 'Add to inventory'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
