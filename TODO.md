# TODO

- Paste your own text and get breath groups suggested: split at punctuation, then before conjunctions and prepositions when a group goes over a syllable budget, with taps between words to add or remove a breath. `Phrasing.countSyllables` is the start.
- A syllable budget per breath that grows with practice, and a small log of sessions to show it.
- Check the hiss detector and the reading ribbon against real recordings on the iPad: the thresholds in `src/Hiss.js` were tuned on synthetic noise.
- Flag pauses inside a breath group automatically, once real recordings show where her breaks sit against normal "t" and "k" closures (about 50-150 ms of silence).
- Keep the sss best across sessions, and the s/z ratio (longest "sss" over longest "zzz").
- A layout with one breath group per line, as an easier step before normal running text.
