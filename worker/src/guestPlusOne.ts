import { sessionMoment, type SessionTimes } from '../../shared/sessionEnd';
import { seatsTakenSql } from './hostTableGuests';

interface GuestPlusOneChange {
  accountId: string;
  eventId: string;
  attendeeId: string;
  add: boolean;
  name: string | null;
  session: SessionTimes;
}

export async function changeGuestPlusOne(db: D1Database, input: GuestPlusOneChange) {
  const guest = [input.attendeeId, input.accountId, input.eventId];
  const companionId = 'guest-plus-one:' + input.attendeeId;
  const guestScope = "id = ? AND account_id = ? AND event_id = ? AND status = 'confirmed'";
  const companionScope = 'id = ? AND participation_id = ? AND account_id = ? AND event_id = ? AND is_primary = 0 AND invitation_id IS NULL';
  const existingCompanion = `EXISTS (SELECT 1 FROM event_party_members
    WHERE ${companionScope} AND seat_status IN ('held', 'confirmed'))`;

  if (!input.add) {
    const [released, changed] = await db.batch([
      db.prepare(`UPDATE event_party_members SET seat_status = 'cancelled'
        WHERE ${companionScope} AND seat_status IN ('held', 'confirmed')
          AND EXISTS (SELECT 1 FROM event_attendees WHERE ${guestScope})`)
        .bind(companionId, ...guest, ...guest),
      db.prepare(`UPDATE event_attendees SET plus_one = 0, plus_one_name = NULL
        WHERE ${guestScope} AND (COALESCE(plus_one, 0) <> 0 OR plus_one_name IS NOT NULL)`).bind(...guest),
    ]);
    return { saved: true, released: Boolean(released.meta.changes || changed.meta.changes) };
  }

  if (sessionMoment(input.session) !== 'before') {
    return { saved: false, released: false, tableClosed: true };
  }
  // Compare the schedule again in the batch. A host may cancel or move the
  // start after the guest's request has read the previous time.
  const samePlanningSession = `e.event_date IS ? AND e.event_end_date IS ? AND e.timezone IS ?
    AND e.lifecycle_status NOT IN ('completed', 'cancelled', 'archived')
    AND e.status NOT IN ('cancelled', 'archived')`;
  const schedule = [input.session.event_date ?? null, input.session.event_end_date ?? null, input.session.timezone ?? null];

  // The INSERT sees the same seats and held offers as a normal booking. The
  // legacy guest still counts once through their attendee row at this point.
  const [, , changed] = await db.batch([
    db.prepare(`INSERT INTO event_party_members (id, account_id, event_id, participation_id, full_name, is_primary, seat_status)
        SELECT ?, g.account_id, g.event_id, g.id, ?, 0, 'confirmed'
          FROM event_attendees g JOIN events e ON e.id = g.event_id AND e.account_id = g.account_id
         WHERE g.id = ? AND g.account_id = ? AND g.event_id = ? AND g.status = 'confirmed'
           AND ${samePlanningSession}
           AND (${existingCompanion} OR (
             COALESCE(g.plus_one, 0) = 0 AND ${seatsTakenSql('e')} < e.total_capacity
             AND (NOT EXISTS (SELECT 1 FROM event_party_members p WHERE p.participation_id = g.id
               AND p.account_id = g.account_id AND p.event_id = g.event_id)
               OR EXISTS (SELECT 1 FROM event_party_members p WHERE p.participation_id = g.id
                 AND p.account_id = g.account_id AND p.event_id = g.event_id
                 AND p.is_primary = 1 AND p.seat_status IN ('held', 'confirmed')))
           ))
        ON CONFLICT(id) DO UPDATE SET full_name = excluded.full_name,
            seat_status = CASE WHEN event_party_members.seat_status = 'held' THEN 'held' ELSE 'confirmed' END
          WHERE event_party_members.account_id = excluded.account_id AND event_party_members.event_id = excluded.event_id
            AND event_party_members.participation_id = excluded.participation_id AND event_party_members.is_primary = 0
            AND event_party_members.invitation_id IS NULL
            AND event_party_members.seat_status IN ('held', 'confirmed', 'cancelled', 'expired')`)
      .bind(companionId, input.name, ...guest, ...schedule, companionId, ...guest),
    // When the guest had no party rows, adding their companion replaces the
    // old count fallback. Record the guest's own seat in the same transaction.
    db.prepare(`INSERT INTO event_party_members (id, account_id, event_id, participation_id, full_name, is_primary, seat_status)
        SELECT ?, g.account_id, g.event_id, g.id, g.full_name, 1, 'confirmed'
          FROM event_attendees g JOIN events e ON e.id = g.event_id AND e.account_id = g.account_id
         WHERE g.id = ? AND g.account_id = ? AND g.event_id = ? AND g.status = 'confirmed'
           AND ${samePlanningSession}
           AND ${existingCompanion}
           AND NOT EXISTS (SELECT 1 FROM event_party_members pm WHERE pm.participation_id = g.id
             AND pm.account_id = g.account_id AND pm.event_id = g.event_id AND pm.is_primary = 1)`)
      .bind('guest-plus-one-primary:' + input.attendeeId, ...guest, ...schedule, companionId, ...guest),
    // An old plus_one = 1 may already represent a separate invitation. A
    // replay leaves that seat alone.
    db.prepare(`UPDATE event_attendees SET plus_one = 1, plus_one_name = ?
      WHERE ${guestScope} AND (COALESCE(plus_one, 0) = 1 OR ${existingCompanion})
        AND EXISTS (SELECT 1 FROM events e
          WHERE e.id = event_attendees.event_id AND e.account_id = event_attendees.account_id AND ${samePlanningSession})`)
      .bind(input.name, ...guest, companionId, ...guest, ...schedule),
  ]);
  return { saved: Boolean(changed.meta.changes), released: false };
}
