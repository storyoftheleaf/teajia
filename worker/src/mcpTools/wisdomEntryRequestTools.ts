import type { ToolModule, ToolHandler } from './registry';
import { readWisdomEntryRequests } from '../wisdomEntryRequests';

// "Write it now" on the Stock page leaves a request for a tea's About this tea
// (its Tea Wisdom entry; Adrian, 2026-12-16: "easy to activate and write it out
// rather than waiting forever"). The writing agents read the open ones here,
// run /tea-wisdom for each, ship the entry, and then put the teas he asked for
// on the shop with set_tea_visibility. His tap is his word for that tea: the
// chain ships its entry without waiting for "push". Reads only.

const handler: ToolHandler = async (env, auth) => readWisdomEntryRequests(env, auth.accountId);

export const wisdomEntryRequestTools: ToolModule = {
  area: 'Tea Wisdom entries asked for',
  defs: [{
    name: 'wisdom_entry_requests',
    scope: 'inventory:read',
    description: 'The teas Adrian pressed "Write it now" on: to_write (no About this tea yet: run /tea-wisdom for each and ship its entry; his tap is his word to ship it) and ready_to_list (entry shipped and he asked for the tea to go on the shop once ready: put it on with set_tea_visibility). Each with product id, name, Chinese name, type and when he asked. Reads only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  }],
  handlers: { wisdom_entry_requests: handler },
};
