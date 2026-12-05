// The player's own pictures and every half-done puzzle, kept in IndexedDB.
// localStorage only takes text and stops at about 5 MB. IndexedDB takes the
// picture files themselves and a browser lets a site keep hundreds of
// megabytes, so no server is needed.
//
//   pics   { id, blob, thumb, w, h, added }      the player's pictures
//   saves  { id, cols, rows, seed, n, ... }      one unfinished puzzle per picture
//
// If the browser refuses (some private windows do), everything still works
// from memory until the page is closed, and `kept` is false.

const NAME = 'mini-games-keepsake';

function ask(req) {
  return new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
}

export async function openStore() {
  let db = null;
  try {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('pics')) d.createObjectStore('pics', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('saves')) d.createObjectStore('saves', { keyPath: 'id' });
    };
    db = await ask(req);
    db.onversionchange = () => db.close();
  } catch (e) { db = null; }

  const mem = { pics: new Map(), saves: new Map() };
  const os = (name, mode) => db.transaction(name, mode).objectStore(name);

  async function all(name) {
    if (!db) return [...mem[name].values()];
    try { return await ask(os(name, 'readonly').getAll()); } catch (e) { return []; }
  }
  async function get(name, id) {
    if (!db) return mem[name].get(id) || null;
    try { return (await ask(os(name, 'readonly').get(id))) || null; } catch (e) { return null; }
  }
  // false when the browser would not take it, most often because the disk is full
  async function put(name, value) {
    if (!db) { mem[name].set(value.id, value); return true; }
    try {
      const tx = db.transaction(name, 'readwrite');
      tx.objectStore(name).put(value);
      await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
      return true;
    } catch (e) { return false; }
  }
  async function del(name, id) {
    if (!db) { mem[name].delete(id); return; }
    try { await ask(os(name, 'readwrite').delete(id)); } catch (e) { /* already gone */ }
  }

  return {
    kept: !!db,
    pics: () => all('pics'),
    putPic: (p) => put('pics', p),
    async delPic(id) { await del('pics', id); await del('saves', id); },
    saves: () => all('saves'),
    save: (id) => get('saves', id),
    putSave: (s) => put('saves', s),
    delSave: (id) => del('saves', id),
    // asks the browser not to clear these pictures when the disk runs low
    async persist() {
      try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) { /* its call */ }
    },
  };
}
