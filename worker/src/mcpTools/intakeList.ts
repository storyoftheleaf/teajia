/**
 * `intake_list`: the Curate imports an agent can open with intake_get_draft.
 *
 * Every other intake tool needs an import id, and nothing handed one out: the
 * app lists open imports in Curate's Library, agents had no door. Fair capture
 * (2026-12-07) makes one import per maker, so after a fair an agent must find
 * them all by title ("Tea fair 8 Dec 2026 · maker 12"). Read only, and light:
 * one row per import with its counts, never the sources themselves.
 */
import type { ToolDefinition, ToolEnv, ToolAuth, ToolModule } from './registry';

const defs: ToolDefinition[] = [{
  name: 'intake_list',
  scope: 'inventory:read',
  description: 'List Curate import drafts, newest first: id, title, review state, analysis state, how many sources and items each holds, and when it was made. Open ones only unless include_closed is true. Filter by part of the title, e.g. "Tea fair" for the makers captured at a fair. Pass an id to intake_get_draft to read one.',
  inputSchema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Part of the import title, e.g. "Tea fair 8 Dec".' },
      include_closed: { type: 'boolean', description: 'Also list completed and abandoned imports.' },
      limit: { type: 'number', description: 'Max rows (default 50, max 300).' },
    },
  },
  annotations: { readOnlyHint: true },
}];

async function toolIntakeList(env: ToolEnv, auth: ToolAuth, args: any) {
  const title = typeof args?.title === 'string' ? args.title.trim().slice(0, 200) : '';
  const limit = Math.min(300, Math.max(1, Math.floor(Number(args?.limit) || 50)));
  const closed = args?.include_closed === true;
  const where = ['b.account_id = ?'];
  const binds: unknown[] = [auth.accountId];
  if (!closed) where.push("b.review_state NOT IN ('completed', 'abandoned')");
  // instr, not LIKE: D1 refuses a LIKE pattern over 50 bytes, and a title with "·" or a long fair name passes that.
  if (title) { where.push('instr(lower(b.title), lower(?)) > 0'); binds.push(title); }
  const rows = await env.DB.prepare(
    `SELECT b.id, b.title, b.review_state, b.analysis_state, b.journey_id, b.created_at, b.updated_at,
       (SELECT COUNT(*) FROM curate_import_sources s WHERE s.batch_id = b.id AND s.account_id = b.account_id) AS sources,
       (SELECT COUNT(*) FROM curate_import_items i WHERE i.batch_id = b.id AND i.account_id = b.account_id) AS items
     FROM curate_import_batches b WHERE ${where.join(' AND ')}
     ORDER BY b.created_at DESC LIMIT ?`,
  ).bind(...binds, limit).all<Record<string, unknown>>();
  const imports = rows.results ?? [];
  return { imports, shown: imports.length };
}

export const intakeListTools: ToolModule = {
  area: 'intake-list',
  defs,
  handlers: { intake_list: toolIntakeList },
};
