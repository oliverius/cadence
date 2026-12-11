// @ts-check

/**
 * Spoken cues through the browser's own speech (Web Speech API): no audio files, and the iPad's
 * voices sound natural. iOS speaks only after a tap, so the first cue of an exercise must come
 * from the tap that starts it. Each cue cuts off the one before, so speech never lags the dot.
 */
export class Voice {
  /** @type {SpeechSynthesisVoice | null} */
  #voice = null;
  enabled = true;

  constructor() {
    const synth = globalThis.speechSynthesis;
    if (!synth) return;
    this.#pickVoice();
    synth.addEventListener?.("voiceschanged", () => this.#pickVoice());
  }

  /** Kept so the utterance isn't garbage-collected mid-speech, which loses its end event in Chrome. */
  #utterance = /** @type {SpeechSynthesisUtterance | null} */ (null);

  /** @param {string} text @param {{ rate?: number, onEnd?: () => void }} options */
  say(text, { rate = 0.9, onEnd } = {}) {
    const synth = globalThis.speechSynthesis;
    if (!synth || !this.enabled) return false;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.#voice?.lang ?? "en-GB";
    if (this.#voice) utterance.voice = this.#voice;
    utterance.rate = rate;
    if (onEnd) utterance.addEventListener("end", () => this.#utterance === utterance && onEnd());
    this.#utterance = utterance;
    synth.speak(utterance);
    return true;
  }

  /** Speaks silence inside a tap, so a first cue that comes later still plays (iOS). */
  unlock() {
    const synth = globalThis.speechSynthesis;
    if (!synth || !this.enabled) return;
    const utterance = new SpeechSynthesisUtterance(" ");
    utterance.volume = 0;
    synth.speak(utterance);
  }

  get available() {
    return Boolean(globalThis.speechSynthesis);
  }

  cancel() {
    this.#utterance = null;
    globalThis.speechSynthesis?.cancel();
  }

  /** British English if there is one, then any English; local voices first, they start faster. */
  #pickVoice() {
    const voices = globalThis.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
    const score = (/** @type {SpeechSynthesisVoice} */ v) =>
      (v.lang.toLowerCase().replace("_", "-") === "en-gb" ? 2 : 0) + (v.localService ? 1 : 0);
    this.#voice = voices.sort((a, b) => score(b) - score(a))[0] ?? null;
  }
}
