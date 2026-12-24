import { afterEach, beforeEach, expect, it } from 'vitest';
import { myNeedsYouRoutes } from '../src/myNeedsYou';
import { recordQuestionRoutes } from '../src/recordQuestions';
import { recordQuestionTools } from '../src/mcpTools/recordQuestionTools';
import type { MyNeedsYou } from '../../src/lib/myNeedsYouTypes';
import { seedIdentity, SqliteD1 } from './helpers/sqliteD1';

// Adrian, 2026-12-24: "There should be a spot inside of the your table that has
// me handle these rather than here." An agent asks, only the shop's owner sees
// and answers, an agent reads the answer and closes it.

let db: SqliteD1;
const requireUser = async (request: Request) => ({ userId: request.headers.get('Test-User')! });
const [[, , read]] = myNeedsYouRoutes<{ DB: D1Database }>({ requireUser });
const [[, , answer]] = recordQuestionRoutes<{ DB: D1Database }>({ requireUser });
const env = () => ({ DB: db as unknown as D1Database });

const needs = async (user: string) =>
  (await read(new Request('https://t.test/', { headers: { 'Test-User': user } }), env(), {})).json() as Promise<MyNeedsYou>;
const say = (user: string, questionId: string, words: unknown) =>
  answer(new Request('https://t.test/', { method: 'POST', headers: { 'Test-User': user }, body: JSON.stringify({ answer: words }) }), env(), { questionId });
const tool = (name: string, args: object = {}, accountId = 'shop-a') =>
  recordQuestionTools.handlers[name](env() as never, { accountId } as never, args) as Promise<any>;
const WRAPPER = {
  about: 'Xiniu Tang Gushu', question: 'Does the wrapper say Pasha or Yiwu?', options: ['帕沙 Pasha', '易武 Yiwu'],
  product_id: 'xiniu', when_answered: 'Set the origin.',
};

beforeEach(() => {
  db = new SqliteD1('migrations');
  seedIdentity(db, { userId: 'maya', accountId: 'shop-a' });
  seedIdentity(db, { userId: 'ana', accountId: 'shop-b' });
  db.exec(`
    INSERT INTO products (id, account_id, product_name, type, image_url) VALUES ('xiniu', 'shop-a', 'Xiniu Tang Gushu', 'Sheng Puer', '/x.webp');
    UPDATE account_members SET role = 'owner', status = 'active';
  `);
});
afterEach(() => db.close());

it('shows a question to the owner of that shop only, with the tea\'s photograph and without the agent\'s note', async () => {
  const { id } = await tool('ask_owner_question', WRAPPER);
  const mine = await needs('maya');
  expect(mine.questions).toEqual([{ id, about: WRAPPER.about, question: WRAPPER.question, why: null, options: WRAPPER.options, answer: null, photo: '/x.webp' }]);
  expect(mine.waiting).toBe(0);
  expect((await needs('ana')).questions).toEqual([]);
  db.exec(`UPDATE account_members SET role = 'staff' WHERE user_id = 'maya'`);
  expect((await needs('maya')).questions).toEqual([]);
});

it('keeps the owner\'s answer, lets it be changed or taken back, and gives it to the agent', async () => {
  const { id } = await tool('ask_owner_question', WRAPPER);
  expect((await say('ana', id, 'Yiwu')).status).toBe(404);
  expect((await say('maya', id, '易武 Yiwu')).status).toBe(200);
  expect((await say('maya', id, '帕沙 Pasha')).status).toBe(200);
  expect((await needs('maya')).questions[0].answer).toBe('帕沙 Pasha');
  expect(await tool('list_owner_questions')).toMatchObject({ waiting: [], answered: [{ id, answer: '帕沙 Pasha', when_answered: 'Set the origin.', product_id: 'xiniu' }] });
  await say('maya', id, '');
  expect(await tool('list_owner_questions')).toMatchObject({ waiting: [{ id }], answered: [] });
});

it('leaves the page once the answer has settled, and for good once closed', async () => {
  const { id } = await tool('ask_owner_question', WRAPPER);
  await say('maya', id, '帕沙 Pasha');
  db.exec(`UPDATE record_questions SET answered_at = datetime('now', '-11 minutes')`);
  expect((await needs('maya')).questions).toEqual([]);
  expect(await tool('close_owner_question', { question_id: id }, 'shop-b')).toMatchObject({ error: 'question_not_open' });
  expect(await tool('close_owner_question', { question_id: id })).toEqual({ closed: true });
  expect(await tool('list_owner_questions')).toEqual({ waiting: [], answered: [] });
  expect((await say('maya', id, 'Yiwu')).status).toBe(404);
});

it('does not ask the same open question twice, and refuses another shop\'s tea or too much text', async () => {
  const first = await tool('ask_owner_question', WRAPPER);
  expect(await tool('ask_owner_question', WRAPPER)).toEqual({ id: first.id, already_asked: true });
  expect(await tool('ask_owner_question', WRAPPER, 'shop-b')).toMatchObject({ error: 'tea_not_found' });
  expect(await tool('ask_owner_question', { ...WRAPPER, question: 'x'.repeat(141) })).toMatchObject({ error: 'too_long' });
  expect(await tool('ask_owner_question', { about: 'A tea' })).toMatchObject({ error: 'about_and_question_needed' });
  expect((await say('maya', first.id, 'x'.repeat(501))).status).toBe(400);
});
