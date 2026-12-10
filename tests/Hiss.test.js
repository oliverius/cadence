import test from "node:test";
import assert from "node:assert/strict";
import { HissDetector, bandPower } from "../src/Hiss.js";
import { envelopeLevels, voicedSpan } from "../src/Envelope.js";

const DT = 0.02;
const QUIET = { low: 1e-6, high: 1e-7 };
const HISS = { low: 1e-6, high: 1e-3 };
const VOICE = { low: 1e-2, high: 1e-3 };

/** @param {HissDetector} d @param {{ low: number, high: number }} input @param {number} seconds */
function feed(d, input, seconds) {
  let state;
  for (let t = 0; t < seconds - 1e-9; t += DT) state = d.update(input.low, input.high, DT);
  return state;
}

test("band power sums the bins in the band", () => {
  const db = [0, 0, 10, 10, 0];
  assert.equal(bandPower(db, 1000, 2000, 3000), 20);
});

test("measures a sustained hiss", () => {
  const d = new HissDetector();
  feed(d, QUIET, 1);
  const during = feed(d, HISS, 4);
  assert.ok(during.hissing);
  assert.ok(Math.abs(during.seconds - 4) < 0.05, `${during.seconds}`);
  const after = feed(d, QUIET, 1);
  assert.ok(!after.hissing);
  assert.ok(Math.abs(after.seconds - 4) < 0.05, "keeps the length, without the trailing gap");
});

test("a short wobble doesn't end the hiss", () => {
  const d = new HissDetector();
  feed(d, QUIET, 1);
  feed(d, HISS, 2);
  feed(d, QUIET, 0.1);
  const state = feed(d, HISS, 2);
  assert.ok(state.hissing);
  assert.ok(Math.abs(state.seconds - 4.1) < 0.05, `${state.seconds}`);
});

test("silent frames from a just-opened mic don't set the floor", () => {
  const d = new HissDetector();
  feed(d, { low: 0, high: 0 }, 0.2);
  feed(d, QUIET, 3);
  feed(d, HISS, 3);
  const after = feed(d, QUIET, 1);
  assert.ok(!after.hissing);
  assert.ok(Math.abs(after.seconds - 3) < 0.05, `${after.seconds}`);
});

test("near-silent startup frames don't make room quiet look like a hiss", () => {
  const d = new HissDetector();
  d.update(1e-13, 7e-14, DT); // what Chrome's analyser gave on its first real frame
  assert.ok(!feed(d, QUIET, 3).hissing);
  feed(d, HISS, 2);
  const after = feed(d, QUIET, 1);
  assert.ok(!after.hissing);
  assert.ok(Math.abs(after.seconds - 2) < 0.05, `${after.seconds}`);
});

test("voice is not a hiss, nor is a click", () => {
  const d = new HissDetector();
  feed(d, QUIET, 1);
  assert.ok(!feed(d, VOICE, 2).hissing);
  assert.ok(!feed(d, HISS, 0.06).hissing);
});

test("envelope levels sit on the quiet floor", () => {
  const levels = envelopeLevels([0.001, 0.001, 0.001, 0.1, 0.1, 0.1, 0.001, 0.001, 0.001, 0.001]);
  assert.equal(levels.length, 10);
  assert.equal(levels[0], 0);
  assert.ok(levels[4] > 0.9);
  assert.deepEqual(envelopeLevels([]), []);
});

test("voiced span trims the quiet ends, with padding", () => {
  const levels = [0, 0, 0, 0, 0, 0.8, 0.9, 0, 0.7, 0, 0, 0];
  const span = voicedSpan(levels, 1, 0.3, 0.5);
  assert.deepEqual(span, { start: 4.5, end: 9.5 });
  assert.deepEqual(voicedSpan([0, 0], 1), { start: 0, end: 2 });
});
