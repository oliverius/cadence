// @ts-check

import { envelopeLevels, voicedSpan } from "../Envelope.js";

const SVG = "http://www.w3.org/2000/svg";
const WIDTH = 1000;
const HEIGHT = 100;

/**
 * A recording drawn as a mirrored loudness ribbon, like a voice memo: gaps in her voice show as
 * pinches. Red ticks mark where the helper tapped Next, so each stretch between ticks is one
 * breath group, and a pinch inside one is a pause where there shouldn't be one.
 */
export class VoiceRibbon {
  #svg;
  /** The part of the recording drawn, in seconds: quiet ends trimmed. */
  span = { start: 0, end: 1 };
  #playhead;

  /** @param {SVGSVGElement} svg */
  constructor(svg) {
    this.#svg = svg;
    svg.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
    svg.setAttribute("preserveAspectRatio", "none");
    this.#playhead = this.#el("line", { y1: 0, y2: HEIGHT, class: "ribbon-playhead" });
  }

  /** @param {import("../Microphone.js").Recording} recording @param {number[]} ticks seconds */
  draw(recording, ticks) {
    const all = envelopeLevels(recording.rms);
    const f = recording.frameSeconds;
    this.span = voicedSpan(all, f);
    const firstFrame = Math.floor(this.span.start / f);
    const levels = all.slice(firstFrame, Math.ceil(this.span.end / f));
    const x = (/** @type {number} */ i) => this.#x((firstFrame + i) * f);
    const half = (/** @type {number} */ l) => 1.5 + l * (HEIGHT / 2 - 4);
    const top = levels.map((l, i) => `${x(i).toFixed(1)},${(HEIGHT / 2 - half(l)).toFixed(1)}`);
    const bottom = levels.map((l, i) => `${x(i).toFixed(1)},${(HEIGHT / 2 + half(l)).toFixed(1)}`).reverse();

    this.#svg.replaceChildren();
    if (levels.length > 1) this.#svg.append(this.#el("polygon", { points: [...top, ...bottom].join(" "), class: "ribbon-voice" }));
    for (const t of ticks.filter((t) => t > this.span.start && t < this.span.end)) {
      const tx = this.#x(t);
      this.#svg.append(this.#el("line", { x1: tx, x2: tx, y1: 4, y2: HEIGHT - 4, class: "ribbon-tick" }));
    }
    this.#svg.append(this.#playhead);
    this.playhead(null);
  }

  /** @param {number | null} seconds */
  playhead(seconds) {
    this.#playhead.style.display = seconds === null ? "none" : "";
    const px = this.#x(seconds ?? 0);
    this.#playhead.setAttribute("x1", String(px));
    this.#playhead.setAttribute("x2", String(px));
  }

  /** @param {number} seconds into the recording */
  #x(seconds) {
    return ((seconds - this.span.start) / Math.max(0.1, this.span.end - this.span.start)) * WIDTH;
  }

  /** @param {string} name @param {Record<string, string | number>} attributes */
  #el(name, attributes) {
    const node = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    return node;
  }
}
