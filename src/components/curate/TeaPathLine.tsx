import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { TeaPath, TeaPathStepId } from '../../../shared/needsYou/teaPath';

export type TeaPathActions = Partial<Record<TeaPathStepId, { label: string; run?: () => void; to?: string; hint?: string }>>;

/** The tea's whole way through, with the one next step named and, where it
 *  can be done from here, one tap to it. Reads only; every tap opens a place
 *  that already does the work. */
export function TeaPathLine({ path, actions, lead = false, children }: { path: TeaPath; actions: TeaPathActions; lead?: boolean; children?: React.ReactNode }) {
  const next = path.next;
  const action = next ? actions[next.id] : undefined;
  const steps = <ol className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Steps for this tea">
    {path.steps.map(step => <li key={step.id} aria-current={step === next ? 'step' : undefined}
      className={`text-ui-12 ${step === next ? 'font-medium text-tea-text' : 'text-tea-text-sec'}`}>
      <span aria-hidden="true">{step.done ? '✓ ' : step === next ? '› ' : '· '}</span>
      {step.done ? step.doneLabel : step.todoLabel}
      <span className="sr-only">{step.done ? ', done' : step === next ? ', next' : ', to do'}</span>
    </li>)}
  </ol>;
  // `lead`: one quiet row on the Tea details sheet: the next step, which opens
  // the whole path, with the record's own buttons (`children`) and the one
  // compact gold action on the right (Adrian, 2026-11-29).
  if (lead) return <TeaPathLead path={path} action={action} steps={steps}>{children}</TeaPathLead>;
  return <section aria-label="Where this tea is" className="space-y-2 py-2" data-testid="tea-path">
    {steps}
    {path.passed && <p className="text-ui-12 text-tea-text-sec">Rejected. It stays here with its notes.</p>}
    {!next && !path.passed && <p className="text-ui-12 text-tea-text-sec">{path.private ? 'All the way through: in Stock, kept private.' : 'All the way through: in Stock, written up and on the site.'}</p>}
    {next && <div className="flex min-h-tap flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="text-ui-13 text-tea-text">Next: {next.todoLabel}{action?.hint ? <span className="text-ui-12 text-tea-text-sec"> · {action.hint}</span> : null}</span>
      {action?.to ? <Link to={action.to} className="btn-secondary tap-target btn-words">{action.label}</Link>
        : action?.run && action.label ? <button type="button" onClick={action.run} className="btn-secondary tap-target btn-words">{action.label}</button> : null}
    </div>}
  </section>;
}

function TeaPathLead({ path, action, steps, children }: { path: TeaPath; action?: TeaPathActions[TeaPathStepId]; steps: React.ReactNode; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const next = path.next;
  const listId = React.useId();
  // The gold shows at the small button size; the 44px tap area around it stays clear.
  const face = <span className="btn-primary btn-face btn-words" aria-hidden="true">{action?.label}</span>;
  const button = action?.to ? <Link to={action.to} className="tea-path-go tap-target" aria-label={action.label}>{face}</Link>
    : action?.run && action.label ? <button type="button" onClick={action.run} className="tea-path-go tap-target" aria-label={action.label}>{face}</button> : null;
  return <section aria-label="Where this tea is" className="tea-path-lead" data-testid="tea-path" data-next={next?.id}>
    <button type="button" className="tea-path-toggle tap-target" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(value => !value)}>
      <span className="tea-path-now text-ui-13 text-tea-text">{next ? <><span className="tea-path-next-word">Next:</span> {next.todoLabel}</> : path.passed ? 'Rejected' : 'All the way through'}</span>
      <ChevronDown size={14} aria-hidden="true" className={`text-tea-text-sec transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {(children || button) && <div className="tea-path-actions">{children}{button}</div>}
    {action?.hint && next && <span className="tea-path-hint text-ui-12 text-tea-text-sec">{action.hint}</span>}
    <div id={listId} hidden={!open} className="tea-path-steps">
      {next && <p className="mb-1 text-ui-12 text-tea-text-sec">Step {path.steps.indexOf(next) + 1} of {path.steps.length}</p>}
      {steps}
    </div>
  </section>;
}
