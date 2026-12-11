import test from "node:test";
import assert from "node:assert/strict";
import { Settings } from "../src/Settings.js";

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data };
}

test("defaults without storage", () => {
  const settings = new Settings("k", null);
  assert.equal(settings.get("level"), 1);
  assert.equal(settings.get("boxSeconds"), 4);
  assert.equal(settings.get("voice"), 1);
  assert.equal(settings.get("breath"), 1);
  settings.set("level", 3);
});

test("remembers valid values", () => {
  const storage = memoryStorage();
  new Settings("k", storage).set("level", 4);
  new Settings("k", storage).set("voice", 0);
  new Settings("k", storage).set("breath", 0);
  assert.equal(new Settings("k", storage).get("level"), 4);
  assert.equal(new Settings("k", storage).get("voice"), 0);
  assert.equal(new Settings("k", storage).get("breath"), 0);
});

test("rejects invalid values and bad data", () => {
  const storage = memoryStorage({ k: '{"level": 9, "outSeconds": 7}' });
  const settings = new Settings("k", storage);
  assert.equal(settings.get("level"), 1);
  assert.equal(settings.get("outSeconds"), 6);
  settings.set("boxRounds", 4);
  assert.equal(settings.get("boxRounds"), 5);
  assert.equal(new Settings("k", memoryStorage({ k: "not json" })).get("level"), 1);
});
