/**
 * One rule for a new password, used by sign-up, change, reset and invite
 * pages and by the worker routes behind them (2026-12-16). Long beats clever:
 * ten characters at least, not one of the passwords every guesser tries
 * first, and not the person's own name, username or email.
 * Existing passwords keep working; the rule applies only when one is set.
 */
export const PASSWORD_MIN_LENGTH = 10;

export const PASSWORD_HINT = `At least ${PASSWORD_MIN_LENGTH} characters. A few words you will remember work well.`;

const COMMON = new Set([
  'password', 'password1', 'password12', 'password123', 'passw0rd', 'qwerty', 'qwertyuiop', 'qwerty123',
  'letmein', 'welcome', 'welcome1', 'admin', 'admin123', 'administrator', 'iloveyou', 'monkey', 'dragon',
  'football', 'baseball', 'sunshine', 'princess', 'trustno1', 'abc123', 'abcdefgh', 'abcdefghij',
  'teajia', 'teajia123', 'teajiateajia', 'greentea', 'blacktea', 'oolongtea', 'puerhtea', 'teatime', 'teaparty',
  'changeme', 'secret', 'login', 'master', 'superman', 'batman', '1q2w3e4r5t', '1qaz2wsx3edc', 'zaq12wsx',
]);

function plain(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isSequence(s: string): boolean {
  if (s.length < 4) return false;
  const codes = [...s].map((c) => c.charCodeAt(0));
  const step = codes[1] - codes[0];
  if (Math.abs(step) !== 1) return false;
  return codes.every((c, i) => i === 0 || c - codes[i - 1] === step);
}

/** Returns why the password is refused, in the page's words, or null when it is fine. */
export function passwordProblem(
  password: string,
  about: { email?: string | null; username?: string | null; name?: string | null } = {},
): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  const p = plain(password);
  if (new Set(password).size < 4 || /^\d+$/.test(password) || COMMON.has(p) || COMMON.has(p.replace(/\d+$/, '')) || isSequence(p)) {
    return 'That password is too easy to guess. Try a few words you will remember.';
  }
  const own = [about.username, about.email?.split('@')[0], about.email, about.name]
    .map((v) => plain(v ?? ''))
    .filter((v) => v.length >= 3);
  if (own.some((v) => p === v || (p.includes(v) && p.length - v.length < 4))) {
    return 'A password cannot be your name, username or email.';
  }
  return null;
}
