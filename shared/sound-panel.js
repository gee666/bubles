// The sound settings every game shares: background sound and game sounds, each
// with its own switch and its own volume. The game gives it a button; a tap on
// the button opens a small panel under it.
//
//   import { soundPanel } from '../../../shared/sound-panel.js';
//   const panel = soundPanel({
//     store,                      // the game's gameStorage(); settings are kept under 'audio'
//     button: $('snd'),           // gets the class 'off' while everything is silent
//     onChange({ music, fx }, which, done) { sound.setLevels(music, fx); },
//   });
//   panel.music, panel.fx         // the current levels
//   panel.toggleAll()             // silence everything, or bring it back (for a mute key)
//
// A level is 0 when that kind of sound is switched off. Otherwise it runs from
// 0 to 1.25, and 1 is the loudness the game was mixed for, so a game multiplies
// its own gain by it. onChange is called once at the start and on every change.
// `which` is 'music' or 'fx' when one slider or switch moved, and `done` is true
// when the finger has left the slider, which is a good moment to play a sample.
//
// A game that only had one on/off setting before, saved as `sound`, keeps it:
// off there means both are off here.

const DEFAULT = 0.8; // slider position that gives level 1
const ROWS = [['music', 'Background'], ['fx', 'Game sounds']];

const CSS = `
.sp { position: fixed; z-index: 50; width: 236px; max-width: calc(100vw - 16px); box-sizing: border-box; padding: 12px 16px 14px; color: #eadfc6; background: rgba(12,16,30,.92);
  border: 1.5px solid rgba(234,223,198,.4); border-radius: 20px 24px 22px 18px; box-shadow: 0 10px 34px rgba(0,0,0,.6); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  font: 500 22px/1.1 Caveat, 'Segoe Print', cursive; text-shadow: none; text-align: left; pointer-events: auto; touch-action: manipulation;
  opacity: 0; transform: translateY(-6px) scale(.97); transform-origin: top right; visibility: hidden; transition: opacity .2s, transform .2s, visibility 0s .2s; }
.sp.open { opacity: 1; transform: none; visibility: visible; transition: opacity .2s, transform .2s; }
.sp-row + .sp-row { margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(234,223,198,.16); }
.sp-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 32px; cursor: pointer; }
.sp-switch { position: relative; flex: none; width: 46px; height: 26px; margin: 0; -webkit-appearance: none; appearance: none; border-radius: 13px; background: rgba(234,223,198,.2); border: 1.5px solid rgba(234,223,198,.4); cursor: pointer; transition: background .2s; }
.sp-switch::after { content: ''; position: absolute; left: 2px; top: 2px; width: 19px; height: 19px; border-radius: 50%; background: #eadfc6; opacity: .6; transition: transform .2s, opacity .2s; }
.sp-switch:checked { background: #d9a646; border-color: #f6d58a; }
.sp-switch:checked::after { transform: translateX(20px); opacity: 1; }
.sp-switch:focus-visible, .sp-vol:focus-visible { outline: 2px dashed #eadfc6; outline-offset: 3px; }
.sp-vol { display: block; width: 100%; height: 30px; margin: 4px 0 0; padding: 0; -webkit-appearance: none; appearance: none; background: none; cursor: pointer; touch-action: pan-y; transition: opacity .2s; }
.sp-row.off .sp-vol { opacity: .4; }
.sp-vol::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: linear-gradient(90deg, #f6d58a var(--at, 80%), rgba(234,223,198,.22) var(--at, 80%)); }
.sp-vol::-moz-range-track { height: 6px; border-radius: 3px; background: rgba(234,223,198,.22); }
.sp-vol::-moz-range-progress { height: 6px; border-radius: 3px; background: #f6d58a; }
.sp-vol::-webkit-slider-thumb { -webkit-appearance: none; width: 22px; height: 22px; margin-top: -8px; border-radius: 50%; background: #eadfc6; border: 0; box-shadow: 0 1px 6px rgba(0,0,0,.6); }
.sp-vol::-moz-range-thumb { width: 22px; height: 22px; border-radius: 50%; background: #eadfc6; border: 0; box-shadow: 0 1px 6px rgba(0,0,0,.6); }
`;

function read(store) {
  const saved = store.get('audio', null) || {}, legacyOff = store.get('sound', true) === false && !store.get('audio', null);
  const one = (o) => ({ on: o && typeof o.on === 'boolean' ? o.on : !legacyOff, vol: o && o.vol >= 0 && o.vol <= 1 ? o.vol : DEFAULT });
  return { music: one(saved.music), fx: one(saved.fx) };
}

export function soundPanel({ store, button, onChange }) {
  const set = read(store);
  const level = (k) => (set[k].on ? set[k].vol / DEFAULT : 0);
  const levels = () => ({ music: level('music'), fx: level('fx') });

  if (!document.getElementById('sp-css')) {
    const st = document.createElement('style'); st.id = 'sp-css'; st.textContent = CSS; document.head.append(st);
  }
  const box = document.createElement('div');
  box.className = 'sp'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Sound');
  const ui = {};
  for (const [k, name] of ROWS) {
    const row = document.createElement('div'); row.className = 'sp-row';
    const head = document.createElement('label'); head.className = 'sp-head';
    const text = document.createElement('span'); text.textContent = name;
    const sw = document.createElement('input'); sw.type = 'checkbox'; sw.className = 'sp-switch'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-label', name);
    head.append(text, sw);
    const vol = document.createElement('input'); vol.type = 'range'; vol.className = 'sp-vol'; vol.min = 0; vol.max = 100; vol.step = 1; vol.setAttribute('aria-label', name + ' volume');
    row.append(head, vol); box.append(row);
    ui[k] = { row, sw, vol };
    sw.addEventListener('change', () => { set[k].on = sw.checked; if (sw.checked && set[k].vol < 0.05) set[k].vol = DEFAULT; changed(k, true); });
    vol.addEventListener('input', () => { set[k].vol = vol.value / 100; set[k].on = set[k].vol > 0; changed(k, false); });
    vol.addEventListener('change', () => changed(k, true));
  }
  document.body.append(box);

  function paint() {
    for (const [k] of ROWS) {
      const u = ui[k];
      u.sw.checked = set[k].on; u.vol.value = Math.round(set[k].vol * 100);
      u.vol.style.setProperty('--at', Math.round(set[k].vol * 100) + '%');
      u.row.classList.toggle('off', !set[k].on);
    }
    const silent = !set.music.on && !set.fx.on;
    button.classList.toggle('off', silent);
    button.setAttribute('aria-expanded', box.classList.contains('open'));
  }
  function changed(which, done) {
    paint();
    if (done) store.set('audio', set);
    if (onChange) onChange(levels(), which, done);
  }

  function place() {
    const r = button.getBoundingClientRect(), w = box.offsetWidth;
    box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    box.style.top = Math.min(r.bottom + 8, Math.max(8, innerHeight - box.offsetHeight - 8)) + 'px';
  }
  function open(on) { box.classList.toggle('open', on); if (on) place(); paint(); }

  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', (e) => { e.stopPropagation(); open(!box.classList.contains('open')); });
  // keys and taps inside the panel are for the panel, not for the game under it
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown', 'touchstart']) box.addEventListener(type, (e) => e.stopPropagation());
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { open(false); button.focus(); } });
  document.addEventListener('pointerdown', (e) => { if (e.target !== button && !button.contains(e.target)) open(false); });
  addEventListener('resize', () => { if (box.classList.contains('open')) place(); });

  paint();
  if (onChange) onChange(levels(), null, false);

  return {
    get music() { return level('music'); },
    get fx() { return level('fx'); },
    get open() { return box.classList.contains('open'); },
    close() { open(false); },
    // one key to silence everything; pressing it again brings back what was on before
    toggleAll() {
      if (set.music.on || set.fx.on) { this.was = { music: set.music.on, fx: set.fx.on }; set.music.on = set.fx.on = false; }
      else { const w = this.was || { music: true, fx: true }; set.music.on = w.music || !w.fx; set.fx.on = w.fx || !w.music; }
      changed(null, true);
      return set.music.on || set.fx.on;
    },
  };
}
