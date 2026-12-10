// @ts-check

/**
 * Detects a sustained "sss" from the microphone's spectrum. An "s" is turbulent airflow at the
 * teeth: hiss with most of its energy above about 4 kHz, where voiced speech and room noise have
 * little. So "hissing" is the high band well above its own noise floor and clearly stronger than
 * the low band. No DOM: fed band powers and a time step, so it is unit-tested.
 */

export const LOW_BAND = [100, 2000];
export const HIGH_BAND = [4000, 10000];

/** The floor is a low percentile of the last few seconds of the high band, not hissing. */
const FLOOR_WINDOW_SECONDS = 3;
const FLOOR_PERCENTILE = 0.1;
/** Nothing counts until this much real signal has been heard, so the floor means something. */
const WARM_UP_SECONDS = 0.5;
/** Below this the analyser is silent (just opened, or no input), not a quiet room. */
const SILENT_DB = -120;

/**
 * Linear power in a band, from an analyser's dB-per-bin spectrum.
 * @param {ArrayLike<number>} db @param {number} binHz @param {number} lo @param {number} hi
 */
export function bandPower(db, binHz, lo, hi) {
  let sum = 0;
  const first = Math.max(0, Math.ceil(lo / binHz));
  const last = Math.min(db.length - 1, Math.floor(hi / binHz));
  for (let i = first; i <= last; i++) sum += 10 ** (db[i] / 10);
  return sum;
}

export class HissDetector {
  #ratio;
  #marginDb;
  #startSeconds;
  #stopSeconds;

  /** Recent high-band levels, `{ t, db }`, while not hissing: the floor comes from these. */
  /** @type {{ t: number, db: number }[]} */
  #recent = [];
  #clock = 0;
  #heard = 0;
  #floorDb = 0;
  #candidate = 0;
  #gap = 0;
  #hissing = false;
  /** Length of the current (or last) hiss, trailing gap excluded. */
  #seconds = 0;

  /**
   * @param {{ ratio?: number, marginDb?: number, startSeconds?: number, stopSeconds?: number }} options
   *   ratio: high band over low band; marginDb: above the floor; the hiss starts after
   *   startSeconds of both, and ends after stopSeconds without (a brief wobble isn't a stop).
   */
  constructor({ ratio = 2, marginDb = 12, startSeconds = 0.1, stopSeconds = 0.3 } = {}) {
    this.#ratio = ratio;
    this.#marginDb = marginDb;
    this.#startSeconds = startSeconds;
    this.#stopSeconds = stopSeconds;
  }

  /** Starts a new measurement; the noise floor is kept. */
  reset() {
    this.#candidate = 0;
    this.#gap = 0;
    this.#hissing = false;
    this.#seconds = 0;
  }

  /**
   * @param {number} lowPower @param {number} highPower linear powers @param {number} dt seconds
   * @returns {{ hissing: boolean, seconds: number, level: number }} level 0-1 above the floor
   */
  update(lowPower, highPower, dt) {
    // A just-opened analyser reports silence, or near it, for a few frames. A floor learned from
    // those sits far too low, and then ordinary room quiet counts as a hiss.
    const highDb = highPower > 0 && Number.isFinite(highPower) ? 10 * Math.log10(highPower) : -Infinity;
    if (highDb < SILENT_DB) return { hissing: this.#hissing, seconds: this.#seconds, level: 0 };

    this.#clock += dt;
    this.#heard += dt;
    if (!this.#hissing) {
      this.#recent.push({ t: this.#clock, db: highDb });
      while (this.#recent[0].t < this.#clock - FLOOR_WINDOW_SECONDS) this.#recent.shift();
      const sorted = this.#recent.map((r) => r.db).sort((a, b) => a - b);
      this.#floorDb = sorted[Math.floor(sorted.length * FLOOR_PERCENTILE)];
    }
    if (this.#heard < WARM_UP_SECONDS) return { hissing: false, seconds: 0, level: 0 };

    const on = highDb > this.#floorDb + this.#marginDb && highPower > this.#ratio * lowPower;
    if (this.#hissing) {
      if (on) {
        this.#seconds += this.#gap + dt;
        this.#gap = 0;
      } else {
        this.#gap += dt;
        if (this.#gap >= this.#stopSeconds) {
          this.#hissing = false;
          this.#gap = 0;
        }
      }
    } else if (on) {
      this.#candidate += dt;
      if (this.#candidate >= this.#startSeconds) {
        this.#hissing = true;
        this.#seconds = this.#candidate;
        this.#candidate = 0;
      }
    } else {
      this.#candidate = 0;
    }

    const level = Math.min(1, Math.max(0, (highDb - this.#floorDb) / 40));
    return { hissing: this.#hissing, seconds: this.#seconds, level };
  }
}
