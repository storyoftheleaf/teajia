// Where a sit leads on, for pages that already know the sit: its host's page,
// its public recap and the tea space it was held in. Each is a public fact or
// nothing: a page that is published, a recap by the one public-recap rule
// (publishedSitRecap), a space shown on Tea spaces by name only. Nothing here
// decides who may open a page; the caller has already answered that.
import { publishedSitRecap } from './publicSitConnections';
import { CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL, publicLeadHostSql } from './sessionHost';
import { sitSpace } from './sitTablePhotos';

export type PersonPage = { slug: string; name: string };
export type SitDoors = { host?: PersonPage; recap_slug?: string; space?: { id: string; name: string } };

/** A person's own page, only when it is published. */
export async function publishedPageOf(db: D1Database, userId: string | null | undefined): Promise<PersonPage | null> {
  if (!userId) return null;
  const page = await db.prepare(
    `SELECT c.id, c.display_name FROM contributors c
      WHERE c.user_id = ? AND ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL}
      ORDER BY c.id ASC LIMIT 1`,
  ).bind(userId).first<{ id: string; display_name: string | null }>();
  return page ? { slug: String(page.id), name: String(page.display_name ?? '') } : null;
}

/** The sit's host by the one rule in sessionHost.ts, only when their page is published. */
async function hostPageOf(db: D1Database, event: { id: string; account_id: string }): Promise<PersonPage | null> {
  const row = await db.prepare(
    `SELECT e.host_user_id, ${publicLeadHostSql('e', 'c.id')} AS lead_id, ${publicLeadHostSql('e', 'c.display_name')} AS lead_name
       FROM events e WHERE e.id = ? AND e.account_id = ?`,
  ).bind(event.id, event.account_id).first<{ host_user_id: string | null; lead_id: string | null; lead_name: string | null }>();
  if (!row) return null;
  if (row.host_user_id) return publishedPageOf(db, row.host_user_id);
  return row.lead_id ? { slug: String(row.lead_id), name: String(row.lead_name ?? '') } : null;
}

/** The public doors of one sit. A key is absent when there is nothing public to open. */
export async function sitDoors(db: D1Database, event: { id: string; account_id: string }): Promise<SitDoors> {
  const [host, recap, space] = await Promise.all([
    hostPageOf(db, event),
    db.prepare(
      `SELECT e.slug FROM events e JOIN accounts a ON a.id = e.account_id
        WHERE e.id = ? AND e.account_id = ? AND ${publishedSitRecap}`,
    ).bind(event.id, event.account_id).first<{ slug: string | null }>(),
    sitSpace(db, event),
  ]);
  return {
    ...(host ? { host } : {}),
    ...(recap?.slug ? { recap_slug: String(recap.slug) } : {}),
    ...(space ? { space } : {}),
  };
}
