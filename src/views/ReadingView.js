// @ts-check

import { parsePhrased } from "../Phrasing.js";
import { LEVELS } from "../sentences.js";
import { TapGuard } from "../TapGuard.js";
import { breathIcon } from "./breathIcon.js";

/**
 * One level's sentences, one breath group at a time. She moves on by tapping the sentence or
 * Next, at her own pace: no timer, because being understood comes from saying each group slowly
 * and whole, not from speed.
 */
export class ReadingView {
  #root;
  #sentence;
  #message;
  #next;
  #title;
  #hint;
  #count;
  #onFinish;
  #tap = new TapGuard();

  #level = 0;
  #sentenceIndex = 0;
  /** @type {import("../Phrasing.js").Chunk[]} */
  #chunks = [];
  /** Breath group being read; equal to the number of chunks once the sentence is done. */
  #current = 0;

  /** @param {HTMLElement} root @param {() => void} onFinish */
  constructor(root, onFinish) {
    this.#root = root;
    this.#onFinish = onFinish;
    this.#sentence = /** @type {HTMLElement} */ (root.querySelector(".sentence"));
    this.#message = /** @type {HTMLElement} */ (root.querySelector(".reading-message"));
    this.#next = /** @type {HTMLButtonElement} */ (root.querySelector('[data-action="next"]'));
    this.#title = /** @type {HTMLElement} */ (root.querySelector(".level-title"));
    this.#hint = /** @type {HTMLElement} */ (root.querySelector(".level-hint"));
    this.#count = /** @type {HTMLElement} */ (root.querySelector(".sentence-count"));

    this.#sentence.addEventListener("click", () => this.#tap.allow() && this.#advance());
    this.#next.addEventListener("click", () => this.#tap.allow() && this.#advance());
    root.querySelector('[data-action="restart"]')?.addEventListener("click", () => this.#show(this.#sentenceIndex));
    addEventListener("resize", () => this.#fit());
  }

  /** @param {number} level 0-based */
  start(level) {
    this.#level = level;
    const { name, hint } = LEVELS[level];
    this.#title.textContent = `Level ${level + 1}: ${name}`;
    this.#hint.textContent = hint;
    this.#show(0);
  }

  get element() {
    return this.#root;
  }

  #advance() {
    if (this.#current < this.#chunks.length) {
      this.#current++;
      this.#render(true);
    } else if (this.#sentenceIndex + 1 < LEVELS[this.#level].sentences.length) {
      this.#show(this.#sentenceIndex + 1);
    } else {
      this.#onFinish();
    }
  }

  /** @param {number} index */
  #show(index) {
    const sentences = LEVELS[this.#level].sentences;
    this.#sentenceIndex = index;
    this.#chunks = parsePhrased(sentences[index]);
    this.#current = 0;
    this.#count.textContent = `${index + 1} of ${sentences.length}`;
    this.#build();
    this.#render(false);
  }

  /** The sentence as breath marks and breath groups; `#render` only changes classes. */
  #build() {
    this.#sentence.replaceChildren();
    this.#chunks.forEach((chunk, i) => {
      const mark = document.createElement("span");
      mark.className = "breath-mark";
      mark.dataset.index = String(i);
      mark.setAttribute("aria-label", "breathe");
      mark.append(breathIcon());
      const group = document.createElement("span");
      group.className = "chunk";
      group.dataset.index = String(i);
      chunk.words.forEach((word, j) => {
        const w = document.createElement("span");
        w.className = "word";
        w.textContent = word.text;
        if (j > 0) group.append(" ");
        group.append(w);
      });
      // The mark wraps with its group, so a line never ends on a breath mark.
      const unit = document.createElement("span");
      unit.className = "unit";
      unit.append(mark, group);
      this.#sentence.append(unit, " ");
    });
    this.#fit();
  }

  /** Largest font, up to the CSS size, at which the whole sentence fits its box. */
  #fit() {
    const box = this.#sentence;
    box.style.fontSize = "";
    if (this.#root.hidden) return;
    let size = parseFloat(getComputedStyle(box).fontSize);
    while (box.scrollHeight > box.clientHeight + 1 && size > 20) {
      size -= 2;
      box.style.fontSize = `${size}px`;
    }
  }

  /** @param {boolean} moved */
  #render(moved) {
    const done = this.#current >= this.#chunks.length;
    for (const el of this.#sentence.querySelectorAll(".chunk, .breath-mark")) {
      const i = Number(/** @type {HTMLElement} */ (el).dataset.index);
      el.classList.toggle("past", i < this.#current);
      el.classList.toggle("current", i === this.#current);
      el.classList.toggle("pulse", moved && el.classList.contains("breath-mark") && i === this.#current);
    }
    this.#sentence.classList.toggle("done", done);

    const lastSentence = this.#sentenceIndex + 1 >= LEVELS[this.#level].sentences.length;
    if (done) {
      this.#message.textContent = "Well done!";
      this.#next.textContent = lastSentence ? "Finish" : "Next sentence";
    } else {
      this.#message.textContent = this.#current === 0 ? "Breathe in, then read the blue part." : "Breathe in.";
      this.#next.textContent = "Next";
    }
  }
}
