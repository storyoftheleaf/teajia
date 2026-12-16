import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button } from '../shared/Button';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { useAuth } from '../../hooks/useAuth';
import { useStepParam } from '../../hooks/useStepParam';
import { HOST_TABLE_PATH } from '../../hooks/useMayHost';
import { api } from '../../lib/api';
import { yourTablePlaceOpen } from '../../lib/yourTablePlace';

const textClass = `${TYPOGRAPHY_CLASSES.body} text-tea-text-sec`;
const fieldClass = 'w-full rounded-md border border-tea-border bg-tea-surface px-3 py-2.5 text-ui-16 text-tea-text focus:border-tea-gold focus:outline-none';

/** Today on the host's own clock, as the date box reads it. */
function todayHere(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * A table the host poured before Teajia (Adrian, 2026-12-16: hosts can add
 * their earlier tables). A name, the day and, if they like, which of their
 * tea spaces; it is made finished, and opens on its after part, where the
 * host adds who came, photographs and the teas, as for any table that ended.
 */
export function EarlierTable() {
  const [open, setOpen] = useStepParam('earlier');
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [spaceId, setSpaceId] = useState('');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  // The host's own tea spaces, from the same read the table card uses.
  const places = useQuery({
    queryKey: ['your-table', user?.email], queryFn: () => api.hosting.yourTable(), retry: false,
    enabled: yourTablePlaceOpen() && Boolean(open),
  });
  const spaces = (places.data?.places ?? []).filter(place => place.is_table);
  const add = useMutation({
    mutationFn: () => api.tables.create({
      date, time: '15:00', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      name: name.trim() || null, place_id: spaceId || null, past: true,
    }),
    retry: false,
    onSuccess: table => {
      void queryClient.invalidateQueries({ queryKey: ['host-tables-last', user?.email] });
      navigate(`${HOST_TABLE_PATH}/${encodeURIComponent(table.id)}?part=after`);
    },
  });

  if (!open) {
    return (
      <p className="mt-8">
        <button type="button" className="btn-quiet tap-target" onClick={() => setOpen('1')}>
          Add a table you poured before Teajia
        </button>
      </p>
    );
  }
  return (
    <section className="mt-8 space-y-4" aria-labelledby="earlier-table">
      <h2 id="earlier-table" className={TYPOGRAPHY_CLASSES.h3}>A table you poured before</h2>
      <p className={textClass}>It goes on your page with the others. Next you can add who came, photographs and the teas.</p>
      <label className="block space-y-1.5">
        <span className={textClass}>What you called it</span>
        <input className={fieldClass} value={name} maxLength={80} onChange={e => setName(e.target.value)} />
      </label>
      <label className="block space-y-1.5">
        <span className={textClass}>The day</span>
        <input className={fieldClass} type="date" value={date} max={todayHere()} onChange={e => setDate(e.target.value)} />
      </label>
      {spaces.length > 0 && (
        <label className="block space-y-1.5">
          <span className={textClass}>Where</span>
          <select className={fieldClass} value={spaceId} onChange={e => setSpaceId(e.target.value)}>
            <option value="">Not in one of my spaces</option>
            {spaces.map(space => <option key={space.id} value={space.id}>{space.name}</option>)}
          </select>
        </label>
      )}
      {add.isError && <p className={textClass} role="alert">{add.error.message}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="btn-quiet tap-target" onClick={() => setOpen(null)}>Cancel</button>
        <Button type="button" disabled={!date || add.isPending} onClick={() => add.mutate()}>
          {add.isPending ? 'Adding…' : 'Add the table'}
        </Button>
      </div>
    </section>
  );
}
