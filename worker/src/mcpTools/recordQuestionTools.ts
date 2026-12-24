import type { ToolModule, ToolHandler } from './registry';
import { askRecordQuestion, closeRecordQuestion, listRecordQuestions } from '../recordQuestions';

// Questions about the shop's records that only its owner can answer, asked on
// Your Table instead of in a chat (Adrian, 2026-12-24). All three are one step:
// a question and its closing change nothing about any tea.

const LONGEST = { about: 60, question: 140, why: 240, when_answered: 400, option: 24 } as const;
const MOST_OPTIONS = 4;

const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const ask: ToolHandler = async (env, auth, args) => {
  const about = words(args?.about);
  const question = words(args?.question);
  const why = words(args?.why);
  const whenAnswered = words(args?.when_answered);
  if (!about || !question) return { error: 'about_and_question_needed', message: 'Say what it is about and the question itself.' };
  const options: string[] = (Array.isArray(args?.options) ? args.options : []).map(words).filter(Boolean);
  const tooLong = (Object.entries({ about, question, why, when_answered: whenAnswered }) as Array<[keyof typeof LONGEST, string]>)
    .find(([field, text]) => text.length > LONGEST[field]);
  if (tooLong) return { error: 'too_long', message: `Keep ${tooLong[0]} to ${LONGEST[tooLong[0]]} characters.` };
  if (options.length > MOST_OPTIONS || options.some(option => option.length > LONGEST.option)) {
    return { error: 'options_too_many_or_long', message: `At most ${MOST_OPTIONS} options of ${LONGEST.option} characters; the owner can always write their own answer.` };
  }
  const productId = words(args?.product_id) || null;
  if (productId) {
    const tea = await env.DB.prepare('SELECT id FROM products WHERE id = ? AND account_id = ?').bind(productId, auth.accountId).first();
    if (!tea) return { error: 'tea_not_found', message: 'No tea with that product_id in this shop. Find it with search_tea.' };
  }
  return askRecordQuestion(env, auth.accountId, { about, question, why: why || null, options, whenAnswered: whenAnswered || null, productId });
};

const list: ToolHandler = (env, auth) => listRecordQuestions(env, auth.accountId);

const close: ToolHandler = async (env, auth, args) => {
  const closed = await closeRecordQuestion(env, auth.accountId, words(args?.question_id));
  return closed ? { closed: true } : { error: 'question_not_open', message: 'No open question with that id. Read list_owner_questions.' };
};

export const recordQuestionTools: ToolModule = {
  area: 'Questions for the owner',
  defs: [{
    name: 'ask_owner_question',
    scope: 'catalog:write',
    description: 'Leave one small question about the shop\'s records for its owner to answer on Your Table, instead of asking in chat: what a wrapper says, whether a tea is raw or ripe. Only for a fact the owner alone can know; settle names and writing yourself, and look for the answer in the records and photographs first. Asks at once, no confirmation, and changes no record. The same open question is not asked twice.',
    inputSchema: {
      type: 'object',
      properties: {
        about: { type: 'string', description: 'What it is about in a few words, usually the tea\'s name. Up to 60 characters.' },
        question: { type: 'string', description: 'The question in plain words, with what is asked first, because a phone shows about 25 characters until it is opened: "Pasha or Yiwu on the wrapper?" Up to 140 characters.' },
        why: { type: 'string', description: 'One sentence on what to look at or why it matters. Up to 240 characters.' },
        options: { type: 'array', items: { type: 'string' }, description: 'Up to four ready answers to tap, 24 characters each. The owner can always write another.' },
        product_id: { type: 'string', description: 'The tea it is about, from search_tea; its photograph shows beside the question.' },
        when_answered: { type: 'string', description: 'For the agent who reads the answer later: what to change for each answer, and where. The owner does not see it.' },
      },
      required: ['about', 'question'],
      additionalProperties: false,
    },
  }, {
    name: 'list_owner_questions',
    // Owner tier: the owner's answers are theirs, so a staff or viewer key never reads them.
    scope: 'catalog:write',
    annotations: { readOnlyHint: true },
    description: 'Questions left for the owner on Your Table. answered: the owner\'s words are in, with when_answered saying what to do; put the answer into the record with the usual tools, then close_owner_question. waiting: not answered yet, so do not ask again. Reads only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  }, {
    name: 'close_owner_question',
    scope: 'catalog:write',
    description: 'Take a question off Your Table for good, once its answer is in the record or it no longer needs asking. Changes nothing about any tea.',
    inputSchema: {
      type: 'object',
      properties: { question_id: { type: 'string', description: 'From list_owner_questions.' } },
      required: ['question_id'],
      additionalProperties: false,
    },
  }],
  handlers: { ask_owner_question: ask, list_owner_questions: list, close_owner_question: close },
};
