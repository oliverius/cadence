// @ts-check

/** The breath mark: two wind strokes. One icon means one breath, in the level list and the text. */
export function breathIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "breath-icon");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = '<path d="M2 9h11a3 3 0 1 0-3-3" /><path d="M2 14.5h15a3 3 0 1 1-3 3" />';
  return svg;
}
