// Every game on the site shares one localStorage, so each keeps its data under
// its own name:  mini-games:<game>:<key>
//
//   import { gameStorage } from '../../../shared/storage.js';
//   const store = gameStorage('bubbles');
//   store.get('wins', []);  store.set('wins', list);
//
// Values go in and come out as JSON. Private mode or a full disk never throws;
// get() returns the fallback and set() returns false.

export const PREFIX = 'mini-games:';

export const storageKey = (game, key) => PREFIX + game + ':' + key;

export function gameStorage(game, area) {
  const s = area || safeLocal();
  return {
    key: (key) => storageKey(game, key),
    get(key, fallback = null) {
      try {
        const raw = s && s.getItem(storageKey(game, key));
        return raw === null || raw === undefined ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { s.setItem(storageKey(game, key), JSON.stringify(value)); return true; } catch (e) { return false; }
    },
    remove(key) {
      try { s.removeItem(storageKey(game, key)); } catch (e) { /* nothing to remove */ }
    },
    // Moves a value kept under an older, unprefixed key to its new place, once.
    adopt(key, oldKey) {
      try {
        if (!s || s.getItem(storageKey(game, key)) !== null) return;
        const raw = s.getItem(oldKey);
        if (raw === null) return;
        s.setItem(storageKey(game, key), raw); s.removeItem(oldKey);
      } catch (e) { /* storage unavailable */ }
    },
  };
}

function safeLocal() {
  try { return window.localStorage; } catch (e) { return null; }
}
