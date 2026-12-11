// @ts-check

/**
 * What the app remembers, as one JSON object in localStorage. Getters check what they read and
 * fall back to the default, so old or hand-edited data can't break anything, and private
 * browsing (no storage) just means nothing is remembered.
 */

export const LEVEL_COUNT = 5;
export const BOX_SECONDS = [3, 4, 5];
export const BOX_ROUNDS = [3, 5, 8];
export const OUT_SECONDS = [4, 6, 8, 10];

/** voice: 1 for spoken cues, 0 for silent. breath: 1 for the breath in before each group in "Read it to me". */
const DEFAULTS = { level: 1, boxSeconds: 4, boxRounds: 5, outSeconds: 6, voice: 1, breath: 1 };

/** @typedef {keyof typeof DEFAULTS} Key */

/** @type {Record<Key, (value: unknown) => boolean>} */
const VALID = {
  level: (v) => Number.isInteger(v) && /** @type {number} */ (v) >= 1 && /** @type {number} */ (v) <= LEVEL_COUNT,
  boxSeconds: (v) => BOX_SECONDS.includes(/** @type {number} */ (v)),
  boxRounds: (v) => BOX_ROUNDS.includes(/** @type {number} */ (v)),
  outSeconds: (v) => OUT_SECONDS.includes(/** @type {number} */ (v)),
  voice: (v) => v === 0 || v === 1,
  breath: (v) => v === 0 || v === 1,
};

export class Settings {
  #storageKey;
  #storage;

  /** @param {string} storageKey @param {Pick<Storage, "getItem" | "setItem"> | null} storage */
  constructor(storageKey, storage = safeLocalStorage()) {
    this.#storageKey = storageKey;
    this.#storage = storage;
  }

  /** @param {Key} key @returns {number} */
  get(key) {
    const value = this.#load()[key];
    return VALID[key](value) ? value : DEFAULTS[key];
  }

  /** @param {Key} key @param {number} value */
  set(key, value) {
    if (!VALID[key](value)) return;
    try {
      this.#storage?.setItem(this.#storageKey, JSON.stringify({ ...this.#load(), [key]: value }));
    } catch {
      // Storage full or blocked: not remembering is fine.
    }
  }

  /** @returns {Record<string, any>} */
  #load() {
    try {
      const data = JSON.parse(this.#storage?.getItem(this.#storageKey) ?? "{}");
      return data && typeof data === "object" ? data : {};
    } catch {
      return {};
    }
  }
}

function safeLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
