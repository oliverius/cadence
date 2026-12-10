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

  /** @param {string} text */
  say(text) {
    const synth = globalThis.speechSynthesis;
    if (!synth || !this.enabled) return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.#voice?.lang ?? "en-GB";
    if (this.#voice) utterance.voice = this.#voice;
    utterance.rate = 0.9;
    synth.speak(utterance);
  }

  cancel() {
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
