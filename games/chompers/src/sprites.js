// Every creature and thing in Chompers, as rows of letters. One letter is one
// pixel; '.' is see-through. The letters name a colour role, and the drawing
// code fills the roles from the palette of the hour (see palette.js), so the
// same crocodile is green at noon and moonlit at night.
//
//   g croc green    d croc dark    b croc belly    e eye white    k ink (dark)
//   t tooth         i ink          j ink, lighter  s sail         w white
//   p gum pink      y gold         a plover grey   o plover buff  n beak
//
// Crocodiles face right. Things that come at the croc face left.

const S = (rows) => {
  const w = Math.max(...rows.map((r) => r.length));
  return { w, h: rows.length, rows: rows.map((r) => r.padEnd(w, '.')) };
};

// ------------------------------------------------------------- the crocodile
const RUN_TOP = [
  '.......................ddd......',
  '..........d.d.d.d.d...dekd......',
  '.....d.dddddddddddddddggggggggd.',
  '..dggggggggggggggggggggggggggggg',
  'gggg.gbbbbbbbbbbbbbbbbtgtgtgtgtg',
  '......bbbbbbbbbbbbbbbbgggggggggg',
];
const RUN_A = [...RUN_TOP, '.......gg.......gg..............', '......gg.......gg...............'];
export const CROC = {
  runA: S(RUN_A),
  runB: S([...RUN_TOP, '.........g........gg............', '.........gg........gg...........']),
  jump: S([
    '.......................ddd......',
    '..........d.d.d.d.d...dekd......',
    '.....d.dddddddddddddddggggggggd.',
    '.ggggggggggggggggggggggggggggggg',
    'gg...gbbbbbbbbbbbbbbbbtgtgtgtgtg',
    '......bbbbbbbbbbbbbbbbgggggggggg',
    '......gg..........gg............',
    '.....g..............g...........',
  ]),
  // jaws wide for a set of teeth
  chomp: S([
    '.......................ddd....gg',
    '..........d.d.d.d.d...dekd.ggggt',
    '.....d.dddddddddddddddgggggmt.t.',
    '..dggggggggggggggggggggggmmmmmm.',
    'gggg.gbbbbbbbbbbbbbbbbggmt.t.t..',
    '......bbbbbbbbbbbbbbbbgggggggggg',
    '.......gg.......gg..............',
    '......gg.......gg...............',
  ]),
  swimA: S([
    '.......................ddd......',
    '..........d.d.d.d.d...dekd......',
    '.....d.dddddddddddddddggggggggd.',
    'gggggggggggggggggggggggggggggggg',
    '.....gbbbbbbbbbbbbbbbbtgtgtgtgtg',
    '......bbbbbbbbbbbbbbbbgggggggggg',
    '....ggg........ggg..............',
    '................................',
  ]),
  swimB: S([
    '.......................ddd......',
    '..........d.d.d.d.d...dekd......',
    'gg...d.dddddddddddddddggggggggd.',
    '..dggggggggggggggggggggggggggggg',
    '.....gbbbbbbbbbbbbbbbbtgtgtgtgtg',
    '......bbbbbbbbbbbbbbbbgggggggggg',
    '...gg.........gg................',
    '..g..........g..................',
  ]),
  // flat on its belly, for ducking under low birds
  duck: S([
    '..........d.d.d.d.d...dekd......',
    '..dggggggggggggggggggggggggggggg',
    'ggggggbbbbbbbbbbbbbbbbtgtgtgtgtg',
    '......gg.......gg...gggggggggg..',
  ]),
  // after a bite: belly up, legs in the air
  dead: S(RUN_A.slice().reverse().map((r) => r.replace('e', 'd').replace('k', 'x'))),
};
// the eye sits here in every upright frame (for the shades)
export const CROC_EYE = { x: 23, y: 1 };

// the Egyptian plover: rides on the croc's head and picks its teeth
export const PLOVER = {
  perch: S([
    '....kk.',
    '...kwkn',
    'aaaakk.',
    '.aoooo.',
    '...k.k.',
  ]),
  flyA: S([
    '.aa.....',
    '..aa.kk.',
    '...akwkn',
    'aaaakk..',
    '.aoooo..',
  ]),
  flyB: S([
    '.....kk.',
    '....kwkn',
    'aaaakk..',
    '.aoooo..',
    '..aa....',
    '..a.....',
  ]),
};

// ------------------------------------------------------------- treasure
// lost dentures, chattering
export const TEETH = {
  open: S([
    '.pppppp.',
    'pwwwwwwp',
    '.w.w.w..',
    '........',
    '.w.w.w..',
    'pwwwwwwp',
    '.pppppp.',
  ]),
  shut: S([
    '........',
    '.pppppp.',
    'pwwwwwwp',
    '.wkwkwk.',
    'pwwwwwwp',
    '.pppppp.',
    '........',
  ]),
};
export const GOLD = {
  open: S([
    '.pppppp.',
    'pwywywyp',
    '.y.w.y..',
    '........',
    '.w.y.w..',
    'pywywywp',
    '.pppppp.',
  ]),
  shut: S([
    '........',
    '.pppppp.',
    'pywywywp',
    '.ykykyk.',
    'pwywywyp',
    '.pppppp.',
    '........',
  ]),
};
// a tourist's shades: worn, they take one bite for you
export const SHADES = S([
  'kkkkkkkkkk',
  '.kwkk.kwkk',
  '.kkk...kkk',
]);

// ------------------------------------------------------------- on the bank
export const JAR = S([
  '..iii..',
  '.ii.ii.',
  '..iii..',
  '.iiiii.',
  'iijjjii',
  'iiiiiii',
  'ijjjjji',
  '.iiiii.',
  '..iii..',
]);
export const BASKET = S([
  'jijijiji.',
  'ijijijiji',
  'jijijijij',
  '.ijijiji.',
]);
export const COBRA = [
  S([
    '.iii.',
    'iwiji',
    'ijjji',
    'iijii',
    '.iii.',
    '..ii.',
    '.ii..',
    '.ii..',
    '..ii.',
    '...ii',
    '...ii',
    '..ii.',
  ]),
  S([
    '..iii',
    '.iwij',
    '.ijjj',
    '.iiji',
    '..iii',
    '..ii.',
    '...ii',
    '...ii',
    '..ii.',
    '.ii..',
    '.ii..',
    '..ii.',
  ]),
];
export const SCARAB = [
  S([
    '..i.i....',
    '.iiiii...',
    'ijijijij.',
    'iiiiiiiii',
    '.i..i..i.',
  ]),
  S([
    '..i.i....',
    '.iiiii...',
    'ijijijij.',
    'iiiiiiiii',
    'i..i..i..',
  ]),
];
// the dung ball is drawn round, with a turning dot
export const IBIS = [
  S([
    '.......jjj....',
    '.......jjjj...',
    '..ii...jjjjj..',
    '.i.iiiiiiiiii.',
    'i....iiiiiiiii',
    '..........i.i.',
  ]),
  S([
    '..ii..........',
    '.i.iiiiiiiiii.',
    'i....iiiiiiiii',
    '......jjjjj.i.',
    '......jjjj....',
    '.......jj.....',
  ]),
];
// a thorn hedge, tiled along the ground under the high ledges
export const THORNS = S([
  '.i...i..',
  'iji.iji.',
  'iiiiiiii',
]);

// ------------------------------------------------------------- in the river
export const LOG = S([
  '.jiiiiiiiiiiiiiiij..',
  'ijjiiiiiiiijiiiiijj.',
  '.iiiiiiiiiiiiiiiiii.',
]);
export const LOTUS = [
  S(['.wpw.', 'jjjjj']),
  S(['jjjj']),
];
export const HIPPO = {
  // eyes and ears above the water; the rest is a shadow drawn below
  calm: S([
    '..i.i.......',
    '.iiiii......',
    'ijwiwij.....',
  ]),
  yawn: S([
    '..i.i....iii',
    '.iiiii..ii..',
    'ijwiwijii...',
  ]),
};
export const CATFISH = [
  S([
    'j..........',
    '.iiiiii...i',
    'iwiiiiiiiii',
    '.iiiiii...i',
    'j..........',
  ]),
  S([
    '.j.........',
    '.iiiiii....',
    'iwiiiiiiiii',
    '.iiiiii..i.',
    '.j.........',
  ]),
];
// the Sphinx's lost nose, at the bottom of the Nile all along
export const NOSE = S([
  '.ii.........',
  '.iji........',
  '.ijji.......',
  '.ijjji......',
  '.ijjjji.....',
  '.ijjjjji....',
  '.ijjjjjjii..',
  'iijjjjjjjii.',
  'iiiiiikkiiii',
  '.iiiiiiiiii.',
]);
export const HOOK = S([
  '.i.',
  '.i.',
  'i.i',
  'ii.',
]);

// ------------------------------------------------------------- in the earth
export const FISHBONE = S([
  '..i.i.i..i.',
  '.i.i.i.i.ii',
  'iiiiiiiiii.',
  '.i.i.i.i.ii',
  '..i.i.i..i.',
]);
export const ANKH = S([
  '.iii.',
  'i...i',
  '.iii.',
  'iiiii',
  '..i..',
  '..i..',
  '..i..',
]);
export const SKULL = S([
  '..iiiii.......',
  '.ii.i.iiiiiii.',
  'iiiiiiiiiiiiii',
  '.i.i.i.i.i.i..',
]);
