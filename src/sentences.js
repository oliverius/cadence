// @ts-check

/**
 * The reading levels. "/" marks where to breathe; everything between two marks is said on one
 * breath, slowly, without breaking words. Breath groups are short, about 4 to 7 syllables: the
 * pauses are small, like someone reading an audiobook. A good place to breathe is before "to"
 * and other prepositions. Difficulty grows with commas, clauses in the middle, long words, and
 * breaths that punctuation doesn't show.
 *
 * @typedef {{ name: string, hint: string, sentences: string[] }} Level
 */

/** @type {readonly Level[]} */
export const LEVELS = [
  {
    name: "Short sentences",
    hint: "Two short breaths.",
    sentences: [
      "My favourite subject / is history.",
      "The museum / was interesting.",
    ],
  },
  {
    name: "Commas",
    hint: "Breathe at the comma, and before “to” and “in”.",
    sentences: [
      "Today, / I am interested / in going / to the cinema.",
      "After school, / I usually / walk the dog.",
    ],
  },
  {
    name: "In the middle",
    hint: "A little sentence sits inside the big one.",
    sentences: [
      "My brother, / who lives / in Manchester, / is coming home / tomorrow.",
      "The library, / which opened / last year, / has a lovely garden.",
    ],
  },
  {
    name: "Lists and long words",
    hint: "Take your time with the long words.",
    sentences: [
      "In the summer, / we travelled / to Scotland, / climbed a mountain / and celebrated / my birthday.",
      "Photosynthesis / turns sunlight, / water / and carbon dioxide / into energy.",
    ],
  },
  {
    name: "Exam",
    hint: "Some breaths have no comma. Plan them.",
    sentences: [
      "Two hundred years ago, / the Victorians / built railways / across the country, / which changed the way / people travelled.",
      "Although the experiment / was difficult, / our results showed / that temperature / affects how quickly / a reaction happens.",
    ],
  },
];
