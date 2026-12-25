/**
 * "This column holds these words", with any capital letters.
 *
 * D1 refuses a LIKE pattern longer than 50 bytes, which is a long sentence in
 * English but only sixteen characters of Chinese, and the whole search fails.
 * instr has no such limit, and a % or _ in the words is just a character.
 * `words` is the bound mark, bare text with no % around it.
 */
export const holdsText = (column: string, words = '?') =>
  `instr(lower(COALESCE(${column}, '')), lower(${words})) > 0`;
