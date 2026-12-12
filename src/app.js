// @ts-check

import { loadLevels } from "./Levels.js";
import { Microphone } from "./Microphone.js";
import { PracticeLog } from "./PracticeLog.js";
import { Settings } from "./Settings.js";
import { breathIcon } from "./views/breathIcon.js";
import { BreathingView } from "./views/BreathingView.js";
import { ProgressView } from "./views/ProgressView.js";
import { ReadingView } from "./views/ReadingView.js";

const settings = new Settings("oliverius.cadence");
const screens = /** @type {HTMLElement[]} */ ([...document.querySelectorAll(".screen")]);
const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

const levels = await loadLevels();
const log = new PracticeLog();
const mic = new Microphone();
const reading = new ReadingView(byId("reading"), mic, log);
const breathing = new BreathingView(byId("breathing"), settings, mic);
const progress = new ProgressView(byId("progress"), log, levels);

/**
 * @param {string} target "menu", "levels", "progress", "box", "speech", "level-L" (its sentences)
 *   or "read-L-S" (a sentence), with 0-based indices
 */
function show(target) {
  breathing.stop();
  reading.stop();
  // The mic is opened by the tap that needs it (Record myself, Start in Long breath out) and released here.
  if (target === "menu") mic.close();
  const breathingMode = target === "box" || target === "speech" ? target : null;
  const [kind, l, s] = target.split("-");
  const id = breathingMode ? "breathing" : kind === "level" ? "sentences" : kind === "read" ? "reading" : target;
  // Visible first: the reading view measures the sentence to fit it.
  for (const screen of screens) screen.hidden = screen.id !== id;

  if (breathingMode) breathing.start(breathingMode);
  else if (kind === "level") showSentences(Number(l));
  else if (kind === "read") reading.start(levels[Number(l)], levels[Number(l)].sentences[Number(s)], `level-${l}`);
  else if (target === "levels") showLevels();
  else if (target === "progress") progress.show();
}

function showLevels() {
  const root = byId("levels");
  /** @type {HTMLElement} */ (root.querySelector(".legend-icon")).replaceChildren(breathIcon());
  const last = settings.get("level") - 1;
  /** @type {HTMLElement} */ (root.querySelector(".level-list")).replaceChildren(
    ...levels.map((level, i) => {
      const button = document.createElement("button");
      button.className = i === last ? "level-button last" : "level-button";
      button.dataset.go = `level-${i}`;
      button.innerHTML = `<span class="level-number">${i + 1}</span><span class="level-name"></span><span class="level-breaths" aria-hidden="true"></span>`;
      /** @type {HTMLElement} */ (button.querySelector(".level-name")).textContent = `${level.breaths} breaths`;
      const icons = /** @type {HTMLElement} */ (button.querySelector(".level-breaths"));
      for (let b = 0; b < level.breaths; b++) icons.append(breathIcon());
      return button;
    }),
  );
}

/** @param {number} l */
function showSentences(l) {
  settings.set("level", l + 1);
  const root = byId("sentences");
  /** @type {HTMLElement} */ (root.querySelector(".picker-title")).textContent = `${levels[l].breaths} breaths`;
  /** @type {HTMLElement} */ (root.querySelector(".sentence-list")).replaceChildren(
    ...levels[l].sentences.map((sentence, s) => {
      const button = document.createElement("button");
      button.className = "sentence-option";
      button.dataset.go = `read-${l}-${s}`;
      button.setAttribute("aria-label", sentence.plain);
      for (const chunk of sentence.chunks) {
        const unit = document.createElement("span");
        unit.className = "option-unit";
        unit.append(breathIcon(), " ", chunk.words.map((w) => w.text).join(" "));
        button.append(unit, " ");
      }
      return button;
    }),
  );
}

document.addEventListener("click", (event) => {
  const target = /** @type {HTMLElement} */ (event.target).closest("[data-go]");
  if (target instanceof HTMLElement && target.dataset.go) show(target.dataset.go);
});

show("menu");
