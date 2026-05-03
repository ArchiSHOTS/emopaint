export const MAX_MOOD_WORDS = 40;

/** Word count for display — whitespace separates words; spaces are never counted as words. */
export function countWords(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  return t.split(/\s+/).length;
}

/**
 * One consecutive space only; never trims away a single trailing space the user is typing.
 * If word count exceeds `maxWords`, keeps only the first `maxWords` words (single spaces between).
 */
export function normalizeMoodNote(text: string, maxWords: number): string {
  let s = text.replace(/ {2,}/g, ' ');
  const t = s.trim();
  const words = t === '' ? [] : t.split(/\s+/);
  if (words.length > maxWords) {
    return words.slice(0, maxWords).join(' ');
  }
  return s;
}
