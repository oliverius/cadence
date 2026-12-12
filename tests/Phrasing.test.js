import test from "node:test";
import assert from "node:assert/strict";
import { countSyllables, parsePhrased } from "../src/Phrasing.js";

test("counts syllables of everyday words", () => {
  const expected = {
    the: 1, dog: 1, walked: 1, changed: 1, leaves: 1, quickly: 2, people: 2, table: 2,
    travelled: 2, wanted: 2, today: 2, favourite: 3, history: 3, library: 3, wonderful: 3,
    dioxide: 3, interesting: 4, industrial: 4, revolution: 4, celebrated: 4,
    experiment: 4, photosynthesis: 5,
  };
  for (const [word, syllables] of Object.entries(expected)) {
    assert.equal(countSyllables(word), syllables, word);
  }
});

test("ignores punctuation and case", () => {
  assert.equal(countSyllables("Manchester,"), 3);
  assert.equal(countSyllables("..."), 0);
});

test("splits at breath marks", () => {
  const chunks = parsePhrased("Today, / I am interested in going to the cinema.");
  assert.deepEqual(chunks.map((c) => c.words.map((w) => w.text).join(" ")), [
    "Today,",
    "I am interested in going to the cinema.",
  ]);
  assert.equal(chunks[0].syllables, 2);
});

test("ignores empty chunks from stray marks", () => {
  assert.equal(parsePhrased(" / one / / two / ").length, 2);
});
