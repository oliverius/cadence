// @ts-check

import { parsePhrased } from "../Phrasing.js";
import { LEVELS } from "../sentences.js";
import { TapGuard } from "../TapGuard.js";
import { Voice } from "../Voice.js";
import { breathIcon } from "./breathIcon.js";
import { VoiceRibbon } from "./VoiceRibbon.js";

/** Slow, like an audiobook, with an audible breath in at each breath mark, for her to copy. */
const LISTEN_RATE = 0.85;
/** After each group: short when the breath sound follows, since it fills the gap itself. */
const LISTEN_PAUSE_SECONDS = 0.3;
const LISTEN_PAUSE_SILENT_SECONDS = 0.7;
const BREATH_URL = "media/breath-in.wav";
/**
 * The clip is 0.94 s, but the first play also loads it (iOS ignores preload until a tap), so the
 * fallback for a missing end event allows for that.
 */
const BREATH_TIMEOUT_SECONDS = 4;
/** Before a recording; it ends on the breath before the first group, which is the exercise. */
const COUNTDOWN = [
  { text: "3", seconds: 1 },
  { text: "2", seconds: 1 },
  { text: "Breathe in", seconds: 1.5 },
];

/**
 * @typedef {import("../Microphone.js").Microphone} Microphone
 * @typedef {import("../Microphone.js").Recording} Recording
 * @typedef {import("../Settings.js").Settings} Settings
 */

/**
 * One level's sentences, one breath group at a time. Three ways to use a sentence:
 *
 * - Practice: "Next part" (or a tap on the text) moves to the next group. Nothing moves by itself,
 *   so trying a group again needs no button. No timer: being understood comes from saying each
 *   group slowly and whole, not from speed.
 * - "Read it to me" reads the sentence aloud the same way, group by group, with a recorded breath
 *   in before each (unless turned off in the settings), then hands back to her.
 * - "Record myself": a countdown, then the sentence is recorded while she steps through it, with a
 *   red "Recording" sign on screen. The mic is opened for it and closed after, so it is never on
 *   unseen. At the end she can hear herself, with her voice drawn as a ribbon; the "Next part" taps
 *   mark the breath groups, so the replay highlights each group as it plays.
 */
export class ReadingView {
  #root;
  #sentence;
  #message;
  #next;
  #nextLabel;
  #restart;
  #countdown;
  #recSign;
  #listen;
  #listenLabel;
  #record;
  #recordLabel;
  #ribbonBox;
  #ribbon;
  #title;
  #hint;
  #count;
  #onFinish;
  #mic;
  #settings;
  #tap = new TapGuard();
  #voice = new Voice();

  #level = 0;
  #sentenceIndex = 0;
  /** @type {import("../Phrasing.js").Chunk[]} */
  #chunks = [];
  /** Breath group being read; equal to the number of chunks once the sentence is done. */
  #current = 0;
  /** Breath group being read aloud by "Read it to me", or -1. */
  #listening = -1;
  #listenTimer = 0;
  /** One element, so the play inside the "Read it to me" tap lets later plays through (iOS). */
  #breath = new Audio(BREATH_URL);
  /** What follows the breath now playing. */
  #afterBreath = /** @type {(() => void) | null} */ (null);

  /** Counting down before a recording, or opening the mic for it. */
  #counting = false;
  #countTimer = 0;
  /** Bumped whenever a recording starts or is abandoned, so late async results are ignored. */
  #take = 0;
  /** Seconds into the recording at each "Next part": the ends of the breath groups. */
  /** @type {number[]} */
  #ticks = [];
  /** @type {Recording | null} */
  #recording = null;
  /** @type {HTMLAudioElement | null} */
  #audio = null;
  #audioUrl = "";
  #playFrame = 0;
  /** Breath group shown during replay, or -1. */
  #playing = -1;

  /** @param {HTMLElement} root @param {() => void} onFinish @param {Microphone} mic @param {Settings} settings */
  constructor(root, onFinish, mic, settings) {
    this.#root = root;
    this.#onFinish = onFinish;
    this.#mic = mic;
    this.#settings = settings;
    const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (root.querySelector(s));
    this.#sentence = q(".sentence");
    this.#message = q(".reading-message");
    this.#next = /** @type {HTMLButtonElement} */ (q('[data-action="next"]'));
    this.#nextLabel = q('[data-action="next"] .label');
    this.#restart = /** @type {HTMLButtonElement} */ (q('[data-action="restart"]'));
    this.#countdown = q(".countdown");
    this.#recSign = q(".rec-sign");
    this.#listen = /** @type {HTMLButtonElement} */ (q('[data-action="listen"]'));
    this.#listenLabel = q('[data-action="listen"] .label');
    this.#record = /** @type {HTMLButtonElement} */ (q('[data-action="record"]'));
    this.#recordLabel = q('[data-action="record"] .label');
    this.#ribbonBox = q(".ribbon-box");
    this.#ribbon = new VoiceRibbon(/** @type {SVGSVGElement} */ (/** @type {unknown} */ (q(".voice-ribbon"))));
    this.#title = q(".level-title");
    this.#hint = q(".level-hint");
    this.#count = q(".sentence-count");

    this.#sentence.addEventListener("click", () => this.#tap.allow() && this.#advance());
    this.#next.addEventListener("click", () => this.#tap.allow() && this.#advance());
    this.#restart.addEventListener("click", () => this.#tap.allow() && this.#show(this.#sentenceIndex));
    this.#listen.addEventListener("click", () => this.#tap.allow() && this.#onListen());
    this.#record.addEventListener("click", () => this.#tap.allow() && this.#onRecord());
    this.#listen.hidden = !this.#voice.available;
    this.#record.hidden = !("getUserMedia" in (navigator.mediaDevices ?? {}) && "MediaRecorder" in globalThis);
    this.#breath.preload = "auto";
    this.#breath.addEventListener("ended", () => this.#breathDone());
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

  /** Stops anything that makes or records sound, and closes the mic. */
  stop() {
    this.#stopListening();
    this.#stopPlaying();
    this.#endRecording();
  }

  get #done() {
    return this.#current >= this.#chunks.length;
  }

  #onListen() {
    if (this.#counting || this.#mic.recording) return;
    if (this.#playing >= 0) this.#stopPlaying();
    else if (this.#listening >= 0) this.#stopListening();
    else if (this.#done && this.#recording) this.#startPlaying();
    else this.#startListening();
  }

  #advance() {
    if (this.#counting) return;
    if (this.#playing >= 0) {
      this.#stopPlaying();
    } else if (this.#listening >= 0) {
      this.#stopListening();
    } else if (!this.#done) {
      this.#current++;
      if (this.#mic.recording) {
        if (this.#done) this.#finishRecording();
        else this.#ticks.push(this.#mic.recordingSeconds);
      }
      this.#render(true);
    } else if (this.#sentenceIndex + 1 < LEVELS[this.#level].sentences.length) {
      this.#show(this.#sentenceIndex + 1);
    } else {
      this.#onFinish();
    }
  }

  /** @param {number} index */
  #show(index) {
    this.stop();
    const sentences = LEVELS[this.#level].sentences;
    this.#sentenceIndex = index;
    this.#chunks = parsePhrased(sentences[index]);
    this.#current = 0;
    this.#recording = null;
    this.#count.textContent = `${index + 1} of ${sentences.length}`;
    this.#build();
    this.#render(false);
  }

  // Recording

  #onRecord() {
    if (this.#counting || this.#mic.recording) {
      this.#endRecording();
      this.#current = 0;
      this.#render(false);
      return;
    }
    this.#stopListening();
    this.#stopPlaying();
    const take = ++this.#take;
    this.#recording = null;
    this.#ticks = [];
    this.#current = 0;
    this.#counting = true;
    this.#countdown.textContent = "";
    this.#render(false);
    // Opened inside this tap (iOS); the permission prompt, the first time, comes here.
    this.#mic.open().then((ok) => {
      if (take !== this.#take) return;
      if (ok) {
        this.#countDown(0, take);
        return;
      }
      this.#counting = false;
      this.#render(false);
      this.#message.textContent = "The microphone isn't available, so nothing can be recorded.";
    });
  }

  /** @param {number} step @param {number} take */
  #countDown(step, take) {
    if (take !== this.#take) return;
    if (step < COUNTDOWN.length) {
      this.#countdown.textContent = COUNTDOWN[step].text;
      this.#countdown.classList.toggle("breathe", step === COUNTDOWN.length - 1);
      this.#countTimer = setTimeout(() => this.#countDown(step + 1, take), COUNTDOWN[step].seconds * 1000);
      return;
    }
    this.#counting = false;
    if (!this.#mic.startRecording()) {
      this.#endRecording();
      this.#render(false);
      this.#message.textContent = "This browser can't record, sorry.";
      return;
    }
    this.#render(true);
  }

  #finishRecording() {
    const take = this.#take;
    const ticks = this.#ticks;
    this.#mic.stopRecording().then((recording) => {
      if (take !== this.#take) return;
      this.#mic.close();
      if (!recording || recording.rms.length < 5) return;
      this.#recording = recording;
      this.#ribbon.draw(recording, ticks);
      this.#render(false);
    });
  }

  /** Abandons a countdown or recording in progress and closes the mic. */
  #endRecording() {
    clearTimeout(this.#countTimer);
    this.#counting = false;
    this.#take++;
    this.#mic.close();
  }

  // Replay

  #startPlaying() {
    const recording = this.#recording;
    if (!recording) return;
    if (this.#audioUrl) URL.revokeObjectURL(this.#audioUrl);
    this.#audioUrl = URL.createObjectURL(recording.blob);
    const audio = new Audio(this.#audioUrl);
    this.#audio = audio;
    const { start, end } = this.#ribbon.span;
    audio.currentTime = start;
    audio.addEventListener("ended", () => this.#audio === audio && this.#stopPlaying());
    audio.play().catch(() => this.#stopPlaying());
    this.#playing = 0;
    const frame = () => {
      if (this.#audio !== audio) return;
      const t = audio.currentTime;
      if (t >= end) {
        this.#stopPlaying();
        return;
      }
      this.#ribbon.playhead(t);
      const group = Math.min(this.#chunks.length - 1, this.#ticks.filter((tick) => tick <= t).length);
      if (group !== this.#playing) {
        this.#playing = group;
        this.#render(false);
      }
      this.#playFrame = requestAnimationFrame(frame);
    };
    this.#render(false);
    this.#playFrame = requestAnimationFrame(frame);
  }

  #stopPlaying() {
    if (!this.#audio) return;
    cancelAnimationFrame(this.#playFrame);
    this.#audio.pause();
    this.#audio = null;
    this.#playing = -1;
    this.#ribbon.playhead(null);
    this.#render(false);
  }

  // "Read it to me"

  /** Reads from the start, one breath group per utterance; the first is spoken inside the tap (iOS). */
  #startListening() {
    this.#current = 0;
    this.#voice.unlock(); // the first group is spoken after the breath, outside this tap
    this.#speakGroup(0);
  }

  #stopListening() {
    if (this.#listening < 0) return;
    this.#listening = -1;
    clearTimeout(this.#listenTimer);
    this.#afterBreath = null;
    this.#breath.pause();
    this.#voice.cancel();
    this.#render(false);
  }

  /** @param {number} i */
  #speakGroup(i) {
    if (i >= this.#chunks.length) {
      this.#listening = -1;
      this.#render(false);
      this.#message.textContent = "Your turn. Breathe in, then read the blue part aloud: slowly, in one go.";
      return;
    }
    this.#listening = i;
    this.#render(i > 0);
    const chunk = this.#chunks[i];
    const breath = this.#settings.get("breath") === 1;
    const pause = breath ? LISTEN_PAUSE_SECONDS : LISTEN_PAUSE_SILENT_SECONDS;
    const next = () => {
      clearTimeout(this.#listenTimer);
      if (this.#listening !== i) return;
      this.#listenTimer = setTimeout(() => this.#listening === i && this.#speakGroup(i + 1), pause * 1000);
    };
    const speak = () => {
      if (this.#listening !== i) return;
      this.#voice.say(chunk.words.map((w) => w.text).join(" "), { rate: LISTEN_RATE, onEnd: next });
      // In case the end event never comes (it is unreliable on some browsers): a generous estimate.
      this.#listenTimer = setTimeout(next, (chunk.syllables * 0.4) / LISTEN_RATE * 1000 + 2000);
    };
    if (!breath) {
      speak();
      return;
    }
    this.#afterBreath = speak;
    this.#breath.currentTime = 0;
    this.#breath.play().catch(() => this.#breathDone());
    this.#listenTimer = setTimeout(() => this.#breathDone(), BREATH_TIMEOUT_SECONDS * 1000);
  }

  /** Runs what follows the breath once, whether it ended, failed to play or timed out. */
  #breathDone() {
    const then = this.#afterBreath;
    if (!then) return;
    this.#afterBreath = null;
    clearTimeout(this.#listenTimer);
    this.#breath.pause();
    then();
  }

  // Drawing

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

  /**
   * Largest font, up to the CSS size, at which the whole sentence fits its box and no breath group
   * wraps: a group split over two lines reads as two groups (on phones, mostly).
   */
  #fit() {
    const box = this.#sentence;
    box.style.fontSize = "";
    if (this.#root.hidden) return;
    const units = /** @type {HTMLElement[]} */ ([...box.querySelectorAll(".unit")]);
    const wraps = () => {
      const line = parseFloat(getComputedStyle(box).lineHeight);
      return units.some((unit) => unit.offsetHeight > line * 1.5);
    };
    // Measured all bold, as the highlighted group is, so the size holds as the highlight moves.
    box.classList.add("measuring");
    let size = parseFloat(getComputedStyle(box).fontSize);
    while ((box.scrollHeight > box.clientHeight + 1 || wraps()) && size > 20) {
      size -= 2;
      box.style.fontSize = `${size}px`;
    }
    box.classList.remove("measuring");
  }

  /** @param {boolean} moved pulse the breath mark of the highlighted group */
  #render(moved) {
    const listening = this.#listening >= 0;
    const playing = this.#playing >= 0;
    const counting = this.#counting;
    const recordingNow = this.#mic.recording;
    const busy = listening || playing || counting || recordingNow;
    const highlighted = listening ? this.#listening : playing ? this.#playing : this.#current;
    const done = !listening && !playing && this.#done;
    for (const el of this.#sentence.querySelectorAll(".chunk, .breath-mark")) {
      const i = Number(/** @type {HTMLElement} */ (el).dataset.index);
      el.classList.toggle("past", i < highlighted);
      el.classList.toggle("current", i === highlighted);
      el.classList.remove("pulse");
      if (moved && el.classList.contains("breath-mark") && i === highlighted) {
        void (/** @type {HTMLElement} */ (el).offsetWidth); // restart the animation
        el.classList.add("pulse");
      }
    }
    this.#sentence.classList.toggle("done", done);
    this.#sentence.classList.toggle("listening", listening);

    const replay = this.#done && this.#recording !== null && !listening;
    this.#ribbonBox.hidden = !replay;
    this.#countdown.hidden = !counting;
    this.#recSign.hidden = !recordingNow;

    this.#listen.disabled = counting || recordingNow;
    this.#listen.classList.toggle("active", listening || playing);
    this.#listen.classList.toggle("replay", replay);
    this.#listenLabel.textContent = listening || playing ? "Stop" : replay ? "Hear myself" : "Read it to me";

    this.#record.disabled = listening || playing;
    this.#record.classList.toggle("active", counting || recordingNow);
    this.#recordLabel.textContent = counting || recordingNow ? "Stop" : this.#recording ? "Record again" : "Record myself";

    const lastSentence = this.#sentenceIndex + 1 >= LEVELS[this.#level].sentences.length;
    this.#next.disabled = counting;
    this.#nextLabel.textContent = done ? (lastSentence ? "Finish" : "Next sentence") : "Next part";
    this.#restart.hidden = busy || (this.#current === 0 && this.#recording === null);

    if (counting) {
      this.#message.textContent = "Get ready to read.";
    } else if (listening) {
      this.#message.textContent = "Listen to where the breaths go.";
    } else if (playing) {
      this.#message.textContent = "Listen: did each part go in one breath?";
    } else if (done) {
      this.#message.textContent = replay ? "Well done! Tap “Hear myself” to listen back." : "Well done!";
    } else if (this.#current === 0) {
      this.#message.textContent = recordingNow
        ? "Read the blue part aloud: slowly, in one go."
        : "Breathe in, then read the blue part aloud: slowly, in one go.";
    } else {
      this.#message.textContent = "Breathe in, then read the next part in one go.";
    }
  }
}
