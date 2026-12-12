// @ts-check

/**
 * Tells when she has finished a breath group while recording: she has spoken, then gone quiet for
 * a while. Loudness is judged against the room's own floor, learned from the frames before she
 * speaks (the countdown) and while she is quiet. No DOM: fed RMS levels and a time step, so it is
 * unit-tested.
 */

/** Quiet this long after speaking ends a breath group. A pause inside a group should be shorter. */
export const PAUSE_SECONDS = 0.8;
/** Speech is at least this far above the room's floor. An audible breath in is mostly below it. */
const VOICE_ABOVE_FLOOR_DB = 15;
/** And never quieter than this, in case the floor is near digital silence (-50 dBFS RMS). */
const VOICE_MIN_RMS = 0.003;
/** Less voice than this is a cough or a bump, not a breath group. */
const MIN_VOICE_SECONDS = 0.25;
/** The floor is a low percentile of the last few seconds of quiet frames. */
const FLOOR_WINDOW_SECONDS = 3;
const FLOOR_PERCENTILE = 0.1;
/** Below this the analyser is silent (just opened, or no input), not a quiet room. */
const SILENT_RMS = 1e-6;

export class PauseDetector {
  /** @type {{ t: number, rms: number }[]} */
  #quiet = [];
  #time = 0;
  #voiceSeconds = 0;
  #quietSeconds = 0;

  /** The room's floor so far, as RMS (0 until a quiet frame is heard). */
  get floor() {
    if (this.#quiet.length === 0) return 0;
    const sorted = this.#quiet.map((f) => f.rms).sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) * FLOOR_PERCENTILE)];
  }

  /** Has she spoken since the last pause? */
  get speaking() {
    return this.#voiceSeconds >= MIN_VOICE_SECONDS;
  }

  /** Starts a new breath group, keeping the floor. */
  next() {
    this.#voiceSeconds = 0;
    this.#quietSeconds = 0;
  }

  /**
   * One frame of loudness. Returns true once per breath group, when she has spoken and then been
   * quiet for PAUSE_SECONDS.
   * @param {number} rms @param {number} dt seconds since the last frame
   */
  update(rms, dt) {
    this.#time += dt;
    if (rms < SILENT_RMS) return false;
    const voiced = rms >= Math.max(VOICE_MIN_RMS, this.floor * 10 ** (VOICE_ABOVE_FLOOR_DB / 20));
    if (voiced) {
      this.#voiceSeconds += dt;
      this.#quietSeconds = 0;
      return false;
    }
    this.#quiet.push({ t: this.#time, rms });
    while (this.#quiet[0].t < this.#time - FLOOR_WINDOW_SECONDS) this.#quiet.shift();
    if (!this.speaking) return false;
    this.#quietSeconds += dt;
    if (this.#quietSeconds < PAUSE_SECONDS) return false;
    this.next();
    return true;
  }
}
