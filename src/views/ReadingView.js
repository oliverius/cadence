// @ts-check

import { PauseDetector, PAUSE_SECONDS } from "../Pause.js";
import { TapGuard } from "../TapGuard.js";
import { Voice } from "../Voice.js";
import { breathIcon } from "./breathIcon.js";
import { VoiceRibbon } from "./VoiceRibbon.js";

/** Slow, like an audiobook. */
const LISTEN_RATE = 0.85;
/** After each group: short when a breath sound follows, since it fills the gap itself. */
const LISTEN_PAUSE_SECONDS = 0.3;
const LISTEN_PAUSE_SILENT_SECONDS = 0.7;
const BREATH_URL = "media/breath-in.wav";
/** The same at every group, so the line under the card doesn't flicker as she reads. */
const READ_HINT = "Breathe in, then read the blue part aloud: slowly, in one go.";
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
 * @typedef {import("../Levels.js").Level} Level
 * @typedef {import("../Levels.js").Sentence} Sentence
 * @typedef {import("../PracticeLog.js").PracticeLog} PracticeLog
 * @typedef {import("../PracticeLog.js").Activity} Activity
 */

/**
 * One sentence, one breath group at a time. There is no "next sentence": she practises the one
 * she chose, as often as she likes, then goes back to choose another. Three ways to use it:
 *
 * - Practice: "Highlight next breath" (or a tap on the text) moves to the next group. Nothing moves by itself,
 *   so trying a group again needs no button. No timer: being understood comes from saying each
 *   group slowly and whole, not from speed.
 * - "Read it to me" reads it aloud group by group; the second button plays a recorded breath in
 *   before each group, for her to copy. Listening is never logged.
 * - "Record myself": a countdown, then the sentence is recorded while she reads it, with a
 *   red "Recording" sign. The mic is opened for it and closed after, so it is never on unseen. At
 *   the end she can hear herself, with her voice drawn as a ribbon; the "Highlight next breath" taps mark the
 *   breath groups, so the replay highlights each group as it plays.
 *
 * Each practice or recording is logged as an attempt once she has moved past the first group:
 * completed when she reaches the end, not completed when she stops before it.
 */
export class ReadingView {
  #root;
  #sentence;
  #message;
  #next;
  #restart;
  #countdown;
  #recSign;
  #listen;
  #listenLabel;
  #listenBreath;
  #listenBreathLabel;
  #record;
  #recordLabel;
  #ribbonBox;
  #ribbon;
  #title;
  #back;
  #mic;
  #log;
  #tap = new TapGuard();
  #voice = new Voice();

  /** @type {Level | null} */
  #level = null;
  /** @type {Sentence | null} */
  #text = null;
  /** @type {import("../Phrasing.js").Chunk[]} */
  #chunks = [];
  /** Breath group being read; equal to the number of chunks once the sentence is done. */
  #current = 0;
  /** Breath group being read aloud by "Read it to me", or -1. */
  #listening = -1;
  /** Whether "Read it to me" plays a breath before each group. */
  #withBreath = false;
  #listenTimer = 0;
  /** One element, so the play inside the "Read it to me" tap lets later plays through (iOS). */
  #breath = new Audio(BREATH_URL);
  /** What follows the breath now playing. */
  #afterBreath = /** @type {(() => void) | null} */ (null);

  /** The attempt in progress, logged when it ends. */
  #attempt = /** @type {{ activity: Activity, startedAt: Date } | null} */ (null);

  /** Counting down before a recording, or opening the mic for it. */
  #counting = false;
  #countTimer = 0;
  #pause = new PauseDetector();
  #pauseTimer = 0;
  /** Bumped whenever a recording starts or is abandoned, so late async results are ignored. */
  #take = 0;
  /** Seconds into the recording at each "Highlight next breath": the ends of the breath groups. */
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

  /** @param {HTMLElement} root @param {Microphone} mic @param {PracticeLog} log */
  constructor(root, mic, log) {
    this.#root = root;
    this.#mic = mic;
    this.#log = log;
    const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (root.querySelector(s));
    const button = (/** @type {string} */ s) => /** @type {HTMLButtonElement} */ (q(s));
    this.#sentence = q(".sentence");
    this.#message = q(".reading-message");
    this.#next = button('[data-action="next"]');
    this.#restart = button('[data-action="restart"]');
    this.#countdown = q(".countdown");
    this.#recSign = q(".rec-sign");
    this.#listen = button('[data-action="listen"]');
    this.#listenLabel = q('[data-action="listen"] .label');
    this.#listenBreath = button('[data-action="listen-breath"]');
    this.#listenBreathLabel = q('[data-action="listen-breath"] .label');
    this.#record = button('[data-action="record"]');
    this.#recordLabel = q('[data-action="record"] .label');
    this.#ribbonBox = q(".ribbon-box");
    this.#ribbon = new VoiceRibbon(/** @type {SVGSVGElement} */ (/** @type {unknown} */ (q(".voice-ribbon"))));
    this.#title = q(".level-title");
    this.#back = q(".back-button");
    q(".button-breath").append(breathIcon());

    this.#sentence.addEventListener("click", () => this.#tap.allow() && this.#advance());
    this.#next.addEventListener("click", () => this.#tap.allow() && this.#advance());
    this.#restart.addEventListener("click", () => this.#tap.allow() && this.#restartSentence());
    this.#listen.addEventListener("click", () => this.#tap.allow() && this.#onListen(false));
    this.#listenBreath.addEventListener("click", () => this.#tap.allow() && this.#onListen(true));
    this.#record.addEventListener("click", () => this.#tap.allow() && this.#onRecord());
    this.#record.hidden = !("getUserMedia" in (navigator.mediaDevices ?? {}) && "MediaRecorder" in globalThis);
    this.#breath.preload = "auto";
    this.#breath.addEventListener("ended", () => this.#breathDone());
    addEventListener("resize", () => this.#fit());
  }

  /** @param {Level} level @param {Sentence} sentence @param {string} backTarget where Back goes */
  start(level, sentence, backTarget) {
    this.#level = level;
    this.#text = sentence;
    this.#title.textContent = `${level.breaths} breaths`;
    this.#back.dataset.go = backTarget;
    this.#chunks = sentence.chunks;
    this.#build();
    this.#restartSentence();
  }

  get element() {
    return this.#root;
  }

  /** Stops anything that makes or records sound, closes the mic, and ends the attempt. */
  stop() {
    this.#stopListening();
    this.#stopPlaying();
    this.#endRecording();
    this.#endAttempt(false);
  }

  get #done() {
    return this.#current >= this.#chunks.length;
  }

  #restartSentence() {
    this.stop();
    this.#current = 0;
    this.#recording = null;
    this.#startAttempt("practice");
    this.#render(false);
  }

  /** @param {boolean} withBreath */
  #onListen(withBreath) {
    if (this.#counting || this.#mic.recording) return;
    if (this.#playing >= 0) this.#stopPlaying();
    else if (this.#listening >= 0) this.#stopListening();
    else if (this.#done && this.#recording) this.#startPlaying();
    else this.#startListening(withBreath);
  }

  /** @param {number} [tick] seconds into the recording where this group ended, if not now */
  #advance(tick) {
    if (this.#counting) return;
    if (this.#playing >= 0) {
      this.#stopPlaying();
    } else if (this.#listening >= 0) {
      this.#stopListening();
    } else if (!this.#done) {
      this.#current++;
      if (this.#done) {
        this.#endAttempt(true);
        if (this.#mic.recording) this.#finishRecording();
      } else if (this.#mic.recording) {
        this.#ticks.push(tick ?? this.#mic.recordingSeconds);
        this.#pause.next();
      }
      this.#render(true);
    }
  }

  // Attempts

  /** @param {Activity} activity */
  #startAttempt(activity) {
    this.#attempt = { activity, startedAt: new Date() };
  }

  /** Logs the attempt in progress, if she got past the first group. @param {boolean} completed */
  #endAttempt(completed) {
    const attempt = this.#attempt;
    this.#attempt = null;
    if (!attempt || !this.#level || !this.#text || (!completed && this.#current === 0)) return;
    this.#log.add({
      time: attempt.startedAt.toISOString(),
      breaths: this.#level.breaths,
      sentence: this.#text.id,
      text: this.#text.plain,
      activity: attempt.activity,
      completed,
      seconds: (Date.now() - attempt.startedAt.getTime()) / 1000,
    });
  }

  // Recording

  #onRecord() {
    if (this.#counting || this.#mic.recording) {
      this.#endAttempt(false);
      this.#endRecording();
      this.#current = 0;
      this.#startAttempt("practice");
      this.#render(false);
      return;
    }
    this.#stopListening();
    this.#stopPlaying();
    this.#endAttempt(false);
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
        this.#listenForPauses();
        this.#countDown(0, take);
        return;
      }
      this.#counting = false;
      this.#startAttempt("practice");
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
      this.#startAttempt("practice");
      this.#render(false);
      this.#message.textContent = "This browser can't record, sorry.";
      return;
    }
    this.#pause.next();
    this.#startAttempt("record");
    this.#render(true);
  }

  /**
   * While recording, a pause after speaking moves to the next group (and after the last one,
   * ends the recording), so she needn't tap while reading. Runs from the countdown, which teaches
   * the detector the room's quiet. A tap on the text still moves on, for the helper.
   */
  #listenForPauses() {
    this.#pause = new PauseDetector();
    let last = performance.now();
    clearInterval(this.#pauseTimer);
    this.#pauseTimer = setInterval(() => {
      const now = performance.now();
      const ended = this.#pause.update(this.#mic.rms(), (now - last) / 1000);
      last = now;
      if (ended && this.#mic.recording) this.#advance(Math.max(0, this.#mic.recordingSeconds - PAUSE_SECONDS));
    }, 20);
  }

  #finishRecording() {
    clearInterval(this.#pauseTimer);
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
    clearInterval(this.#pauseTimer);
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

  /** Reads from the start, one breath group per utterance. @param {boolean} withBreath */
  #startListening(withBreath) {
    this.#endAttempt(false);
    this.#current = 0;
    this.#withBreath = withBreath;
    this.#voice.unlock(); // with a breath first, the first group is spoken outside this tap (iOS)
    this.#speakGroup(0);
  }

  #stopListening() {
    if (this.#listening < 0) return;
    this.#listening = -1;
    clearTimeout(this.#listenTimer);
    this.#afterBreath = null;
    this.#breath.pause();
    this.#voice.cancel();
    this.#startAttempt("practice");
    this.#render(false);
  }

  /** @param {number} i */
  #speakGroup(i) {
    if (i >= this.#chunks.length) {
      this.#listening = -1;
      this.#startAttempt("practice");
      this.#render(false);
      this.#message.textContent = `Your turn. ${READ_HINT}`;
      return;
    }
    this.#listening = i;
    this.#render(i > 0);
    const chunk = this.#chunks[i];
    const breath = this.#withBreath;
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

    const voice = this.#voice.available;
    const listeningPlain = listening && !this.#withBreath;
    const listeningBreath = listening && this.#withBreath;
    this.#listen.hidden = !voice && !replay;
    this.#listen.disabled = counting || recordingNow || listeningBreath;
    this.#listen.classList.toggle("active", listeningPlain || playing);
    this.#listen.classList.toggle("replay", replay);
    this.#listenLabel.textContent = listeningPlain || playing ? "Stop" : replay ? "Hear myself" : "Read it to me";
    this.#listenBreath.hidden = !voice || replay;
    this.#listenBreath.disabled = counting || recordingNow || listeningPlain;
    this.#listenBreath.classList.toggle("active", listeningBreath);
    this.#listenBreathLabel.textContent = listeningBreath ? "Stop" : "Read it to me";

    this.#record.disabled = listening || playing;
    this.#record.classList.toggle("active", counting || recordingNow);
    this.#recordLabel.textContent = counting || recordingNow ? "Stop" : this.#recording ? "Record again" : "Record myself";

    this.#next.hidden = done || counting || recordingNow;
    this.#next.disabled = counting;
    this.#restart.hidden = !done;

    if (counting) {
      this.#message.textContent = "Get ready to read.";
    } else if (listening) {
      this.#message.textContent = "Listen to where the breaths go.";
    } else if (playing) {
      this.#message.textContent = "Listen: did each part go in one breath?";
    } else if (done) {
      this.#message.textContent = replay ? "Well done! Tap “Hear myself” to listen back." : "Well done!";
    } else {
      this.#message.textContent = READ_HINT;
    }
  }
}
