import React from 'react';
import { enteredNumber } from '../admin/productUpdatePayload';
import { SAMPLE_GRAM_PRESETS } from './types';

// A preset is a number. Keep a typed value as text until the person finishes
// entering it, even when the first digit happens to be a preset (5 in 58).
export type SampleWeight = number | string | null;

export function readSampleWeight(value: SampleWeight): number | null | undefined {
  if (typeof value !== 'string') return value;
  const text = value.trim().replace(',', '.');
  if (!text) return null;
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return undefined;
  const grams = enteredNumber(text);
  return grams !== null && grams <= 500 ? grams : undefined;
}

interface Props {
  value: SampleWeight;
  onChange: (value: SampleWeight) => void;
  onCommit?: () => void;
  measured?: boolean;
}

export function SampleWeightField({ value, onChange, onCommit, measured }: Props) {
  const id = React.useId();
  const grams = readSampleWeight(value);
  const invalid = grams === undefined || (measured && grams === null);
  const text = typeof value === 'number' && SAMPLE_GRAM_PRESETS.includes(value) ? '' : value ?? '';
  return (
    <div className="min-w-0">
      <label htmlFor={id + '-custom'} className="text-ui-12 text-tea-text-sec block mb-1">Grams</label>
      <div role="group" aria-label="Sample weight" className="flex flex-wrap gap-1 items-center">
        {SAMPLE_GRAM_PRESETS.map(g => (
          <button
            type="button" key={g}
            aria-pressed={grams === g}
            className={`pill num ${grams === g ? 'pill-active' : ''}`}
            onClick={() => onChange(g)}
          >
            {g}g
          </button>
        ))}
        <input
          id={id + '-custom'} type="text" inputMode="decimal"
          value={text} placeholder="Custom"
          onChange={event => onChange(event.target.value)}
          onBlur={onCommit}
          onKeyDown={event => {
            if (onCommit && (event.key === 'Enter' || event.key === 'Escape')) event.currentTarget.blur();
          }}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? id + '-error' : undefined}
          className="min-h-tap min-w-0 w-24 bg-tea-surface text-tea-text rounded-md px-2 py-1 text-ui-16 num border border-tea-border focus:border-tea-gold outline-none placeholder:text-tea-text-dim"
        />
      </div>
      {invalid && (
        <p id={id + '-error'} role="alert" className="mt-1 text-ui-12 text-tea-text-sec">
          {grams === null ? 'Enter a new weight to replace the saved one.' : 'Enter a weight from 0 to 500 g.'}
        </p>
      )}
    </div>
  );
}
