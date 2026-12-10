// @ts-check

/**
 * A sentence written with breath marks, e.g. "After school, / I usually walk the dog.",
 * parsed into the chunks said on one breath.
 *
 * @typedef {{ text: string, syllables: number, long: boolean }} Word
 * @typedef {{ words: Word[], syllables: number }} Chunk
 */

/** Words of this many syllables are drawn as "say it whole". */
export const LONG_WORD_SYLLABLES = 3;

/** @param {string} marked @returns {Chunk[]} */
export function parsePhrased(marked) {
  return marked
    .split("/")
    .map((part) => part.trim().split(/\s+/).filter(Boolean))
    .filter((texts) => texts.length > 0)
    .map((texts) => {
      const words = texts.map((text) => {
        const syllables = countSyllables(text);
        return { text, syllables, long: syllables >= LONG_WORD_SYLLABLES };
      });
      return { words, syllables: words.reduce((sum, word) => sum + word.syllables, 0) };
    });
}

/**
 * English syllables by vowel groups, with the common silent endings. A heuristic: right for
 * most everyday words, off by one for some (museum, reaction). Good enough to flag long words
 * and to size breath groups, where a syllable either way doesn't matter.
 * @param {string} word
 */
export function countSyllables(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;

  // "u" after "q" is a consonant (quick, question).
  w = w.replace(/qu/g, "q");
  const groups = w.match(/[aeiouy]+/g) ?? [];
  let count = groups.length;

  // "ia" and "io" are usually two syllables (dioxide, industrial), except in -tion, -sion, -cian.
  count += (w.match(/[^tsc]i[ao]/g) ?? []).length;

  // Silent final e (time, leaves), but not after consonant + l (table, people).
  if (/[^aeiouy]e$/.test(w) && !/[^aeiouy]le$/.test(w)) count--;
  else if (/[^aeiouy]es$/.test(w) && !/(s|x|z|ch|sh|c|g)es$/.test(w)) count--;
  // -ed is silent except after t or d (walked, changed; but wanted, visited).
  else if (/[^aeiouytd]ed$/.test(w)) count--;

  return Math.max(1, count);
}
