// @ts-check

import { parsePhrased } from "./Phrasing.js";

/**
 * The reading levels, from `sentences.json`: one level per number of breaths in a sentence.
 *
 * @typedef {import("./Phrasing.js").Chunk} Chunk
 * @typedef {{ id: string, text: string, plain: string, chunks: Chunk[] }} Sentence
 * @typedef {{ breaths: number, sentences: Sentence[] }} Level
 */

/** @param {unknown} data @returns {Level[]} */
export function parseLevels(data) {
  const levels = /** @type {{ levels?: unknown }} */ (data)?.levels;
  if (!Array.isArray(levels)) throw new Error("sentences: no levels");
  return levels.map((level) => {
    const { breaths, sentences } = level ?? {};
    if (!Number.isInteger(breaths) || !Array.isArray(sentences)) throw new Error("sentences: bad level");
    return {
      breaths,
      sentences: sentences.map((s) => {
        if (typeof s?.id !== "string" || typeof s?.text !== "string") throw new Error("sentences: bad sentence");
        const chunks = parsePhrased(s.text);
        const plain = chunks.map((c) => c.words.map((w) => w.text).join(" ")).join(" ");
        return { id: s.id, text: s.text, plain, chunks };
      }),
    };
  });
}

/** @param {string} url */
export async function loadLevels(url = "sentences.json") {
  const response = await fetch(url, { cache: "no-cache" });
  return parseLevels(await response.json());
}
