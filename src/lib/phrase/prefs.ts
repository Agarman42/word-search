export const PHRASE_PREFS_KEY = 'wordseek-phrase-prefs-v1';

export interface PhrasePrefs {
  largeKeys: boolean;
}

export interface PrefStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const memory = new Map<string, string>();

function defaultStore(): PrefStore {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* private mode */
  }
  return {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => {
      memory.set(key, value);
    },
  };
}

export function loadPhrasePrefs(store: PrefStore = defaultStore()): PhrasePrefs {
  try {
    const raw = store.getItem(PHRASE_PREFS_KEY);
    if (!raw) return { largeKeys: false };
    const parsed = JSON.parse(raw) as { largeKeys?: unknown };
    return { largeKeys: parsed.largeKeys === true };
  } catch {
    return { largeKeys: false };
  }
}

export function savePhrasePrefs(prefs: PhrasePrefs, store: PrefStore = defaultStore()): void {
  try {
    store.setItem(PHRASE_PREFS_KEY, JSON.stringify({ largeKeys: prefs.largeKeys === true }));
  } catch {
    /* quota or private mode */
  }
}
