// @ts-check

import { exportCsv, summarise, toCsv } from "../PracticeLog.js";

/**
 * @typedef {import("../PracticeLog.js").PracticeLog} PracticeLog
 * @typedef {import("../Levels.js").Level} Level
 */

/** Sentences read this week and by level, from the practice log; export as CSV, or clear it. */
export class ProgressView {
  #root;
  #log;
  #levels;
  #week;
  #heading;
  #bars;
  #empty;
  #status;
  #export;
  #clear;

  /** @param {HTMLElement} root @param {PracticeLog} log @param {Level[]} levels */
  constructor(root, log, levels) {
    this.#root = root;
    this.#log = log;
    this.#levels = levels;
    const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (root.querySelector(s));
    this.#week = q(".progress-week");
    this.#heading = q(".progress-heading");
    this.#bars = q(".progress-bars");
    this.#empty = q(".progress-empty");
    this.#status = q(".progress-status");
    this.#export = /** @type {HTMLButtonElement} */ (q('[data-action="export"]'));
    this.#clear = /** @type {HTMLButtonElement} */ (q('[data-action="clear"]'));
    this.#export.addEventListener("click", () => this.#onExport());
    this.#clear.addEventListener("click", () => this.#onClear());
  }

  show() {
    this.#status.textContent = "";
    this.#render();
  }

  #render() {
    const attempts = this.#log.all();
    const { weekRead, weekRecorded, byBreaths } = summarise(attempts, new Date());
    const any = attempts.length > 0;
    this.#empty.hidden = any;
    this.#week.hidden = !any;
    this.#heading.hidden = !any;
    this.#bars.hidden = !any;
    this.#export.hidden = !any;
    this.#clear.hidden = !any;
    const sentences = (/** @type {number} */ n) => `${n} sentence${n === 1 ? "" : "s"}`;
    this.#week.textContent =
      `This week: ${sentences(weekRead)} read` + (weekRecorded ? `, ${weekRecorded} of them recorded.` : ".");

    const most = Math.max(1, ...Object.values(byBreaths));
    this.#bars.replaceChildren(
      ...this.#levels.map(({ breaths }) => {
        const count = byBreaths[breaths] ?? 0;
        const row = document.createElement("div");
        row.className = "progress-row";
        row.innerHTML = `<span class="progress-label"></span><span class="progress-track"><span class="progress-fill"></span></span><span class="progress-count"></span>`;
        /** @type {HTMLElement} */ (row.querySelector(".progress-label")).textContent = `${breaths} breaths`;
        /** @type {HTMLElement} */ (row.querySelector(".progress-fill")).style.width = `${(count / most) * 100}%`;
        /** @type {HTMLElement} */ (row.querySelector(".progress-count")).textContent = String(count);
        return row;
      }),
    );
  }

  async #onExport() {
    this.#status.textContent = await exportCsv(toCsv(this.#log.all()), new Date());
  }

  #onClear() {
    if (!confirm("Delete all progress? This can't be undone.")) return;
    this.#log.clear();
    this.#render();
    this.#status.textContent = "Progress cleared.";
  }

  get element() {
    return this.#root;
  }
}
