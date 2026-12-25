/** Whether this person is the platform owner, read from the database, never from the token. */
export async function isPlatformOwner(db: D1Database, userId: string): Promise<boolean> {
  const row = await db.prepare('SELECT platform_role FROM users WHERE id = ?').bind(userId).first<{ platform_role: string | null }>();
  return row?.platform_role === 'platform_owner';
}
