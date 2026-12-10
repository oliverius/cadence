// @ts-check

/**
 * Ignores a second tap that comes too soon after the first. With limited fine motor control a
 * tap can land twice, and skipping a breath group by accident undoes the point of the exercise.
 */
export class TapGuard {
  #last = -Infinity;
  #minSeconds;
  #now;

  /** @param {number} minSeconds @param {() => number} now milliseconds */
  constructor(minSeconds = 0.4, now = () => performance.now()) {
    this.#minSeconds = minSeconds;
    this.#now = now;
  }

  allow() {
    const t = this.#now();
    if (t - this.#last < this.#minSeconds * 1000) return false;
    this.#last = t;
    return true;
  }
}
