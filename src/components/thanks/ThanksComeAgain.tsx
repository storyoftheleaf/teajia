// "Would you come again?" One tap; the first time it asks a name and a
// WhatsApp number, because the host writes to them himself.
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { thanksGuestApi, type ThanksPhoto } from '../../lib/tableThanks';
import { Button } from '../shared/Button';
import { PhoneNumberInput } from '../shared/PhoneNumberInput';
import type { ThanksActions } from './ThanksView';

export function ThanksComeAgain({ from, photo, actions }: { from: string | null; photo?: ThanksPhoto; actions?: ThanksActions }) {
  const [asking, setAsking] = useState(false);
  const [typedName, setName] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const guest = actions?.guest;
  const name = typedName ?? guest?.name ?? '';
  const save = useMutation({
    mutationFn: (change: { name?: string; phone?: string; come_again: boolean }) => thanksGuestApi.save(actions!.code, change),
    retry: false,
    onSuccess: state => { actions?.onGuest(state); setAsking(false); },
  });
  const who = from ?? 'Your host';
  return (
    <section aria-labelledby="thanks-again" data-testid="thanks-again">
      {photo && <img src={photo.src} alt="" loading="lazy" className="-mx-4 mb-6 block h-80 w-[calc(100%+2rem)] max-w-none object-cover sm:mx-0 sm:w-full" />}
      <h2 id="thanks-again" className={T.h2}>Would you come again?</h2>
      <p className={`${T.body} mt-2`} role={guest?.come_again ? 'status' : undefined}>
        {guest?.come_again ? `${who} knows, and will write to you when there is a table.` : `${who} will write to you when there is a table.`}
      </p>
      {guest?.come_again ? (
        <Button type="button" variant="quiet" className="tap-target mt-2" disabled={save.isPending} onClick={() => save.mutate({ come_again: false })}>Take it back</Button>
      ) : asking ? (
        <form className="mt-5 grid gap-4" onSubmit={event => { event.preventDefault(); save.mutate({ name: name.trim(), phone, come_again: true }); }}>
          <label className="block">
            <span className={`${T.label} text-tea-text-sec`}>Your name</span>
            <input type="text" className="btn-field mt-1 block min-h-tap w-full min-w-0" value={name} maxLength={80} autoComplete="name" required autoFocus onChange={event => setName(event.target.value)} />
          </label>
          <PhoneNumberInput label="Your WhatsApp" value={phone} onChange={setPhone} required />
          {save.isError && <p role="alert" className={T.bodyLight}>{save.error.message}</p>}
          <div className="flex items-center justify-between gap-2">
            <Button type="button" variant="quiet" className="tap-target" onClick={() => setAsking(false)}>Cancel</Button>
            <Button type="submit" className="tap-target" loading={save.isPending} disabled={!name.trim() || !phone}>Yes, tell {from ?? 'my host'}</Button>
          </div>
        </form>
      ) : (
        <Button type="button" size="lg" fullWidth className="mx-auto tap-target mt-5" onClick={actions ? () => setAsking(true) : undefined}>Yes, I’d like to come again</Button>
      )}
    </section>
  );
}
