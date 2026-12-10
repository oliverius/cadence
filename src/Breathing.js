// @ts-check

/**
 * Breathing patterns as a list of timed phases, repeated for a number of rounds. No DOM, so
 * the timing is unit-tested; the view only turns `phaseAt` into a drawing.
 *
 * @typedef {"in" | "hold" | "out"} PhaseKind
 * @typedef {{ kind: PhaseKind, seconds: number }} Phase
 * @typedef {{ phases: Phase[], rounds: number }} Pattern
 * @typedef {{ round: number, index: number, phase: Phase, progress: number, remaining: number, done: boolean }} Moment
 */

/** Box breathing: in, hold, out, hold, all the same length. For calm, not for speech. */
export function boxPattern(sideSeconds = 4, rounds = 4) {
  /** @type {PhaseKind[]} */
  const kinds = ["in", "hold", "out", "hold"];
  return { phases: kinds.map((kind) => ({ kind, seconds: sideSeconds })), rounds };
}

/**
 * Speech breathing: a quick breath in, then a long, steady breath out on "sss". Speech uses
 * the same shape, roughly a tenth of the cycle breathing in.
 */
export function speechPattern(outSeconds = 6, rounds = 5, inSeconds = 2) {
  return {
    phases: [
      { kind: /** @type {const} */ ("in"), seconds: inSeconds },
      { kind: /** @type {const} */ ("out"), seconds: outSeconds },
    ],
    rounds,
  };
}

/** @param {Pattern} pattern */
export function cycleSeconds(pattern) {
  return pattern.phases.reduce((sum, phase) => sum + phase.seconds, 0);
}

/** @param {Pattern} pattern */
export function totalSeconds(pattern) {
  return cycleSeconds(pattern) * pattern.rounds;
}

/**
 * Where the pattern is `seconds` after it started. After the last round it stays at the end of
 * the last phase, with `done` set.
 * @param {Pattern} pattern @param {number} seconds @returns {Moment}
 */
export function phaseAt(pattern, seconds) {
  const cycle = cycleSeconds(pattern);
  const total = cycle * pattern.rounds;
  const done = seconds >= total;
  const t = Math.max(0, done ? total - 1e-9 : seconds);
  const round = Math.floor(t / cycle);
  let inCycle = t - round * cycle;
  let index = 0;
  while (inCycle >= pattern.phases[index].seconds && index < pattern.phases.length - 1) {
    inCycle -= pattern.phases[index].seconds;
    index++;
  }
  const phase = pattern.phases[index];
  return {
    round,
    index,
    phase,
    progress: done ? 1 : Math.min(1, inCycle / phase.seconds),
    remaining: done ? 0 : phase.seconds - inCycle,
    done,
  };
}
