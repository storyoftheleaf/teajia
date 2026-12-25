import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { couldNotLoad, isPassingFailure, untilItLoads } from './keepTrying';

const failed = (error: unknown, errorUpdateCount = 1) =>
  untilItLoads({ state: { status: 'error', error, errorUpdateCount } });

describe('a load that did not get through', () => {
  it('is tried again: no answer, a server fault, a busy site', () => {
    for (const error of [new TypeError('Failed to fetch'), new Error('Request timed out. Please try again.'),
      new ApiError('x', 503), new ApiError('x', 429), new ApiError('x', 401), new ApiError('cut off', 200)]) expect(isPassingFailure(error)).toBe(true);
  });
  it('is not confused with a real no', () => {
    for (const status of [400, 403, 404, 409]) {
      expect(isPassingFailure(new ApiError('no', status))).toBe(false);
      expect(failed(new ApiError('no', status))).toBe(false);
    }
  });
  it('is not tried again when the server says another try will not help', () => {
    expect(isPassingFailure(new ApiError('x', 503, { code: 'database_read_budget_exceeded' }))).toBe(false);
    expect(isPassingFailure(new ApiError('x', 503, { retryable: false }))).toBe(false);
  });
  it('spaces the tries out, never past fifteen seconds, and stops once answered', () => {
    const drop = new TypeError('Failed to fetch');
    expect([1, 2, 3, 4, 5, 50].map(n => failed(drop, n))).toEqual([1_000, 2_000, 4_000, 8_000, 15_000, 15_000]);
    expect(untilItLoads({ state: { status: 'success', error: null, errorUpdateCount: 3 } })).toBe(false);
  });
});

describe('couldNotLoad', () => {
  it('never reads a server fault as gone, even one not worth retrying', () => {
    expect(couldNotLoad(new ApiError('spent', 503, { retryable: false }))).toBe(true);
    expect(couldNotLoad(new ApiError('gone', 404))).toBe(false);
  });
});
