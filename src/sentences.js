// @ts-check

/**
 * The reading levels. "/" marks where to breathe; everything between two marks is said on one
 * breath, slowly, without breaking words. Difficulty grows with the number of breaths, clauses
 * in the middle, breaths that punctuation doesn't show, and long words.
 *
 * @typedef {{ name: string, hint: string, sentences: string[] }} Level
 */

/** @type {readonly Level[]} */
export const LEVELS = [
  {
    name: "One breath",
    hint: "One breath for the whole sentence.",
    sentences: [
      "My favourite subject is history.",
      "The museum was really interesting.",
    ],
  },
  {
    name: "Two breaths",
    hint: "Breathe at the comma.",
    sentences: [
      "Today, / I am interested in going to the cinema.",
      "After school, / I usually walk the dog.",
    ],
  },
  {
    name: "In the middle",
    hint: "A little sentence sits inside the big one.",
    sentences: [
      "My brother, / who lives in Manchester, / is coming home tomorrow.",
      "The library, / which opened last year, / has a wonderful garden.",
    ],
  },
  {
    name: "Lists and long words",
    hint: "Take your time with the long words.",
    sentences: [
      "In the summer holidays, / we travelled to Scotland, / climbed a mountain / and celebrated my birthday.",
      "Photosynthesis, / which happens in the leaves, / turns sunlight, water and carbon dioxide / into energy.",
    ],
  },
  {
    name: "Exam",
    hint: "Some breaths have no comma. Plan them.",
    sentences: [
      "The Industrial Revolution, / which began in Britain / in the eighteenth century, / changed the way people lived, / worked and travelled.",
      "Although the experiment was difficult, / our results showed / that temperature affects / how quickly a reaction happens.",
    ],
  },
];
