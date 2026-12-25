/** Names in a sentence: "Mei", "Mei and Sari", "Mei, Sari and Noah". */
export function listWords(list: string[]): string {
  return list.length <= 2 ? list.join(' and ') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}
