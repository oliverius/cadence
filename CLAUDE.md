# cadence

Speech breathing practice for a teenager with cerebral palsy (dysarthria): reading sentences in planned breath groups, and two breathing exercises. Used on an iPad (Safari, touch, often added to the home screen) with an adult beside her listening; phones work too (a compact layout under 520 px wide or 500 px tall). Served from GitHub Pages (`src/` is the site). No microphone, no AI.

**Browser only.** No build step, no packages, no server code. Python appears only as a local test server.

## Why it's shaped this way

- She learned to break long words to be understood. The replacement habit is slowing down inside a breath group, not speeding up, so reading has **no timer**: she advances by tapping, at her own pace.
- Breath groups are about lung volume: speaking below resting volume needs active expiratory effort, which is what exhausts her. Breathing at planned, natural places keeps speech in the easy range.
- Microphone: everything stays on the device. Opened only by the tap that needs it: "Record myself" in Read (closed again when the recording ends, so it is never on unseen; recording silently was a surprise) and Start in Long breath out (released in the menu). No speech-to-text: recognisers "fix" broken words and do poorly on dysarthric speech, and the question is timing, not words.
- Box breathing is for calm, not speech. "Long breath out" (short in, long out on "sss") is the one with speech's timing.
- Easy UI: big targets, few choices per screen, and `TapGuard` ignores a second tap within 0.4 s, because a double tap that skips a breath group defeats the exercise.

## Layout

- `src/`: plain ES modules, `// @ts-check` with terse JSDoc types.
  - `sentences.js`: the five levels, two sentences each, written with `/` at each breath. Breath groups are 4-7 syllables (a test enforces at most 7), breathing before "to" and other prepositions: her breath is short, and small audiobook-like pauses sound natural.
  - `Phrasing.js`: parses `/`-marked text into breath groups and words; heuristic English syllable count, to size breath groups.
  - `Breathing.js`: patterns as timed phases × rounds, and `phaseAt(pattern, seconds)`. No DOM, unit-tested.
  - `Settings.js`: one JSON object in localStorage under `oliverius.cadence`; getters validate and fall back to defaults.
  - `TapGuard.js`: the double-tap guard.
  - `Microphone.js`: `getUserMedia` with echo cancellation, noise suppression and auto gain off (auto gain flattens the loudness we draw; suppression eats a hiss). An AnalyserNode for level and spectrum, MediaRecorder for recordings with RMS frames every 20 ms. `open()` must run inside a tap (iOS); a refusal is remembered.
  - `Hiss.js`: `HissDetector`, pure: hissing = high band (4-10 kHz) at least 12 dB above its floor and twice the low band (100-2000 Hz), for 0.1 s; ends after 0.3 s without. The floor is the 10th percentile of the last 3 s of high band (frozen while hissing), after 0.5 s of warm-up, and frames under -120 dB are ignored: a just-opened analyser gives near-silent frames that once set the floor so low that room quiet counted as a hiss.
  - `Envelope.js`: RMS frames to 0-1 levels above the recording's own 10th-percentile floor; `voicedSpan` trims the quiet ends.
  - `Voice.js`: spoken cues with the Web Speech API (`speechSynthesis`), preferring a British English voice, slightly slow. iOS speaks only after a tap, so an exercise's first cue ("Get ready") is spoken inside the Start tap. Each cue cancels the one before; `say` takes a rate and an end callback; `unlock` speaks silence inside a tap when the first real cue comes later.
  - `views/breathIcon.js`: the wind icon, one per breath, in the level list and in the text.
  - `views/VoiceRibbon.js`: a recording as a mirrored loudness ribbon (SVG), red ticks at the "Next part" taps, and a playhead.
  - `views/ReadingView.js`: breath marks and groups; shrinks the font until the sentence fits its box and no breath group wraps (a split group reads as two), measured all bold like the highlighted group so the size holds while reading. Three uses of a sentence. Practice: "Next part" in the card (or a tap on the text) moves to the next group; nothing moves by itself, so trying a group again needs no button ("Start again" restarts the sentence). "Read it to me" plays a recorded breath in (`media/breath-in.wav`, for her to copy; On/Off under the level list, remembered as `breath`, since some find it annoying), then speaks the group as one utterance (rate 0.85, 0.3 s pause after each end event, 0.7 s without the breath, with timeouts in case an end event never comes), highlighting each in coral. One reused `Audio` element, first played inside the tap; the tap also speaks a silent utterance, since the first group's speech now starts after the breath (iOS). "Record myself": opens the mic in the tap, counts down "3", "2", "Breathe in" over the card, then records while she steps through with "Next part", with a red "Recording" pill in the card (where "Start again" sits otherwise). At the end the mic closes, and "Hear myself" plays from the trimmed start, highlighting the group the "Next part" taps say was being read.
  - `views/BreathingView.js`: both exercises as a path the dot follows, one segment per phase (a square for box breathing, lung volume against time for the long breath out). 3 s "get ready", pause on tab hide, screen wake lock while running. Each phase is spoken once as it starts; resuming repeats the current one. In Long breath out the detector runs every frame (the breath in teaches it the floor) and each breath out's hiss is drawn under the slope on the same time axis. The spoken cue for the breath out has no "s", or the mic would hear it as her hiss.
  - `app.js`: screen switching via `data-go` attributes.
  - `media/breath-in.wav`: one real inhale, mono 44.1 kHz 16-bit, trimmed to 0.94 s with short fades and peak-normalised to -13 dBFS (-3 was too loud next to the voice). The level is baked in because iOS ignores `audio.volume`. Kept as WAV: lossy codecs smear noise, and a breath is all noise.
- `tests/`: `node:test`, no packages. Keep browser globals out of module top level.

## Checks

- `node --test "tests/*.test.js"`. The deploy workflow runs it before publishing.
- Typecheck: tsc (installed in a scratch folder) against `src/jsconfig.json`, 0 errors expected.
- The browser pane has no mic: test with a fake one, a `MediaStreamDestination` fed by filtered noise (hiss) or a tone (voice), returned from a patched `getUserMedia`. Hand out cloned tracks each call, because closing the mic stops them. Keep the pane visible: when hidden, frames drop to a few per second.
- Locally: `py -m http.server 8000 --directory src`. Python's server lets browsers cache modules, so reload hard after edits.
