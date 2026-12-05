// The games on the front page, in the order they are shown.
//
// To add a game: give it a folder games/<id>/ with an index.html that loads
// src/main.js, then add an entry here. Its card picture is drawn by the
// function of the same id in art.js; a game without one gets a plain picture
// in its own colours.
//
//   id       folder name under games/, also the game's name in localStorage
//   name     shown on the card
//   colors   a few CSS colours for the card and its fallback picture
//   tags     a few words under the name
//   best     (store) => text for the card, or null. store reads this game's
//            saved data (see shared/storage.js).

const fmt = (n) => Number(n).toLocaleString('en-US');

export const GAMES = [
  {
    id: 'bubbles',
    name: 'Bubbles',
    tags: ['shooter', 'puzzle', 'one hand'],
    colors: ['#b5523f', '#d9a646', '#5f7a43', '#4d8bb0', '#7a4d6e', '#e6dcc4'],
    best(store) {
      const wins = store.get('wins', []);
      return Array.isArray(wins) && wins.length && wins[0].s > 0 ? 'Best: ' + fmt(wins[0].s) + ' of a million' : null;
    },
  },
  {
    id: 'foxfire',
    name: 'Foxfire',
    tags: ['lines', 'puzzle', 'calm'],
    colors: ['#ff7f4f', '#ffcf4d', '#8ed65c', '#58b6f5', '#a878ee', '#4fdcc0'],
    best(store) {
      const best = store.get('best', 0);
      return best > 0 ? 'Best: ' + fmt(best) : null;
    },
  },
  {
    id: 'moonseed',
    name: 'Moonseed',
    tags: ['2048', 'puzzle', 'swipe'],
    colors: ['#2b4a78', '#1f5a4c', '#6a4585', '#8e3a40', '#f6d58a', '#bfe4e0'],
    best(store) {
      const best = store.get('best', 0);
      return best > 0 ? 'Best: ' + fmt(best) + (store.get('bestRank', 0) >= 11 ? ', and the moon' : '') : null;
    },
  },
  {
    id: 'whalesong',
    name: 'Whalesong',
    tags: ['blocks', 'classic', 'calm'],
    colors: ['#3aa7a9', '#e7b63f', '#9d7fd6', '#5aa870', '#e2705f', '#4f84dc'],
    best(store) {
      const best = store.get('best', 0);
      return best > 0 ? 'Best: ' + fmt(best) : null;
    },
  },
  {
    id: 'chompers',
    name: 'Chompers',
    tags: ['runner', 'pixel', 'reflexes'],
    colors: ['#477a4c', '#ff9255', '#8b4a7a', '#241a4a', '#ff8ea4', '#fffaf0'],
    best(store) {
      const best = store.get('best', 0);
      return best > 0 ? 'Best: ' + fmt(best) : null;
    },
  },
  {
    id: 'sundunk',
    name: 'Sundunk',
    tags: ['basketball', 'one tap', 'reflexes'],
    colors: ['#2a2a6c', '#c2466f', '#ff8a4a', '#ffd27a', '#f08a3c', '#fff3dc'],
    best(store) {
      const best = store.get('best', 0);
      return best > 0 ? 'Best: ' + fmt(best) : null;
    },
  },
  {
    id: 'keepsake',
    name: 'Keepsake',
    tags: ['jigsaw', 'your photos', 'calm'],
    colors: ['#18302f', '#f6d58a', '#f08d5e', '#3f8f9a', '#7a4d6e', '#eadfc6'],
    best(store) {
      const most = store.get('most', 0);
      return most > 0 ? 'Largest: ' + fmt(most) + ' pieces' : null;
    },
  },
];
