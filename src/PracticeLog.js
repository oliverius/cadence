// @ts-check

import { safeLocalStorage } from "./Settings.js";

/**
 * What she has read: one entry per attempt at a sentence, practised or recorded, kept in
 * localStorage. "Read it to me" is never logged: listening first is part of learning, and
 * counting it would put pressure on not doing it. Raw attempts rather than totals, so a
 * spreadsheet can sum them any way later.
 *
 * @typedef {"practice" | "record"} Activity
 * @typedef {{ time: string, breaths: number, sentence: string, text: string, activity: Activity,
 *   completed: boolean, seconds: number }} Attempt
 */

const KEY = "oliverius.cadence.log";
const ACTIVITIES = ["practice", "record"];

/** @param {any} a @returns {a is Attempt} */
function valid(a) {
  return (
    a !== null &&
    typeof a === "object" &&
    typeof a.time === "string" &&
    Number.isFinite(Date.parse(a.time)) &&
    Number.isInteger(a.breaths) &&
    typeof a.sentence === "string" &&
    typeof a.text === "string" &&
    ACTIVITIES.includes(a.activity) &&
    typeof a.completed === "boolean" &&
    Number.isFinite(a.seconds) &&
    a.seconds >= 0
  );
}

export class PracticeLog {
  #storage;

  /** @param {Pick<Storage, "getItem" | "setItem" | "removeItem"> | null} storage */
  constructor(storage = safeLocalStorage()) {
    this.#storage = storage;
  }

  /** @returns {Attempt[]} */
  all() {
    try {
      const data = JSON.parse(this.#storage?.getItem(KEY) ?? "[]");
      return Array.isArray(data) ? data.filter(valid) : [];
    } catch {
      return [];
    }
  }

  /** @param {Attempt} attempt */
  add(attempt) {
    if (!valid(attempt)) return;
    try {
      this.#storage?.setItem(KEY, JSON.stringify([...this.all(), attempt]));
    } catch {
      // Storage full or blocked: not remembering is fine.
    }
  }

  clear() {
    try {
      this.#storage?.removeItem(KEY);
    } catch {
      // Nothing to clear.
    }
  }
}

/**
 * Completed attempts in the 7 days up to `now`, and all completed attempts by number of breaths.
 * @param {Attempt[]} attempts @param {Date} now
 */
export function summarise(attempts, now) {
  const weekAgo = now.getTime() - 7 * 24 * 3600 * 1000;
  const done = attempts.filter((a) => a.completed);
  const week = done.filter((a) => Date.parse(a.time) > weekAgo);
  /** @type {Record<number, number>} */
  const byBreaths = {};
  for (const a of done) byBreaths[a.breaths] = (byBreaths[a.breaths] ?? 0) + 1;
  return { weekRead: week.length, weekRecorded: week.filter((a) => a.activity === "record").length, byBreaths };
}

/** A spreadsheet cell; a leading = + - @ would run as a formula, so it is quoted away. */
function cell(/** @type {unknown} */ value) {
  let text = String(value ?? "");
  if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
}

/** Local time, as spreadsheets read it: 2026-12-12 10:31:05. */
function localTime(/** @type {string} */ iso) {
  const d = new Date(iso);
  const p = (/** @type {number} */ n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** @param {Attempt[]} attempts */
export function toCsv(attempts) {
  const headers = ["time", "breaths", "sentence_id", "sentence", "activity", "completed", "seconds"];
  const rows = attempts.map((a) => [
    localTime(a.time),
    a.breaths,
    a.sentence,
    a.text,
    a.activity,
    a.completed ? "yes" : "no",
    a.seconds.toFixed(1),
  ]);
  return [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

/**
 * Hands the CSV to the share sheet (on the iPad: Mail, Files, AirDrop), or downloads it where
 * sharing files isn't possible.
 * @param {string} csv @param {Date} now @returns {Promise<string>} what happened, to show
 */
export async function exportCsv(csv, now) {
  const date = localTime(now.toISOString()).slice(0, 10);
  const file = new File([csv], `cadence-progress-${date}.csv`, { type: "text/csv" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Cadence progress" });
      return "Shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "";
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "Downloaded";
}
