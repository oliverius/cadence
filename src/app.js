// @ts-check

import { LEVELS } from "./sentences.js";
import { parsePhrased } from "./Phrasing.js";
import { Microphone } from "./Microphone.js";
import { Settings } from "./Settings.js";
import { breathIcon } from "./views/breathIcon.js";
import { BreathingView } from "./views/BreathingView.js";
import { ReadingView } from "./views/ReadingView.js";

const settings = new Settings("oliverius.cadence");
const screens = /** @type {HTMLElement[]} */ ([...document.querySelectorAll(".screen")]);
const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

const mic = new Microphone();
const reading = new ReadingView(byId("reading"), () => show("levels"), mic, settings);
const breathing = new BreathingView(byId("breathing"), settings, mic);

/** @param {string} target "menu", "levels", "box", "speech" or "level-N" */
function show(target) {
  breathing.stop();
  reading.stop();
  // The mic is asked for on the way into Read (inside the tap, as iOS requires) and released in the menu.
  if (target === "menu") mic.close();
  if (target === "levels") mic.open();
  const breathingMode = target === "box" || target === "speech" ? target : null;
  const level = target.startsWith("level-") ? Number(target.slice(6)) : null;
  const id = breathingMode ? "breathing" : level !== null ? "reading" : target;
  // Visible first: the reading view measures the sentence to fit it.
  for (const screen of screens) screen.hidden = screen.id !== id;

  if (breathingMode) breathing.start(breathingMode);
  else if (level !== null) {
    settings.set("level", level + 1);
    reading.start(level);
  } else if (target === "levels") buildLevels();
}

function buildLevels() {
  const list = byId("levels").querySelector(".level-list");
  const legend = byId("levels").querySelector(".legend-icon");
  if (!list || !legend) return;
  legend.replaceChildren(breathIcon());
  showBreathSound();
  const last = settings.get("level") - 1;
  list.replaceChildren(
    ...LEVELS.map((level, i) => {
      const breaths = Math.max(...level.sentences.map((s) => parsePhrased(s).length));
      const button = document.createElement("button");
      button.className = i === last ? "level-button last" : "level-button";
      button.dataset.go = `level-${i}`;
      button.innerHTML = `<span class="level-number">${i + 1}</span><span class="level-name"></span><span class="level-breaths" aria-label="${breaths} breaths"></span>`;
      /** @type {HTMLElement} */ (button.querySelector(".level-name")).textContent = level.name;
      const icons = /** @type {HTMLElement} */ (button.querySelector(".level-breaths"));
      for (let b = 0; b < breaths; b++) icons.append(breathIcon());
      return button;
    }),
  );
}

function showBreathSound() {
  const on = String(settings.get("breath"));
  for (const chip of byId("levels").querySelectorAll("[data-breath]")) {
    chip.setAttribute("aria-checked", String(/** @type {HTMLElement} */ (chip).dataset.breath === on));
  }
}

document.addEventListener("click", (event) => {
  const element = /** @type {HTMLElement} */ (event.target);
  const breath = element.closest("[data-breath]");
  if (breath instanceof HTMLElement) {
    settings.set("breath", Number(breath.dataset.breath));
    showBreathSound();
  }
  const target = element.closest("[data-go]");
  if (target instanceof HTMLElement && target.dataset.go) show(target.dataset.go);
});

show("menu");
