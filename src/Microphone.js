// @ts-check

import { HIGH_BAND, LOW_BAND, bandPower } from "./Hiss.js";

/**
 * @typedef {{ blob: Blob, rms: number[], frameSeconds: number, seconds: number }} Recording
 */

/**
 * The iPad's own processing is off: automatic gain would flatten the loudness changes we want to
 * see, and noise suppression treats a hiss as noise.
 */
const CONSTRAINTS = { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } };
const FRAME_SECONDS = 0.02;

/**
 * The microphone: live level and spectrum through an AnalyserNode, and recording through
 * MediaRecorder. Everything stays on the device. `open()` must be called from a tap (iOS starts
 * audio only after one); if the person says no, later calls answer no without asking again.
 */
export class Microphone {
  /** @type {AudioContext | null} */
  #context = null;
  /** @type {MediaStream | null} */
  #stream = null;
  /** @type {AnalyserNode | null} */
  #analyser = null;
  /** @type {Promise<boolean> | null} */
  #opening = null;
  #refused = false;
  /** Bumped by close(), so an opening that finishes after it is dropped. */
  #generation = 0;
  #time = new Float32Array(0);
  #freq = new Float32Array(0);

  /** @type {MediaRecorder | null} */
  #recorder = null;
  /** @type {Blob[]} */
  #chunks = [];
  /** @type {number[]} */
  #rms = [];
  #timer = 0;
  #startedAt = 0;

  get ready() {
    return this.#analyser !== null;
  }

  /** The opening in progress, if any. */
  get pending() {
    return this.#opening;
  }

  /** @returns {Promise<boolean>} */
  open() {
    if (this.#opening) {
      this.#context?.resume();
      return this.#opening;
    }
    if (this.#refused || !navigator.mediaDevices?.getUserMedia || !globalThis.AudioContext) {
      return Promise.resolve(false);
    }
    const context = new AudioContext(); // created inside the tap
    this.#context = context;
    const generation = this.#generation;
    this.#opening = (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
        if (this.#generation !== generation) {
          stream.getTracks().forEach((t) => t.stop());
          return false;
        }
        this.#stream = stream;
        await context.resume();
        const analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0;
        context.createMediaStreamSource(stream).connect(analyser);
        this.#time = new Float32Array(analyser.fftSize);
        this.#freq = new Float32Array(analyser.frequencyBinCount);
        this.#analyser = analyser;
        return true;
      } catch (error) {
        if (error instanceof DOMException && error.name === "NotAllowedError") this.#refused = true;
        if (this.#generation === generation) this.close();
        return false;
      }
    })();
    return this.#opening;
  }

  close() {
    this.#generation++;
    this.discardRecording();
    this.#stream?.getTracks().forEach((t) => t.stop());
    this.#context?.close().catch(() => {});
    this.#stream = null;
    this.#context = null;
    this.#analyser = null;
    this.#opening = null;
  }

  /** Current loudness, as RMS of the last ~40 ms. */
  rms() {
    if (!this.#analyser) return 0;
    this.#analyser.getFloatTimeDomainData(this.#time);
    let sum = 0;
    for (const x of this.#time) sum += x * x;
    return Math.sqrt(sum / this.#time.length);
  }

  /** Linear power in the low (voice) and high (hiss) bands. */
  bands() {
    if (!this.#analyser || !this.#context) return { low: 0, high: 0 };
    this.#analyser.getFloatFrequencyData(this.#freq);
    const binHz = this.#context.sampleRate / this.#analyser.fftSize;
    return {
      low: bandPower(this.#freq, binHz, LOW_BAND[0], LOW_BAND[1]),
      high: bandPower(this.#freq, binHz, HIGH_BAND[0], HIGH_BAND[1]),
    };
  }

  get recording() {
    return this.#recorder !== null;
  }

  /** Seconds since the recording started. */
  get recordingSeconds() {
    return this.#recorder ? (performance.now() - this.#startedAt) / 1000 : 0;
  }

  startRecording() {
    if (!this.#stream || !globalThis.MediaRecorder) return false;
    this.discardRecording();
    const recorder = new MediaRecorder(this.#stream);
    this.#chunks = [];
    this.#rms = [];
    recorder.addEventListener("dataavailable", (e) => e.data.size > 0 && this.#chunks.push(e.data));
    recorder.start();
    this.#recorder = recorder;
    this.#startedAt = performance.now();
    this.#timer = setInterval(() => this.#rms.push(this.rms()), FRAME_SECONDS * 1000);
    return true;
  }

  /** @returns {Promise<Recording | null>} */
  stopRecording() {
    const recorder = this.#recorder;
    if (!recorder) return Promise.resolve(null);
    const seconds = this.recordingSeconds;
    const rms = this.#rms;
    const chunks = this.#chunks;
    clearInterval(this.#timer);
    this.#recorder = null;
    return new Promise((resolve) => {
      recorder.addEventListener("stop", () => {
        resolve({ blob: new Blob(chunks, { type: recorder.mimeType }), rms, frameSeconds: FRAME_SECONDS, seconds });
      });
      recorder.stop();
    });
  }

  discardRecording() {
    clearInterval(this.#timer);
    if (this.#recorder && this.#recorder.state !== "inactive") this.#recorder.stop();
    this.#recorder = null;
  }
}
