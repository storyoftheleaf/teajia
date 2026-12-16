// The iPhone app hands the site its Apple push token once the person is signed
// in; the site posts it here. Signing out on that phone takes it back.
type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;
type Authorization<E, Scope> = (request: Request, env: E) => Promise<Scope | { error: Response }>;

const TOKEN = /^[0-9a-f]{64,200}$/i;

export function pushDeviceRoutes<E extends { DB: D1Database }>(deps: {
  requireUser: Authorization<E, { userId: string }>;
}): [string, string, Handler<E>][] {
  const save: Handler<E> = async (request, env) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    const body = await request.json().catch(() => null) as { token?: unknown; environment?: unknown } | null;
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    if (!TOKEN.test(token)) return Response.json({ error: 'A push token is needed' }, { status: 400 });
    const environment = body?.environment === 'sandbox' ? 'sandbox' : 'production';
    // A phone belongs to whoever signed in on it last.
    await env.DB.prepare(
      `INSERT INTO push_devices (token, user_id, environment) VALUES (?, ?, ?)
       ON CONFLICT(token) DO UPDATE SET
         user_id = excluded.user_id, environment = excluded.environment, last_seen_at = datetime('now'),
         created_at = CASE WHEN push_devices.user_id = excluded.user_id THEN push_devices.created_at ELSE datetime('now') END`,
    ).bind(token.toLowerCase(), user.userId, environment).run();
    return Response.json({ ok: true });
  };
  const forget: Handler<E> = async (request, env, params) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    await env.DB.prepare(`DELETE FROM push_devices WHERE token = ? AND user_id = ?`)
      .bind(String(params.token ?? '').toLowerCase(), user.userId).run();
    return Response.json({ ok: true });
  };
  return [['POST', '/api/me/push-devices', save], ['DELETE', '/api/me/push-devices/:token', forget]];
}
