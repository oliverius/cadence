import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseLevels } from "../src/Levels.js";

const levels = parseLevels(JSON.parse(readFileSync(new URL("../src/sentences.json", import.meta.url), "utf8")));

test("five levels, from two to six breaths", () => {
  assert.deepEqual(levels.map((l) => l.breaths), [2, 3, 4, 5, 6]);
});

test("each sentence has as many breath groups as its level", () => {
  for (const level of levels) {
    assert.ok(level.sentences.length >= 4, `${level.breaths} breaths: too few sentences`);
    for (const s of level.sentences) assert.equal(s.chunks.length, level.breaths, s.text);
  }
});

test("breath groups stay short", () => {
  for (const level of levels) {
    for (const s of level.sentences) {
      for (const chunk of s.chunks) {
        const text = chunk.words.map((w) => w.text).join(" ");
        assert.ok(chunk.syllables <= 7, `"${text}" has ${chunk.syllables} syllables`);
      }
    }
  }
});

test("sentence ids are unique", () => {
  const ids = levels.flatMap((l) => l.sentences.map((s) => s.id));
  assert.equal(new Set(ids).size, ids.length);
});

test("plain text drops the breath marks", () => {
  assert.equal(levels[0].sentences[0].plain, "My favourite subject is history.");
});

test("rejects malformed data", () => {
  assert.throws(() => parseLevels({}));
  assert.throws(() => parseLevels({ levels: [{ breaths: 2, sentences: [{ text: "no id" }] }] }));
});
