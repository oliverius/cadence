# Cadence

[![Open live demo](https://img.shields.io/badge/Open-Live_Demo-4f7c82?style=for-the-badge)](https://oliverius.github.io/cadence/)

Cadence is a browser-based practice tool for my daughter, who has cerebral palsy, to work on the breathing side of speech: reading sentences in breath groups instead of running out of air halfway, and breathing exercises she can follow on screen.

Running out of air mid-sentence means speaking below the lungs' resting volume, where the muscles have to squeeze actively instead of letting the chest's elastic recoil do the work. Done for a whole oral exam, that is exhausting. Breathing at planned places, where a pause sounds natural, keeps speech in the easy range.

It is made for an iPad, with big buttons and touch, and an adult sitting alongside to listen. Everything stays on the device.

## Read

Reading needs a helper: the app doesn't judge the reading, a person does.

Choose a level by the number of breaths in a sentence, from 2 to 6, then choose a sentence. Each sentence is divided into short breath groups of about 4 to 7 syllables, with a small wind icon in front of each one: take a breath only at each icon. The pauses are small, like someone reading an audiobook. She reads the blue group aloud in one go, then taps **Highlight next breath**. There is no timer, and nothing moves on by itself: to try a group again, she just reads it again. The goal is to say each group slowly and whole, without breaking words.

She practises one sentence at a time, as often as she likes, then chooses another. There is no "next sentence": it isn't a race through the list.

- **Read it to me** reads the sentence aloud the same way, slowly, one breath group at a time.
- **Read it to me** with the wind icon does the same with an audible breath in before each group, for her to copy.
- **Record myself** asks for the microphone, counts down "3, 2, breathe in", and records while she reads, with a red **Recording** sign on screen. She doesn't tap while recording: when she goes quiet after a part, the next part lights up, and the recording stops after the last one. At the end, **Hear myself** plays it back with her voice drawn as a ribbon. Red lines on the ribbon mark where each part ended, so each stretch between them is one breath group; a dip inside one is a pause where there shouldn't be one. The recording stays on the iPad and is gone when she leaves the sentence. The microphone is only on while recording.

The sentences are in `src/sentences.json`, written with `/` where to breathe, so adding more is a one-line change.

## Progress

Each sentence she reads (or records) is noted on the iPad: when, which sentence, whether she reached the end, and how long it took. Listening to **Read it to me** isn't counted. **Progress** on the main menu shows this week's total and the totals per level, and **Export CSV** sends the full list to a spreadsheet through the share sheet.

## Breathing

- **Calm breathing**: box breathing (also called square breathing). A dot goes around a square: breathe in, hold, breathe out, hold. 3, 4 or 5 seconds a side, for 3, 5 or 8 rounds. It doesn't train speech, but a calm start makes the rest go better.
- **Long breath out**: a quick breath in, then a long, steady breath out on "sss", drawn as the air in the lungs rising and falling. Speech breathing has the same shape. The breath out lasts 4 to 10 seconds, to grow with practice. With the microphone allowed, her "sss" is measured and drawn under the breath-out line, on the same time scale, with the length of each one and her best of the session. An "s" is a hiss with its energy above about 4 kHz, where voices have little, so talking nearby doesn't count.

A voice says each step ("Breathe in", "Hold", "Breathe out"), using the device's own speech, so there are no recordings; the speaker button turns it off. The choices are remembered. Tap **Pause** at any time; the screen stays on during an exercise.

On the iPad, use Safari's **Share → Add to Home Screen** to open it full screen like an app.

This is a supervised activity: an adult listens and helps. It is not a replacement for speech therapy or professional advice.

> This is not a medical device. Always use with an adult close by.
> Use safely and at your own risk.

## Run locally

```sh
py -m http.server 8000 --directory src
```

Open <http://localhost:8000>.

## Tests

```sh
node --test "tests/*.test.js"
```

The tests cover the breath-group parsing and syllable counting, the sentence levels, the practice log and its CSV, the breathing timings, the hiss detector, the voice ribbon's loudness levels and the saved settings. They need Node but nothing else, and the deploy to GitHub Pages runs them first.
