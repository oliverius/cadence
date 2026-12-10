import test from "node:test";
import assert from "node:assert/strict";
import { boxPattern, phaseAt, speechPattern, totalSeconds } from "../src/Breathing.js";

test("box breathing goes in, hold, out, hold", () => {
  const box = boxPattern(4, 2);
  assert.equal(totalSeconds(box), 32);
  assert.deepEqual([0, 4, 8, 12].map((t) => phaseAt(box, t).phase.kind), ["in", "hold", "out", "hold"]);
  const m = phaseAt(box, 5);
  assert.equal(m.index, 1);
  assert.equal(m.progress, 0.25);
  assert.equal(m.remaining, 3);
});

test("rounds repeat the cycle", () => {
  const box = boxPattern(4, 2);
  const m = phaseAt(box, 17);
  assert.equal(m.round, 1);
  assert.equal(m.phase.kind, "in");
});

test("stays at the end once done", () => {
  const box = boxPattern(3, 3);
  const m = phaseAt(box, 100);
  assert.ok(m.done);
  assert.equal(m.round, 2);
  assert.equal(m.index, 3);
  assert.equal(m.progress, 1);
  assert.equal(m.remaining, 0);
});

test("speech breathing is a short in and a long out", () => {
  const speech = speechPattern(8, 1);
  assert.equal(phaseAt(speech, 1).phase.kind, "in");
  const out = phaseAt(speech, 6);
  assert.equal(out.phase.kind, "out");
  assert.equal(out.progress, 0.5);
});
