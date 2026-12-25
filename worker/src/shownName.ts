// Whether a shop sees a person's first name beside what they do with its teas:
// opening a link, keeping a tea, tasting it or writing a private note on it (Adrian, 2026-12-25: "you have a
// thing that allows people to see the first name of how people interact, in
// private it says someone. This is a setting that someone chooses when they
// sign up"). Asked at sign-up, changed in account settings. Never asked reads
// as private. Orders and payments are not part of this: a shop has to know who
// they are for. Words: src/lib/shownName.ts.
import { firstName } from './sitTablePhotos';

type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;

/** What a shop calls someone who has not chosen to show their name. */
export const SOMEONE = 'someone';

/** The name a shop sees: their first name when they said so, never an email address. */
export function shownName(name: unknown, shown: unknown): string {
  const first = Number(shown) === 1 ? firstName(typeof name === 'string' ? name : null) : '';
  return first && !first.includes('@') ? first : SOMEONE;
}

/** The answer given at sign-up; it never replaces one already given. */
export function signupShownNameStatement(db: D1Database, userId: string, shown: boolean) {
  return db.prepare('UPDATE users SET first_name_shown = ?, first_name_shown_at = ? WHERE id = ? AND first_name_shown_at IS NULL')
    .bind(shown ? 1 : 0, new Date().toISOString(), userId);
}

export function shownNameRoutes<E extends { DB: D1Database }>(deps: {
  requireUser: (request: Request, env: E) => Promise<{ userId: string } | { error: Response }>;
}): [string, string, Handler<E>][] {
  const answer = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });
  return [
    ['GET', '/api/me/shown-name', async (request, env) => {
      const user = await deps.requireUser(request, env);
      if ('error' in user) return user.error;
      const row = await env.DB.prepare('SELECT first_name_shown FROM users WHERE id = ?').bind(user.userId).first<{ first_name_shown: number | null }>();
      return answer({ shown: row?.first_name_shown === 1 });
    }],
    ['PUT', '/api/me/shown-name', async (request, env) => {
      const user = await deps.requireUser(request, env);
      if ('error' in user) return user.error;
      const body = await request.json().catch(() => null) as { shown?: unknown } | null;
      if (typeof body?.shown !== 'boolean') return answer({ error: 'Say shown: true or false.' }, 400);
      await env.DB.prepare('UPDATE users SET first_name_shown = ?, first_name_shown_at = ? WHERE id = ?')
        .bind(body.shown ? 1 : 0, new Date().toISOString(), user.userId).run();
      return answer({ shown: body.shown });
    }],
  ];
}
