// @ts-check

import { boxPattern, phaseAt, speechPattern } from "../Breathing.js";
import { BOX_ROUNDS, BOX_SECONDS, OUT_SECONDS } from "../Settings.js";
import { HissDetector } from "../Hiss.js";
import { Voice } from "../Voice.js";

/**
 * @typedef {"box" | "speech"} Mode
 * @typedef {import("../Breathing.js").Pattern} Pattern
 * @typedef {import("../Breathing.js").Moment} Moment
 * @typedef {{ x: number, y: number }} Point
 * @typedef {import("../Settings.js").Settings} Settings
 * @typedef {import("../Microphone.js").Microphone} Microphone
 * @typedef {{ t: number, level: number, hissing: boolean }} HissSample
 */

const SVG = "http://www.w3.org/2000/svg";
const READY_SECONDS = 3;

const TEXT = {
  box: {
    title: "Calm breathing",
    hint: "This is called box breathing. Follow the dot around the square.",
    names: { in: "Breathe in", hold: "Hold", out: "Breathe out" },
    spoken: { in: "Breathe in", hold: "Hold", out: "Breathe out" },
  },
  speech: {
    title: "Long breath out",
    hint: "A quick breath in, then let it out slowly on “sss”.",
    names: { in: "Breathe in", hold: "Hold", out: "Out slowly… sss" },
    // No "s" in the spoken cue: the mic would hear it as the start of her hiss.
    spoken: { in: "Breathe in", hold: "Hold", out: "Breathe out" },
  },
};

/**
 * Both breathing exercises. The pattern's timing comes from `Breathing.js`; this draws it as a
 * path the dot follows, one segment per phase. Box breathing is a square. Speech breathing is
 * lung volume against time: a steep climb (breath in) and a long, gentle slope (breath out).
 *
 * In Long breath out the microphone measures her "sss" and draws it under the slope, on the same
 * time axis, so the planned breath out and her actual hiss line up.
 */
export class BreathingView {
  #root;
  #settings;
  #svg;
  #options;
  #toggle;
  #phaseName;
  #phaseCount;
  #roundCount;
  #title;
  #hint;
  #stage;

  /** @type {Mode} */
  #mode = "box";
  /** @type {Pattern} */
  #pattern = boxPattern();
  /** @type {Point[]} corners of the path, one more than there are phases */
  #corners = [];
  /** @type {SVGPathElement[]} */
  #segments = [];
  /** @type {SVGPathElement[]} */
  #filled = [];
  #dot = /** @type {SVGCircleElement} */ (/** @type {unknown} */ (null));

  /** @type {"idle" | "running" | "paused" | "done"} */
  #state = "idle";
  #elapsed = 0;
  #lastFrame = 0;
  #frame = 0;
  /** @type {WakeLockSentinel | null} */
  #wakeLock = null;
  #mic;
  #micOn = false;
  #hiss = new HissDetector();
  /** @type {HissSample[]} this round's breath out */
  #trace = [];
  #traceRound = -1;
  #roundSeconds = 0;
  #bestSeconds = 0;
  #hissStats;
  /** @type {SVGPathElement | null} */
  #hissLevel = null;
  /** @type {SVGPathElement | null} */
  #hissOn = null;
  #hissArea = { left: 0, right: 0, mid: 0, half: 0 };
  #voice = new Voice();
  #voiceButton;
  /** The cue last spoken, so each phase is said once; null to say the current one again. */
  #lastCue = /** @type {string | null} */ (null);

  /** @param {HTMLElement} root @param {Settings} settings @param {Microphone} mic */
  constructor(root, settings, mic) {
    this.#root = root;
    this.#settings = settings;
    this.#mic = mic;
    const q = (/** @type {string} */ s) => /** @type {HTMLElement} */ (root.querySelector(s));
    this.#svg = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (q(".breathing-drawing")));
    this.#options = q(".breathing-options");
    this.#toggle = /** @type {HTMLButtonElement} */ (q('[data-action="toggle"]'));
    this.#phaseName = q(".phase-name");
    this.#phaseCount = q(".phase-count");
    this.#roundCount = q(".round-count");
    this.#title = q(".breathing-title");
    this.#hint = q(".breathing-hint");
    this.#stage = q(".stage");
    this.#hissStats = q(".hiss-stats");
    this.#voiceButton = /** @type {HTMLButtonElement} */ (q('[data-action="voice"]'));

    this.#toggle.addEventListener("click", () => this.#onToggle());
    this.#voice.enabled = settings.get("voice") === 1;
    this.#showVoice();
    this.#voiceButton.addEventListener("click", () => {
      this.#voice.enabled = !this.#voice.enabled;
      settings.set("voice", this.#voice.enabled ? 1 : 0);
      this.#showVoice();
      if (!this.#voice.enabled) this.#voice.cancel();
      else if (this.#state === "running") this.#lastCue = null;
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.#state === "running") this.#pause();
    });
  }

  get element() {
    return this.#root;
  }

  /** @param {Mode} mode */
  start(mode) {
    this.#mode = mode;
    this.#title.textContent = TEXT[mode].title;
    this.#hint.textContent = TEXT[mode].hint;
    this.#stage.dataset.mode = mode;
    this.#bestSeconds = 0;
    this.#buildOptions();
    this.#reset();
  }

  stop() {
    this.#state = "idle";
    cancelAnimationFrame(this.#frame);
    this.#releaseWakeLock();
    this.#voice.cancel();
    this.#lastCue = null;
    this.#micOn = false;
  }

  #showVoice() {
    const on = this.#voice.enabled;
    this.#voiceButton.setAttribute("aria-pressed", String(on));
    this.#voiceButton.setAttribute("aria-label", on ? "Voice on" : "Voice off");
    this.#voiceButton.classList.toggle("off", !on);
  }

  #reset() {
    this.stop();
    this.#pattern =
      this.#mode === "box"
        ? boxPattern(this.#settings.get("boxSeconds"), this.#settings.get("boxRounds"))
        : speechPattern(this.#settings.get("outSeconds"));
    this.#elapsed = 0;
    this.#trace = [];
    this.#traceRound = -1;
    this.#roundSeconds = 0;
    this.#buildDrawing();
    this.#draw();
    this.#options.classList.remove("locked");
  }

  #onToggle() {
    if (this.#state === "running") this.#pause();
    else if (this.#state === "done") {
      this.#reset();
      this.#run();
    } else this.#run();
  }

  #run() {
    if (this.#mode === "speech" && !this.#micOn) {
      this.#mic.open().then((ok) => {
        this.#micOn = ok && this.#state !== "idle";
      });
    }
    this.#state = "running";
    this.#options.classList.add("locked");
    this.#lastFrame = performance.now();
    this.#frame = requestAnimationFrame((t) => this.#tick(t));
    this.#requestWakeLock();
    this.#draw();
  }

  #pause() {
    this.#state = "paused";
    cancelAnimationFrame(this.#frame);
    this.#releaseWakeLock();
    this.#voice.cancel();
    this.#lastCue = null;
    this.#draw();
  }

  /** @param {number} now */
  #tick(now) {
    if (this.#state !== "running") return;
    // Capped so a long stall never skips a phase; the exercise pauses anyway when the page hides.
    const dt = Math.min(0.25, (now - this.#lastFrame) / 1000);
    this.#elapsed += dt;
    this.#lastFrame = now;
    if (this.#micOn) this.#listen(dt);
    this.#draw();
    if (this.#state === "running") this.#frame = requestAnimationFrame((t) => this.#tick(t));
  }

  #draw() {
    const { names, spoken } = TEXT[this.#mode];
    const ready = this.#elapsed < READY_SECONDS;
    const moment = phaseAt(this.#pattern, ready ? 0 : this.#elapsed - READY_SECONDS);
    const wasRunning = this.#state === "running";
    if (moment.done && wasRunning) {
      this.#state = "done";
      this.#releaseWakeLock();
    }
    if (wasRunning) {
      const cue = ready ? "ready" : moment.done ? "done" : `${moment.round}.${moment.index}`;
      if (cue !== this.#lastCue) {
        this.#lastCue = cue;
        this.#voice.say(ready ? "Get ready" : moment.done ? "Well done" : spoken[moment.phase.kind]);
      }
    }

    if (this.#state === "idle") {
      this.#setLabel("Ready?", "", "");
    } else if (ready) {
      this.#setLabel("Get ready", String(Math.ceil(READY_SECONDS - this.#elapsed)), "");
    } else if (this.#state === "done") {
      this.#setLabel("Well done!", "", "");
    } else {
      this.#setLabel(
        names[moment.phase.kind],
        String(Math.ceil(moment.remaining)),
        `Round ${moment.round + 1} of ${this.#pattern.rounds}`,
      );
    }
    this.#stage.dataset.phase = ready || this.#state === "idle" ? "" : moment.phase.kind;
    this.#toggle.textContent =
      this.#state === "running" ? "Pause" : this.#state === "paused" ? "Carry on" : this.#state === "done" ? "Again" : "Start";

    const active = ready || this.#state === "idle" ? { index: 0, progress: 0 } : moment;
    this.#segments.forEach((segment, i) => {
      const length = segment.getTotalLength();
      const fraction = i < active.index ? 1 : i === active.index ? active.progress : 0;
      const fill = this.#filled[i];
      fill.style.strokeDasharray = `${length}`;
      fill.style.strokeDashoffset = `${length * (1 - fraction)}`;
      fill.classList.toggle("current", i === active.index && !moment.done);
    });
    const a = this.#corners[active.index];
    const b = this.#corners[active.index + 1];
    this.#dot.setAttribute("cx", String(a.x + (b.x - a.x) * active.progress));
    this.#dot.setAttribute("cy", String(a.y + (b.y - a.y) * active.progress));
    if (this.#mode === "speech") this.#drawHiss();
  }

  /**
   * Feeds the hiss detector every frame (the breath in teaches it the room's noise floor) and
   * keeps the trace of each breath out.
   * @param {number} dt
   */
  #listen(dt) {
    const { low, high } = this.#mic.bands();
    const state = this.#hiss.update(low, high, dt);
    if (this.#elapsed < READY_SECONDS) return;
    const moment = phaseAt(this.#pattern, this.#elapsed - READY_SECONDS);
    if (moment.done || moment.phase.kind !== "out") return;
    if (moment.round !== this.#traceRound) {
      this.#traceRound = moment.round;
      this.#trace = [];
      this.#roundSeconds = 0;
      this.#hiss.reset();
      return;
    }
    this.#trace.push({ t: moment.phase.seconds - moment.remaining, level: state.level, hissing: state.hissing });
    this.#roundSeconds = Math.max(this.#roundSeconds, state.seconds);
    this.#bestSeconds = Math.max(this.#bestSeconds, this.#roundSeconds);
  }

  #drawHiss() {
    if (!this.#hissLevel || !this.#hissOn) return;
    const outSeconds = this.#pattern.phases[1].seconds;
    const { left, right, mid, half } = this.#hissArea;
    const x = (/** @type {number} */ t) => (left + ((right - left) * t) / outSeconds).toFixed(1);
    /** @param {(s: HissSample) => number} level */
    const ribbon = (level) => {
      if (this.#trace.length < 2) return "";
      const top = this.#trace.map((s) => `${x(s.t)},${(mid - 1 - level(s) * half).toFixed(1)}`);
      const bottom = this.#trace.map((s) => `${x(s.t)},${(mid + 1 + level(s) * half).toFixed(1)}`).reverse();
      return `M${top.join("L")}L${bottom.join("L")}Z`;
    };
    this.#hissLevel.setAttribute("d", ribbon((s) => s.level * 0.5));
    this.#hissOn.setAttribute("d", ribbon((s) => (s.hissing ? Math.max(0.15, s.level) : 0)));
    this.#hissStats.textContent = this.#micOn
      ? `sss ${this.#roundSeconds.toFixed(1)} s  ·  best ${this.#bestSeconds.toFixed(1)} s`
      : "";
  }

  /** @param {string} name @param {string} count @param {string} round */
  #setLabel(name, count, round) {
    this.#phaseName.textContent = name;
    this.#phaseCount.textContent = count;
    this.#roundCount.textContent = round;
  }

  #buildDrawing() {
    const svg = this.#svg;
    svg.replaceChildren();
    /** @type {{ at: Point, text: string, anchor?: string }[]} */
    let labels;
    this.#hissLevel = null;
    this.#hissOn = null;
    if (this.#mode === "box") {
      svg.setAttribute("viewBox", "0 0 400 400");
      const lo = 50, hi = 350;
      this.#corners = [
        { x: lo, y: hi }, { x: lo, y: lo }, { x: hi, y: lo }, { x: hi, y: hi }, { x: lo, y: hi },
      ];
      labels = [
        { at: { x: 22, y: 200 }, text: "in" },
        { at: { x: 200, y: 32 }, text: "hold" },
        { at: { x: 378, y: 200 }, text: "out" },
        { at: { x: 200, y: 382 }, text: "hold" },
      ];
    } else {
      svg.setAttribute("viewBox", "0 0 640 390");
      const [inPhase, outPhase] = this.#pattern.phases;
      const left = 30, right = 610, low = 260, high = 50;
      const peak = left + ((right - left) * inPhase.seconds) / (inPhase.seconds + outPhase.seconds);
      this.#corners = [{ x: left, y: low }, { x: peak, y: high }, { x: right, y: low }];
      labels = [
        { at: { x: peak, y: 30 }, text: "full" },
        { at: { x: right, y: 288 }, text: "empty", anchor: "end" },
      ];
      const base = el("line", { x1: left, y1: low, x2: right, y2: low, class: "baseline" });
      svg.append(base);
      // Her "sss", under the breath-out slope and on the same time axis.
      this.#hissArea = { left: peak, right, mid: 345, half: 36 };
      svg.append(el("line", { x1: peak, y1: 345, x2: right, y2: 345, class: "hiss-axis" }));
      const caption = el("text", { x: peak - 14, y: 345, class: "side-label", "text-anchor": "end" });
      caption.textContent = "your sss";
      this.#hissLevel = /** @type {SVGPathElement} */ (el("path", { class: "hiss-level" }));
      this.#hissOn = /** @type {SVGPathElement} */ (el("path", { class: "hiss-on" }));
      svg.append(caption, this.#hissLevel, this.#hissOn);
    }

    this.#segments = [];
    this.#filled = [];
    this.#pattern.phases.forEach((phase, i) => {
      const a = this.#corners[i];
      const b = this.#corners[i + 1];
      const d = `M${a.x} ${a.y}L${b.x} ${b.y}`;
      const track = /** @type {SVGPathElement} */ (el("path", { d, class: `track ${phase.kind}` }));
      const fill = /** @type {SVGPathElement} */ (el("path", { d, class: `fill ${phase.kind}` }));
      svg.append(track, fill);
      this.#segments.push(track);
      this.#filled.push(fill);
    });
    for (const label of labels) {
      const text = el("text", { x: label.at.x, y: label.at.y, class: "side-label", "text-anchor": label.anchor ?? "middle" });
      text.textContent = label.text;
      svg.append(text);
    }
    this.#dot = /** @type {SVGCircleElement} */ (el("circle", { r: 16, class: "dot" }));
    svg.append(this.#dot);
  }

  #buildOptions() {
    const rows =
      this.#mode === "box"
        ? [
            { label: "Seconds", key: /** @type {const} */ ("boxSeconds"), values: BOX_SECONDS },
            { label: "Rounds", key: /** @type {const} */ ("boxRounds"), values: BOX_ROUNDS },
          ]
        : [{ label: "Breath out", key: /** @type {const} */ ("outSeconds"), values: OUT_SECONDS, unit: " s" }];
    this.#options.replaceChildren();
    for (const row of rows) {
      const group = document.createElement("div");
      group.className = "option-row";
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-label", row.label);
      const name = document.createElement("span");
      name.className = "option-name";
      name.textContent = row.label;
      group.append(name);
      for (const value of row.values) {
        const button = document.createElement("button");
        button.className = "chip";
        button.setAttribute("role", "radio");
        button.textContent = `${value}${"unit" in row ? row.unit : ""}`;
        const selected = this.#settings.get(row.key) === value;
        button.setAttribute("aria-checked", String(selected));
        button.addEventListener("click", () => {
          if (this.#options.classList.contains("locked")) return;
          this.#settings.set(row.key, value);
          this.#buildOptions();
          this.#reset();
        });
        group.append(button);
      }
      this.#options.append(group);
    }
  }

  async #requestWakeLock() {
    try {
      this.#wakeLock = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {
      // Not supported or refused: the screen may dim, nothing more.
    }
  }

  #releaseWakeLock() {
    this.#wakeLock?.release().catch(() => {});
    this.#wakeLock = null;
  }
}

/** @param {string} name @param {Record<string, string | number>} attributes */
function el(name, attributes) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}
