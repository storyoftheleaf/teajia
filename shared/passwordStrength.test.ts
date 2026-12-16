import { describe, expect, it } from 'vitest';
import { PASSWORD_MIN_LENGTH, passwordProblem } from './passwordStrength';

describe('passwordProblem', () => {
  it('refuses short passwords', () => {
    expect(passwordProblem('a'.repeat(PASSWORD_MIN_LENGTH - 1))).toMatch(/at least/);
  });
  it('refuses the passwords guessers try first', () => {
    for (const p of ['password123', 'Password1!', 'qwertyuiop', 'aaaaaaaaaaaa', '1234567890', 'abcdefghij', 'teajia2026']) {
      expect(passwordProblem(p), p).not.toBeNull();
    }
  });
  it('refuses the person\'s own name, username or email', () => {
    expect(passwordProblem('technicianofthesacred', { username: 'technicianofthesacred' })).toMatch(/your name/);
    expect(passwordProblem('meichen123', { email: 'meichen@example.com' })).toMatch(/your name/);
  });
  it('accepts a few remembered words', () => {
    expect(passwordProblem('quiet river oolong')).toBeNull();
    expect(passwordProblem('correct horse battery', { username: 'mei' })).toBeNull();
  });
});
