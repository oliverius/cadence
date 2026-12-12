import { test } from "node:test";
import assert from "node:assert/strict";
import { PauseDetector, PAUSE_SECONDS } from "../src/Pause.js";

const DT = 0.02;
const ROOM = 0.001;
const VOICE = 0.05;

/** Feeds `seconds` of one level; returns the times (from the start of this call) it fired. */
function feed(detector, rms, seconds) {
  const fired = [];
  for (let t = 0; t < seconds - 1e-9; t += DT) if (detector.update(rms, DT)) fired.push(t);
  return fired;
}

/** A detector that has heard the countdown's quiet room. */
function warmed() {
  const d = new PauseDetector();
  feed(d, ROOM, 3);
  return d;
}

test("speaking, then quiet for the pause, ends the group once", () => {
  const d = warmed();
  assert.deepEqual(feed(d, VOICE, 1.5), []);
  const fired = feed(d, ROOM, 3);
  assert.equal(fired.length, 1);
  assert.ok(Math.abs(fired[0] - PAUSE_SECONDS) < 2 * DT);
});

test("a shorter pause inside a group doesn't end it", () => {
  const d = warmed();
  feed(d, VOICE, 1);
  assert.deepEqual(feed(d, ROOM, 0.5), []);
  feed(d, VOICE, 1);
  assert.equal(feed(d, ROOM, 1).length, 1);
});

test("quiet before she speaks never ends a group", () => {
  const d = warmed();
  assert.deepEqual(feed(d, ROOM, 5), []);
});

test("a breath in, quieter than speech, doesn't count as speaking", () => {
  const d = warmed();
  feed(d, ROOM * 4, 0.6); // +12 dB
  assert.deepEqual(feed(d, ROOM, 2), []);
});

test("a short bump doesn't count as a group", () => {
  const d = warmed();
  feed(d, VOICE, 0.1);
  assert.deepEqual(feed(d, ROOM, 2), []);
});

test("silent analyser frames don't set the floor", () => {
  const d = new PauseDetector();
  feed(d, 0, 1);
  assert.equal(d.floor, 0);
  feed(d, ROOM, 1);
  assert.equal(d.floor, ROOM);
});

test("next() forgets speech in progress", () => {
  const d = warmed();
  feed(d, VOICE, 1);
  d.next();
  assert.deepEqual(feed(d, ROOM, 2), []);
});
