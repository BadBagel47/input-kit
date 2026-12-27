// input-kit: the game asks what each player does, never which button is down.
import { createGamepads } from './gamepads.js';
import { PAD_BUTTONS, PAD_STYLES, STICK_BUTTONS, keyLabel, padLabel, styleOf } from './names.js';

export { PAD_BUTTONS, PAD_STYLES, STICK_BUTTONS, keyLabel, padLabel, styleOf };
export { VERSION } from './version.js';

const MODIFIERS = { ShiftLeft: 'ShiftRight', ControlLeft: 'ControlRight', AltLeft: 'AltRight', MetaLeft: 'MetaRight' };
const STYLE_KEY = 'input-kit-style';

/**
 * @param {object} options
 * @param {string[]} options.actions  What a player can do, at most 31. The order gives the bits in `bits()`.
 * @param {number} [options.players]  1 to 4.
 * @param {Object<string, string[]>[]} [options.keys]  One map per player: action -> up to two KeyboardEvent.code.
 * @param {Object<string, string[]>} [options.pad]  Action -> names from PAD_BUTTONS and STICK_BUTTONS, for every player.
 * @param {number} [options.deadZone]  How far a stick moves before it counts, 0 to 0.9.
 */
export function createInput(options) {
  const { actions, players = 1, deadZone = 0.2, window: win = globalThis.window } = options;
  if (!Array.isArray(actions) || !actions.length || actions.length > 31 || new Set(actions).size !== actions.length) throw new RangeError('actions: 1 to 31 different names');
  if (!Number.isInteger(players) || players < 1 || players > 4) throw new RangeError('players: 1 to 4');
  if (!(deadZone >= 0 && deadZone <= 0.9)) throw new RangeError('deadZone: 0 to 0.9');
  const doc = win.document;

  const bit = (action) => {
    const i = actions.indexOf(action);
    if (i < 0) throw new RangeError(`There is no action "${action}"`);
    return 1 << i;
  };
  const seat = (player) => {
    if (!Number.isInteger(player) || player < 1 || player > players) throw new RangeError(`There is no player ${player}`);
    return player - 1;
  };

  // ---------- which key and button does what ----------
  let keys, pad, keyBits, padBits;
  function setControls(next) {
    const newKeys = next.keys || keys || [];
    const newPad = next.pad || pad || {};
    if (newKeys.length > players) throw new RangeError('keys: one map per player');
    const newKeyBits = newKeys.map((map) => {
      const out = new Map();
      for (const [action, codes] of Object.entries(map)) {
        if (codes.length > 2) throw new RangeError(`"${action}" has more than two keys`);
        for (const code of codes) out.set(code, (out.get(code) || 0) | bit(action));
      }
      return out;
    });
    const newPadBits = new Map();
    for (const [action, names] of Object.entries(newPad)) {
      for (const name of names) {
        if (!PAD_BUTTONS.includes(name) && !STICK_BUTTONS.includes(name)) throw new RangeError(`There is no pad button "${name}"`);
        newPadBits.set(name, (newPadBits.get(name) || 0) | bit(action));
      }
    }
    // The right Shift, Ctrl, Alt and Meta count as the left ones, unless the game uses them for something else.
    const bound = new Set(newKeyBits.flatMap((map) => [...map.keys()]));
    for (const map of newKeyBits) for (const [left, right] of Object.entries(MODIFIERS)) if (map.has(left) && !bound.has(right)) map.set(right, map.get(left));
    [keys, pad, keyBits, padBits] = [newKeys, newPad, newKeyBits, newPadBits];
  }
  setControls(options);
  const usesKey = (...codes) => keyBits.some((map) => codes.some((code) => map.has(code)));

  // ---------- what is held right now, each source by itself ----------
  // The sources never share state, so letting go of a button on the screen leaves the same button on a controller alone.
  const keysDown = new Set();
  const touches = new Map(); // id -> { player, bits }
  const gamepads = createGamepads({
    players, deadZone,
    read() {
      try { return [...(win.navigator.getGamepads?.() || [])].filter((p) => p && p.connected); } catch { return []; } // a frame without permission
    },
  });
  const mine = Array.from({ length: players }, () => ({ bits: 0, before: 0, tapped: 0, fresh: 0, ignored: 0, padBits: 0, device: null }));

  function press(player, bits, device) {
    if (!bits) return;
    mine[player].tapped |= bits;
    mine[player].device = device;
  }

  // ---------- keyboard ----------
  // Keys typed into a field belong to the field, and Enter and Space on a focused button belong to the button.
  const elsewhere = (e) => {
    const el = e.target;
    if (!el || !el.closest) return false;
    if (el.isContentEditable || el.closest('input, textarea, select')) return true;
    return /^(Enter|NumpadEnter|Space)$/.test(e.code) && !!el.closest('button, a[href], summary');
  };
  // Ctrl+C and the like stay the browser's, unless the game uses that key itself.
  const shortcut = (e) => (e.ctrlKey && !usesKey('ControlLeft', 'ControlRight')) || (e.altKey && !usesKey('AltLeft', 'AltRight')) || (e.metaKey && !usesKey('MetaLeft', 'MetaRight'));
  function onKeyDown(e) {
    if (e.defaultPrevented || !usesKey(e.code) || elsewhere(e) || shortcut(e)) return;
    e.preventDefault();
    if (e.repeat) return;
    keysDown.add(e.code);
    keyBits.forEach((map, player) => press(player, map.get(e.code), 'keyboard'));
  }
  function onKeyUp(e) {
    // While Cmd is down a Mac does not tell when other keys are let go.
    if (/^Meta/.test(e.code)) keysDown.clear();
    keysDown.delete(e.code);
  }
  function letGo() {
    keysDown.clear();
    touches.clear();
    for (const p of mine) p.tapped = 0;
  }
  const onVisibility = () => { if (doc.hidden) letGo(); };
  win.addEventListener('keydown', onKeyDown);
  win.addEventListener('keyup', onKeyUp);
  win.addEventListener('blur', letGo);
  doc?.addEventListener('visibilitychange', onVisibility);

  // ---------- buttons on the screen ----------
  let nextId = 0;
  const unbind = new Set();
  function follow(el, onPoint, player) {
    const id = ++nextId;
    let pointer = null;
    const set = (e, down) => {
      const who = seat(typeof player === 'function' ? player() : player);
      const bits = onPoint(e);
      const held = touches.get(id);
      const had = held && held.player === who ? held.bits : 0;
      if (!down && !held) return; // let go by a lost focus
      touches.set(id, { player: who, bits });
      press(who, bits & ~had, 'screen');
    };
    const down = (e) => {
      if (pointer !== null || e.button > 0) return;
      e.preventDefault();
      pointer = e.pointerId;
      try { el.setPointerCapture(pointer); } catch { /* the finger is already gone */ }
      set(e, true);
    };
    const move = (e) => { if (e.pointerId === pointer) set(e, false); };
    const up = (e) => { if (e.pointerId === pointer) { pointer = null; touches.delete(id); } };
    const menu = (e) => e.preventDefault();
    const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, lostpointercapture: up, contextmenu: menu };
    for (const [type, fn] of Object.entries(events)) el.addEventListener(type, fn);
    const stop = () => { for (const [type, fn] of Object.entries(events)) el.removeEventListener(type, fn); touches.delete(id); unbind.delete(stop); };
    unbind.add(stop);
    el.style.touchAction = 'none'; // the page must not scroll under the finger
    return stop;
  }

  // ---------- the names of the buttons ----------
  let style = 'auto';
  try { const saved = win.localStorage.getItem(STYLE_KEY); if (PAD_STYLES.includes(saved)) style = saved; } catch { /* no storage */ }

  const api = {
    /** Call once per frame, before the game reads anything. */
    update() {
      gamepads.update();
      mine.forEach((p, player) => {
        let bits = 0;
        const map = keyBits[player];
        if (map) for (const code of keysDown) bits |= map.get(code) || 0;
        for (const t of touches.values()) if (t.player === player) bits |= t.bits;
        let fromPad = 0;
        const state = gamepads.seats[player]?.state;
        if (state) for (const name of state.buttons) fromPad |= padBits.get(name) || 0;
        const newOnPad = fromPad & ~p.padBits;
        p.padBits = fromPad;
        if (newOnPad || (state && (state.left.x || state.left.y || state.right.x || state.right.y))) p.device = 'pad';
        bits |= fromPad;
        // What was held when ignoreHeld() was called does nothing until it has been let go.
        p.ignored &= bits;
        const taps = (p.tapped | newOnPad) & ~p.ignored;
        p.before = p.bits;
        // A press that was let go again before this frame still counts for one frame.
        p.bits = (bits & ~p.ignored) | taps;
        p.fresh = taps | (p.bits & ~p.before);
        p.tapped = 0;
      });
    },
    held: (action, player = 1) => !!(mine[seat(player)].bits & bit(action)),
    /** True only in the frame the action begins, or begins again on another button. */
    pressed: (action, player = 1) => !!(mine[seat(player)].fresh & bit(action)),
    released: (action, player = 1) => { const p = mine[seat(player)]; return !!(p.before & ~p.bits & bit(action)); },
    /** Everything a player holds as one number, bit 0 for the first action. Small enough to send over a network. */
    bits: (player = 1) => mine[seat(player)].bits,
    /** 'left' or 'right' stick as { x, y }, -1 to 1, y down. */
    stick: (side = 'left', player = 1) => { const s = gamepads.seats[seat(player)]?.state[side === 'right' ? 'right' : 'left']; return s ? { ...s } : { x: 0, y: 0 }; },
    /** 'left' or 'right' trigger, 0 to 1. */
    trigger: (side = 'right', player = 1) => gamepads.seats[seat(player)]?.state[side === 'left' ? 'lt' : 'rt'] || 0,

    /** Everything held now does nothing until it is let go, e.g. so that the press that closes a menu is not also a shot. */
    ignoreHeld() { for (const p of mine) { p.ignored |= p.bits | p.tapped; p.tapped = 0; p.bits = p.before = p.fresh = 0; } },
    setControls,

    /** Makes an element on the page a button. `player` may be a function. Returns a function that undoes it. */
    bindButton(el, action, player = 1) { const b = bit(action); return follow(el, () => b, player); },
    /** Makes an element a direction pad with eight directions. `names` are the actions for up, down, left and right. */
    bindPad(el, names = { up: 'up', down: 'down', left: 'left', right: 'right' }, player = 1) {
      const [up, down, left, right] = [bit(names.up), bit(names.down), bit(names.left), bit(names.right)];
      return follow(el, (e) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        if (Math.hypot(x, y) < r.width * 0.09) return 0;
        const a = Math.abs(Math.atan2(y, x));
        const side = a < Math.PI * 0.375 ? right : a > Math.PI * 0.625 ? left : 0;
        const level = a > Math.PI * 0.125 && a < Math.PI * 0.875 ? (y < 0 ? up : down) : 0;
        return side | level;
      }, player);
    },

    /** The controllers: { player, id, style, connected, known }. One the browser does not recognise has player null. */
    pads: () => gamepads.list(),
    /** Gives a player's controller to another player. */
    movePad(from, to) {
      const [a, b] = [mine[seat(from)], mine[seat(to)]];
      gamepads.move(from - 1, to - 1);
      [a.padBits, b.padBits] = [b.padBits, a.padBits];
      api.ignoreHeld();
      for (const p of [a, b]) p.ignored |= p.padBits;
    },

    /** What the player used last: 'pad', 'keyboard', 'screen' or null. */
    device: (player = 1) => mine[seat(player)].device,
    /** 'auto', 'xbox' or 'playstation'. The choice is kept in the browser. */
    get style() { return style; },
    set style(next) {
      if (next !== 'auto' && !PAD_STYLES.includes(next)) throw new RangeError(`There is no button style "${next}"`);
      style = next;
      try { if (next === 'auto') win.localStorage.removeItem(STYLE_KEY); else win.localStorage.setItem(STYLE_KEY, next); } catch { /* holds until the page closes */ }
    },
    /** What to call an action for this player now: { device, text, symbol }, or null if there is nothing to press. */
    label(action, player = 1) {
      const i = seat(player);
      bit(action);
      const code = keys[i]?.[action]?.[0];
      const button = pad[action]?.[0];
      const padSeat = gamepads.seats[i];
      const byPad = button && padSeat?.connected && (mine[i].device === 'pad' || !code);
      if (byPad) return { device: 'pad', ...padLabel(button, style === 'auto' ? styleOf(padSeat.id) : style) };
      if (mine[i].device === 'screen') return null;
      if (code) return { device: 'keyboard', ...keyLabel(code) };
      return button ? { device: 'pad', ...padLabel(button, style === 'auto' ? 'xbox' : style) } : null;
    },
    /** Stops listening. */
    destroy() {
      win.removeEventListener('keydown', onKeyDown);
      win.removeEventListener('keyup', onKeyUp);
      win.removeEventListener('blur', letGo);
      doc?.removeEventListener('visibilitychange', onVisibility);
      for (const stop of [...unbind]) stop();
      letGo();
    },
  };
  return api;
}
