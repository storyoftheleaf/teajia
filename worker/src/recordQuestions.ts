// Small questions about a shop's own records that only its owner can answer:
// what a wrapper says, whether a tea is raw or ripe. Adrian (2026-12-24):
// "There should be a spot inside of the your table that has me handle these
// rather than here." An agent asks (mcpTools/recordQuestionTools.ts), the
// owner answers in Needs you on Your Table, and an agent puts the answer into
// the record and closes the question. An answer changes no record by itself.
import type { RecordQuestion } from '../../src/lib/recordQuestionTypes';

type Db = { DB: D1Database };
type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;

/** The longest answer kept; a sentence or two, not a story (that is a tea note). */
export const ANSWER_MAX = 500;
/** An answer stays on the page this long, so a wrong tap can be changed. */
const CHANGEABLE_FOR = '-10 minutes';

export interface QuestionInput {
  about: string;
  question: string;
  why: string | null;
  options: string[];
  whenAnswered: string | null;
  productId: string | null;
}

interface AgentQuestionRow {
  id: string; product_id: string | null; about: string; question: string; options: string;
  when_answered: string | null; asked_at: string; answer: string | null; answered_at: string | null;
}

const readOptions = (stored: string): string[] => JSON.parse(stored) as string[];

/** Leaves a question for the shop's owner. The same question about the same thing, still open, is not asked twice. */
export async function askRecordQuestion(env: Db, accountId: string, input: QuestionInput): Promise<{ id: string; already_asked: boolean }> {
  const open = await env.DB.prepare(
    `SELECT id FROM record_questions
      WHERE account_id = ? AND closed_at IS NULL AND lower(about) = lower(?) AND lower(question) = lower(?)`,
  ).bind(accountId, input.about, input.question).first<{ id: string }>();
  if (open) return { id: open.id, already_asked: true };
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO record_questions (id, account_id, product_id, about, question, why, options, when_answered)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, accountId, input.productId, input.about, input.question, input.why, JSON.stringify(input.options), input.whenAnswered).run();
  return { id, already_asked: false };
}

/** Every question not yet closed, the answered ones first: those are ready to act on. */
export async function listRecordQuestions(env: Db, accountId: string) {
  const rows = await env.DB.prepare(
    `SELECT id, product_id, about, question, options, when_answered, asked_at, answer, answered_at
       FROM record_questions WHERE account_id = ? AND closed_at IS NULL
      ORDER BY answered_at IS NULL, asked_at`,
  ).bind(accountId).all<AgentQuestionRow>();
  const all = (rows.results ?? []).map(row => ({ ...row, options: readOptions(row.options) }));
  return { answered: all.filter(row => row.answer !== null), waiting: all.filter(row => row.answer === null) };
}

/** Takes a question off for good: its answer is in the record, or it no longer needs asking. */
export async function closeRecordQuestion(env: Db, accountId: string, id: string): Promise<boolean> {
  const done = await env.DB.prepare(
    `UPDATE record_questions SET closed_at = datetime('now') WHERE id = ? AND account_id = ? AND closed_at IS NULL`,
  ).bind(id, accountId).run();
  return done.meta.changes > 0;
}

/** The person owns the open shop `account` names: nobody else sees or answers its questions. */
const OWNED_BY = (account: string) => `EXISTS (SELECT 1 FROM accounts o
    JOIN account_members m ON m.account_id = o.id AND m.role = 'owner' AND m.status = 'active'
   WHERE o.id = ${account} AND o.status = 'active' AND m.user_id = ?)`;

/** What Your Table shows the owner: every open question, and one just answered while it can still be changed. */
export async function readMyRecordQuestions(db: D1Database, userId: string): Promise<RecordQuestion[]> {
  const rows = await db.prepare(
    `SELECT q.id, q.about, q.question, q.why, q.options, q.answer, p.image_url AS photo
       FROM record_questions q
       LEFT JOIN products p ON p.id = q.product_id AND p.account_id = q.account_id
      WHERE q.closed_at IS NULL AND ${OWNED_BY('q.account_id')}
        AND (q.answered_at IS NULL OR q.answered_at > datetime('now', '${CHANGEABLE_FOR}'))
      ORDER BY q.asked_at
      LIMIT 30`,
  ).bind(userId).all<Omit<RecordQuestion, 'options'> & { options: string }>();
  return (rows.results ?? []).map(row => ({ ...row, options: readOptions(row.options) }));
}

export function recordQuestionRoutes<E extends Db>(deps: {
  requireUser: (request: Request, env: E) => Promise<{ userId: string } | { error: Response }>;
}): [string, string, Handler<E>][] {
  // An empty answer opens the question again.
  const answer: Handler<E> = async (request, env, params) => {
    const user = await deps.requireUser(request, env);
    if ('error' in user) return user.error;
    const body = await request.json<{ answer?: unknown }>().catch(() => null);
    if (!body || typeof body.answer !== 'string') return Response.json({ error: 'An answer is needed.' }, { status: 400 });
    const words = body.answer.trim();
    if (words.length > ANSWER_MAX) return Response.json({ error: `Keep it under ${ANSWER_MAX} letters.` }, { status: 400 });
    const saved = await env.DB.prepare(
      `UPDATE record_questions
          SET answer = ?, answered_by = ?, answered_at = CASE WHEN ? THEN datetime('now') END
        WHERE id = ? AND closed_at IS NULL AND ${OWNED_BY('record_questions.account_id')}`,
    ).bind(words || null, words ? user.userId : null, words ? 1 : 0, params.questionId, user.userId).run();
    if (!saved.meta.changes) return Response.json({ error: 'This question is no longer open.' }, { status: 404 });
    return Response.json({ ok: true });
  };
  return [['POST', '/api/me/questions/:questionId/answer', answer]];
}
