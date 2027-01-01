import { createLucideIcon } from 'lucide-react';

/**
 * The marks of Your Table's quick starts, one family with the teacup
 * (TeaCupIcon) and the person on the bar below: the same pen, few strokes,
 * nothing filled. Drawn on lucide's grid, so they take size, className and
 * strokeWidth like every other icon.
 */

/** A bill: two lines of teas, and the sum at the foot. */
export const BillMark = createLucideIcon('BillMark', [
  ['rect', { x: '5.5', y: '3.5', width: '13', height: '17', rx: '1', key: 'sheet' }],
  ['path', { d: 'M9 8h6', key: 'line-a' }],
  ['path', { d: 'M9 11.5h6', key: 'line-b' }],
  ['path', { d: 'M12.5 16.5H15', key: 'sum' }],
]);

/** A picked sprig: two leaves and a bud. */
export const SprigMark = createLucideIcon('SprigMark', [
  ['path', { d: 'M12 3c1.6 1.9 2.3 3.5 2.3 5S13.4 11.2 12 12.5C10.6 11.2 9.7 9.5 9.7 8S10.4 4.9 12 3z', key: 'bud' }],
  ['path', { d: 'M12 12.5V21', key: 'stem' }],
  ['path', { d: 'M12 17.5c-.5-3.2-3-5.2-7.5-5.5.3 3.9 3.1 6 7.5 5.5z', key: 'leaf-a' }],
  ['path', { d: 'M12 17.5c.5-3.2 3-5.2 7.5-5.5-.3 3.9-3.1 6-7.5 5.5z', key: 'leaf-b' }],
]);

/** An old round coin with its square window. */
export const CoinMark = createLucideIcon('CoinMark', [
  ['circle', { cx: '12', cy: '12', r: '8.5', key: 'coin' }],
  ['rect', { x: '9.5', y: '9.5', width: '5', height: '5', key: 'window' }],
]);

/** The voice: one tap and it listens. */
export const VoiceMark = createLucideIcon('VoiceMark', [
  ['rect', { x: '9.25', y: '3', width: '5.5', height: '10.5', rx: '2.75', key: 'mouth' }],
  ['path', { d: 'M5.75 11.5a6.25 6.25 0 0 0 12.5 0', key: 'cradle' }],
  ['path', { d: 'M12 17.75V21', key: 'stem' }],
]);

/** An invitation: an envelope closed with a seal. */
export const InvitationMark = createLucideIcon('InvitationMark', [
  ['rect', { x: '3.5', y: '5.5', width: '17', height: '13', rx: '1', key: 'envelope' }],
  ['path', { d: 'm4 6.5 6.3 5', key: 'flap-a' }],
  ['path', { d: 'm20 6.5-6.3 5', key: 'flap-b' }],
  ['circle', { cx: '12', cy: '12.75', r: '2', key: 'seal' }],
]);

/** The people you know: one person, and another just behind. */
export const PeopleMark = createLucideIcon('PeopleMark', [
  ['circle', { cx: '9', cy: '8', r: '3.5', key: 'head' }],
  ['path', { d: 'M2.75 19.5c0-3.6 2.7-6 6.25-6s6.25 2.4 6.25 6', key: 'shoulders' }],
  ['path', { d: 'M15.5 4.9a3.5 3.5 0 0 1 0 6.2', key: 'head-behind' }],
  ['path', { d: 'M17.75 14.1c2.2.8 3.5 2.7 3.5 5.4', key: 'shoulders-behind' }],
]);
