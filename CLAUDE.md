# cadence

Speech breathing practice for a teenager with cerebral palsy (dysarthria): reading sentences in planned breath groups, and two breathing exercises. Used on an iPad (Safari, touch, often added to the home screen) with an adult beside her listening. Served from GitHub Pages (`src/` is the site). No microphone, no AI.

**Browser only.** No build step, no packages, no server code. Python appears only as a local test server.

## Why it's shaped this way

- She learned to break long words to be understood. The replacement habit is slowing down inside a breath group, not speeding up, so reading has **no timer**: she advances by tapping, at her own pace.
- Breath groups are about lung volume: speaking below resting volume needs active expiratory effort, which is what exhausts her. Breathing at planned, natural places keeps speech in the easy range.
- Box breathing is for calm, not speech. "Long breath out" (short in, long out on "sss") is the one with speech's timing.
- Easy UI: big targets, few choices per screen, and `TapGuard` ignores a second tap within 0.4 s, because a double tap that skips a breath group defeats the exercise.

## Layout

- `src/`: plain ES modules, `// @ts-check` with terse JSDoc types.
  - `sentences.js`: the five levels, two sentences each, written with `/` at each breath. Breath groups are 4-7 syllables (a test enforces at most 7), breathing before "to" and other prepositions: her breath is short, and small audiobook-like pauses sound natural.
  - `Phrasing.js`: parses `/`-marked text into breath groups and words; heuristic English syllable count, to size breath groups.
  - `Breathing.js`: patterns as timed phases × rounds, and `phaseAt(pattern, seconds)`. No DOM, unit-tested.
  - `Settings.js`: one JSON object in localStorage under `oliverius.cadence`; getters validate and fall back to defaults.
  - `TapGuard.js`: the double-tap guard.
  - `Voice.js`: spoken cues with the Web Speech API (`speechSynthesis`), preferring a British English voice, slightly slow. iOS speaks only after a tap, so an exercise's first cue ("Get ready") is spoken inside the Start tap. Each cue cancels the one before; `say` takes a rate and an end callback.
  - `views/breathIcon.js`: the wind icon, one per breath, in the level list and in the text.
  - `views/ReadingView.js`: breath marks and groups; shrinks the font until the sentence fits its box. The helper judges each group: Next, or Again to repeat it. "Read it to me" speaks one group per utterance (rate 0.85, 0.7 s pause after each end event, with a timeout in case the event never comes), highlighting each in coral.
  - `views/BreathingView.js`: both exercises as a path the dot follows, one segment per phase (a square for box breathing, lung volume against time for the long breath out). 3 s "get ready", pause on tab hide, screen wake lock while running. Each phase is spoken once as it starts; resuming repeats the current one.
  - `app.js`: screen switching via `data-go` attributes.
- `tests/`: `node:test`, no packages. Keep browser globals out of module top level.

## Checks

- `node --test "tests/*.test.js"`. The deploy workflow runs it before publishing.
- Typecheck: tsc (installed in a scratch folder) against `src/jsconfig.json`, 0 errors expected.
- Locally: `py -m http.server 8000 --directory src`. Python's server lets browsers cache modules, so reload hard after edits.
