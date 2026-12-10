// @ts-check

/** Shown range above the quiet floor: voice is roughly 30-50 dB above a quiet room. */
const RANGE_DB = 40;

/**
 * Loudness levels 0-1 for drawing, from RMS frames. Measured in dB above the recording's own
 * quiet floor (its 10th percentile), so the drawing doesn't depend on mic gain or distance.
 * @param {number[]} rms
 */
export function envelopeLevels(rms) {
  if (rms.length === 0) return [];
  const db = rms.map((r) => 20 * Math.log10(Math.max(r, 1e-6)));
  const sorted = [...db].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  const levels = db.map((d) => Math.min(1, Math.max(0, (d - floor) / RANGE_DB)));
  // Light smoothing (3 frames) so the ribbon reads as a shape, not noise.
  return levels.map((_, i) => {
    const near = levels.slice(Math.max(0, i - 1), i + 2);
    return near.reduce((a, b) => a + b, 0) / near.length;
  });
}

/**
 * The stretch of a recording worth showing: from just before the first voiced frame to just after
 * the last, so the wait before she starts doesn't take half the ribbon.
 * @param {number[]} levels from envelopeLevels @param {number} frameSeconds
 * @returns {{ start: number, end: number }} seconds
 */
export function voicedSpan(levels, frameSeconds, threshold = 0.3, padSeconds = 0.4) {
  const first = levels.findIndex((l) => l >= threshold);
  const total = levels.length * frameSeconds;
  if (first < 0) return { start: 0, end: total };
  let last = levels.length - 1;
  while (levels[last] < threshold) last--;
  return {
    start: Math.max(0, first * frameSeconds - padSeconds),
    end: Math.min(total, (last + 1) * frameSeconds + padSeconds),
  };
}
