// @ts-check

import { LEVELS } from "./sentences.js";
import { parsePhrased } from "./Phrasing.js";
import { Settings } from "./Settings.js";
import { BreathingView } from "./views/BreathingView.js";
import { ReadingView } from "./views/ReadingView.js";

const settings = new Settings("oliverius.cadence");
const screens = /** @type {HTMLElement[]} */ ([...document.querySelectorAll(".screen")]);
const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

const reading = new ReadingView(byId("reading"), () => show("levels"));
const breathing = new BreathingView(byId("breathing"), settings);

/** @param {string} target "menu", "levels", "box", "speech" or "level-N" */
function show(target) {
  breathing.stop();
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
  if (!list) return;
  const last = settings.get("level") - 1;
  list.replaceChildren(
    ...LEVELS.map((level, i) => {
      const breaths = Math.max(...level.sentences.map((s) => parsePhrased(s).length));
      const button = document.createElement("button");
      button.className = i === last ? "level-button last" : "level-button";
      button.dataset.go = `level-${i}`;
      button.innerHTML = `<span class="level-number">${i + 1}</span><span class="level-name"></span><span class="level-breaths" aria-label="${breaths} breaths">${"’".repeat(breaths)}</span>`;
      /** @type {HTMLElement} */ (button.querySelector(".level-name")).textContent = level.name;
      return button;
    }),
  );
}

document.addEventListener("click", (event) => {
  const target = /** @type {HTMLElement} */ (event.target).closest("[data-go]");
  if (target instanceof HTMLElement && target.dataset.go) show(target.dataset.go);
});

show("menu");
