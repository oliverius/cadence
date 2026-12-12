import test from "node:test";
import assert from "node:assert/strict";
import { PracticeLog, summarise, toCsv } from "../src/PracticeLog.js";

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
}

const attempt = (over = {}) => ({
  time: "2026-12-10T09:00:00.000Z",
  breaths: 3,
  sentence: "dog",
  text: "After school, I usually walk the dog.",
  activity: "practice",
  completed: true,
  seconds: 12.34,
  ...over,
});

test("keeps attempts across instances, and clears them", () => {
  const storage = memoryStorage();
  new PracticeLog(storage).add(attempt());
  new PracticeLog(storage).add(attempt({ activity: "record" }));
  assert.equal(new PracticeLog(storage).all().length, 2);
  new PracticeLog(storage).clear();
  assert.deepEqual(new PracticeLog(storage).all(), []);
});

test("drops invalid attempts and bad data", () => {
  const storage = memoryStorage({ "oliverius.cadence.log": JSON.stringify([attempt(), attempt({ activity: "listen" }), 7]) });
  assert.equal(new PracticeLog(storage).all().length, 1);
  new PracticeLog(storage).add(attempt({ seconds: -1 }));
  assert.equal(new PracticeLog(storage).all().length, 1);
  assert.deepEqual(new PracticeLog(memoryStorage({ "oliverius.cadence.log": "not json" })).all(), []);
  assert.deepEqual(new PracticeLog(null).all(), []);
});

test("summarises the last week and all time by breaths", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  const s = summarise(
    [
      attempt(),
      attempt({ activity: "record", breaths: 2 }),
      attempt({ completed: false }),
      attempt({ time: "2026-11-01T09:00:00Z", breaths: 2 }),
    ],
    now,
  );
  assert.equal(s.weekRead, 2);
  assert.equal(s.weekRecorded, 1);
  assert.deepEqual(s.byBreaths, { 2: 2, 3: 1 });
});

test("writes CSV with quoted cells and no formulas", () => {
  const time = new Date(2026, 11, 10, 9, 5, 7).toISOString();
  const csv = toCsv([attempt({ time, text: '=cmd "hi"', completed: false })]);
  const [header, row] = csv.trimEnd().split("\r\n");
  assert.equal(header, '"time","breaths","sentence_id","sentence","activity","completed","seconds"');
  assert.equal(row, `"2026-12-10 09:05:07","3","dog","'=cmd ""hi""","practice","no","12.3"`);
});
