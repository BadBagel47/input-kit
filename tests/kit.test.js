import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInput, keyLabel, padLabel, styleOf, VERSION, PAD_BUTTONS } from '../src/index.js';
import { stickValue } from '../src/gamepads.js';

const ACTIONS = ['up', 'down', 'left', 'right', 'jump', 'fire'];
const PAD = { up: ['UP', 'LS_UP'], down: ['DOWN', 'LS_DOWN'], left: ['LEFT', 'LS_LEFT'], right: ['RIGHT', 'LS_RIGHT'], jump: ['A'], fire: ['X', 'RT'] };
const KEYS = [{ left: ['ArrowLeft', 'KeyA'], jump: ['Space'], fire: ['ShiftLeft'] }, { left: ['Numpad4'], jump: ['Numpad0'] }];
const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)';
const DUALSENSE = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';

function setup(options = {}) {
  const win = new EventTarget();
  const stored = new Map();
  Object.assign(win, {
    pads: [], document: Object.assign(new EventTarget(), { hidden: false }), stored,
    localStorage: { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, v), removeItem: (k) => stored.delete(k) },
  });
  win.navigator = { getGamepads: () => win.pads };
  const input = createInput({ actions: ACTIONS, players: 2, keys: KEYS, pad: PAD, window: win, ...options });
  const key = (type, code, more = {}) => {
    const e = Object.assign(new Event(type, { cancelable: true }), { code, repeat: false, ...more });
    if (more.on) Object.defineProperty(e, 'target', { value: more.on });
    win.dispatchEvent(e);
    return e;
  };
  return { win, input, down: (c, m) => key('keydown', c, m), up: (c, m) => key('keyup', c, m) };
}
const makePad = (index = 0, id = XBOX, mapping = 'standard') => ({
  index, id, mapping, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  hold(name, on = true) { this.buttons[PAD_BUTTONS.indexOf(name)] = { pressed: on, value: on ? 1 : 0 }; return this; },
});
// A finger on an element, as far as the kit sees it.
function makeElement() {
  const el = Object.assign(new EventTarget(), { style: {}, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) });
  const send = (type) => (x = 50, y = 50, pointerId = 1) => el.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { clientX: x, clientY: y, pointerId, button: 0 }));
  return Object.assign(el, { down: send('pointerdown'), move: send('pointermove'), up: send('pointerup') });
}

test('a key is pressed for one frame, held until let go, and then released for one frame', () => {
  const { input, down, up } = setup();
  assert.ok(down('Space').defaultPrevented);
  input.update();
  assert.deepEqual([input.pressed('jump'), input.held('jump'), input.released('jump')], [true, true, false]);
  input.update();
  assert.deepEqual([input.pressed('jump'), input.held('jump')], [false, true]);
  up('Space'); input.update();
  assert.deepEqual([input.held('jump'), input.released('jump')], [false, true]);
  input.update();
  assert.equal(input.released('jump'), false);
});

test('a tap between two frames is not lost, and lasts one frame', () => {
  const { input, down, up } = setup();
  down('Space'); up('Space'); input.update();
  assert.ok(input.pressed('jump') && input.held('jump') && input.bits() === 16);
  input.update();
  assert.ok(!input.held('jump') && input.released('jump'));
});

test('letting go and pressing again within a frame is a new press', () => {
  const { input, down, up } = setup();
  down('Space'); input.update(); up('Space'); down('Space'); input.update();
  assert.ok(input.pressed('jump'));
});

test('two keys for one action, and two players on one keyboard', () => {
  const { input, down, up } = setup();
  down('ArrowLeft'); down('KeyA'); down('Numpad0'); input.update();
  up('ArrowLeft'); input.update();
  assert.ok(input.held('left') && !input.held('left', 2) && input.held('jump', 2) && !input.held('jump'));
});

test('the right Shift counts as the left one, unless the game uses it', () => {
  const a = setup(); a.down('ShiftRight'); a.input.update();
  assert.ok(a.input.held('fire'));
  const b = setup({ keys: [{ fire: ['ShiftLeft'] }, { fire: ['ShiftRight'] }] }); b.down('ShiftRight'); b.input.update();
  assert.ok(!b.input.held('fire') && b.input.held('fire', 2));
});

test('no key gets stuck: lost focus, hidden page, and keys let go while Cmd is down', () => {
  for (const lose of [(s) => s.win.dispatchEvent(new Event('blur')), (s) => { s.win.document.hidden = true; s.win.document.dispatchEvent(new Event('visibilitychange')); }, (s) => s.up('MetaLeft')]) {
    const s = setup(); s.down('KeyA'); s.input.update(); lose(s); s.input.update();
    assert.ok(!s.input.held('left'));
    s.down('KeyA', { repeat: true }); s.input.update();
    assert.ok(!s.input.held('left'), 'a repeat is not a press');
  }
});

test('typing, shortcuts and focused buttons are left alone', () => {
  const { input, down } = setup();
  const field = { closest: (s) => (s.includes('input') ? {} : null) };
  const button = { closest: (s) => (s.includes('button') ? {} : null) };
  assert.ok(!down('KeyA', { on: field }).defaultPrevented);
  assert.ok(!down('Space', { on: button }).defaultPrevented);
  assert.ok(!down('KeyA', { ctrlKey: true }).defaultPrevented);
  assert.ok(!down('KeyQ').defaultPrevented);
  input.update();
  assert.equal(input.bits(), 0);
  down('KeyA', { on: button }); input.update();
  assert.ok(input.held('left'), 'other keys work with a button focused');
});

test('the direction pad, the stick and the trigger of a controller', () => {
  const { win, input } = setup();
  const pad = makePad().hold('LEFT').hold('A'); win.pads = [null, pad];
  input.update();
  assert.ok(input.held('left') && input.pressed('jump') && !input.held('left', 2));
  pad.hold('LEFT', false).hold('A', false); pad.axes = [0.8, 0, 0, -1]; pad.buttons[7] = { pressed: false, value: 0.7 };
  input.update();
  assert.ok(input.held('right') && !input.held('left') && input.held('fire'));
  assert.equal(input.trigger('right'), 0.7);
  assert.ok(Math.abs(input.stick('left').x - 0.75) < 1e-9 && input.stick('right').y === -1);
  assert.equal(input.device(), 'pad');
});

test('a stick does not flicker at the edge, and rests inside the dead zone', () => {
  const { win, input } = setup();
  const pad = makePad().hold('A'); win.pads = [pad]; input.update();
  const at = (x) => { pad.axes[0] = x; input.update(); return input.held('right'); };
  assert.deepEqual([at(0.45), at(0.55), at(0.45), at(0.3), at(0.45)], [false, true, true, false, false]);
  assert.deepEqual(stickValue(0.1, 0.1, 0.2), { x: 0, y: 0 });
  assert.ok(Math.abs(Math.hypot(...Object.values(stickValue(1, 1, 0.2))) - 1) < 1e-9);
});

test('controllers join in the order they are used, and get their place back', () => {
  const { win, input } = setup();
  const first = makePad(0), second = makePad(1, DUALSENSE), third = makePad(2, 'Another (045e)');
  win.pads = [first, second, third]; input.update();
  assert.deepEqual(input.pads(), []);
  second.hold('B'); input.update(); first.hold('B'); input.update(); third.hold('A'); input.update();
  assert.deepEqual(input.pads().map((p) => [p.player, p.style]), [[1, 'playstation'], [2, 'xbox']]);
  second.hold('A'); input.update();
  win.pads = [first]; input.update();
  assert.ok(!input.held('jump') && input.released('jump') && input.pads()[0].connected === false);
  const back = makePad(3, DUALSENSE); win.pads = [first, back]; input.update();
  assert.ok(input.pads()[0].connected, 'back without a press, at another number');
  back.hold('A'); input.update();
  assert.ok(input.held('jump', 1));
});

test('two identical controllers keep their own places', () => {
  const { win, input } = setup();
  const a = makePad(0).hold('B'), b = makePad(1); win.pads = [a, b]; input.update(); b.hold('B'); input.update();
  win.pads = []; input.update(); win.pads = [makePad(0), makePad(1).hold('A')]; input.update();
  assert.ok(input.held('jump', 2) && !input.held('jump', 1));
});

test('four players', () => {
  const { win, input } = setup({ players: 4 });
  win.pads = [0, 1, 2, 3].map((i) => makePad(i).hold(['A', 'LEFT', 'X', 'UP'][i])); input.update();
  assert.deepEqual([1, 2, 3, 4].map((p) => input.bits(p)), [16, 4, 32, 1]);
});

test('in a game for one, the controller that is used is the one that counts', () => {
  const { win, input } = setup({ players: 1, keys: [] });
  const a = makePad(0).hold('A'), b = makePad(1, DUALSENSE); win.pads = [a, b]; input.update();
  a.hold('A', false); b.hold('X'); input.update();
  assert.ok(input.held('fire') && input.pads()[0].style === 'playstation');
});

test('a controller can be moved to another player without a press', () => {
  const { win, input } = setup();
  const pad = makePad().hold('A'); win.pads = [pad]; input.update();
  input.movePad(1, 2); input.update();
  assert.ok(!input.held('jump', 1) && !input.held('jump', 2) && !input.pressed('jump', 2));
  pad.hold('A', false); input.update(); pad.hold('A'); input.update();
  assert.ok(input.pressed('jump', 2) && !input.held('jump', 1));
});

test('a controller the browser does not recognise is reported and not used', () => {
  const { win, input } = setup();
  win.pads = [makePad(0, 'Odd pad', '').hold('A')]; input.update();
  assert.equal(input.bits(), 0);
  assert.deepEqual(input.pads(), [{ player: null, id: 'Odd pad', style: 'xbox', connected: true, known: false }]);
  win.navigator.getGamepads = () => { throw new Error('not allowed here'); };
  input.update();
  assert.deepEqual(input.pads(), []);
});

test('letting go of one source leaves the same action on the others', () => {
  const { win, input, down, up } = setup();
  const button = makeElement(); input.bindButton(button, 'jump');
  const pad = makePad().hold('A'); win.pads = [pad];
  button.down(); down('Space'); input.update();
  button.up(); input.update(); assert.ok(input.held('jump'));
  up('Space'); input.update(); assert.ok(input.held('jump'));
  pad.hold('A', false); input.update(); assert.ok(!input.held('jump'));
});

test('buttons on the screen: eight directions, the player may change, and unbinding', () => {
  const { win, input } = setup();
  let who = 1;
  const el = makeElement(); const stop = input.bindPad(el, undefined, () => who);
  const at = (x, y) => { el.move(x, y); input.update(); return input.bits(who); };
  el.down(95, 50); input.update();
  assert.equal(input.bits(), 8);
  assert.deepEqual([at(90, 10), at(50, 5), at(50, 50), at(10, 90)], [9, 1, 0, 6]);
  assert.equal(el.style.touchAction, 'none');
  win.dispatchEvent(new Event('blur')); assert.equal(at(5, 50), 0, 'let go when the page lost focus');
  el.up(); who = 2; el.down(5, 50); input.update();
  assert.equal(input.bits(2), 4);
  stop(); input.update(); assert.equal(input.bits(2), 0);
  el.down(5, 50); input.update(); assert.equal(input.bits(2), 0);
});

test('what is held can be ignored until it is let go', () => {
  const { input, down, up } = setup();
  down('Space'); input.update(); input.ignoreHeld(); input.update();
  assert.ok(!input.held('jump') && !input.pressed('jump'));
  up('Space'); input.update(); down('Space'); input.update();
  assert.ok(input.pressed('jump'));
});

test('names follow the controller in use, and the player can choose', () => {
  const { win, input, down } = setup();
  assert.deepEqual(input.label('jump'), { device: 'keyboard', text: 'Space', symbol: 'Space' });
  const pad = makePad(0, DUALSENSE).hold('A'); win.pads = [pad]; input.update();
  assert.deepEqual(input.label('jump'), { device: 'pad', text: 'Cross', symbol: '✕' });
  input.style = 'xbox';
  assert.equal(input.label('jump').text, 'A');
  assert.equal(setup().input.style, 'auto');
  assert.equal(win.stored.get('input-kit-style'), 'xbox');
  input.style = 'auto'; assert.equal(win.stored.size, 0);
  down('Space'); input.update();
  assert.equal(input.label('jump').device, 'keyboard');
  assert.equal(input.label('up').text, 'D-pad up', 'no key for it, so the controller button');
  assert.throws(() => { input.style = 'nintendo'; }, RangeError);
});

test('which style a controller gets', () => {
  const styles = {
    [XBOX]: 'xbox', [DUALSENSE]: 'playstation', 'Xbox Wireless Controller Extended Gamepad': 'xbox', '054c-09cc-Wireless Controller': 'playstation',
    'DUALSHOCK 4 Wireless Controller Extended Gamepad': 'playstation', '045e-028e-Microsoft X-Box 360 pad': 'xbox', 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)': 'playstation', 'Something else': 'xbox',
  };
  for (const [id, style] of Object.entries(styles)) assert.equal(styleOf(id), style, id);
  assert.equal(padLabel('BACK', 'playstation').text, 'Create/Share');
  assert.deepEqual(['KeyQ', 'Digit1', 'Numpad4', 'NumpadEnter', 'ArrowUp'].map((c) => keyLabel(c).symbol), ['Q', '1', 'Numpad 4', 'Numpad Enter', '↑']);
});

test('controls can be changed while playing, and mistakes are named', () => {
  const { input, down } = setup();
  input.setControls({ keys: [{ jump: ['KeyQ'] }] }); down('KeyQ'); down('Space'); input.update();
  assert.equal(input.bits(), 16);
  assert.throws(() => input.setControls({ pad: { jump: ['Q'] } }), /no pad button "Q"/);
  assert.throws(() => input.setControls({ keys: [{ jump: ['A', 'B', 'C'] }] }), /more than two keys/);
  assert.throws(() => input.held('dance'), /no action "dance"/);
  assert.throws(() => input.held('jump', 3), /no player 3/);
  assert.throws(() => setup({ players: 5 }), RangeError);
  assert.equal(input.held('jump'), true, 'a refused change leaves the old controls');
});

test('destroy stops listening', () => {
  const { input, down } = setup();
  input.destroy(); down('Space'); input.update();
  assert.equal(input.bits(), 0);
});

test('the version is the same everywhere, and a copy works and is never put over something else', async () => {
  const root = new URL('..', import.meta.url);
  assert.equal(JSON.parse(readFileSync(new URL('package.json', root))).version, VERSION);
  assert.ok(readFileSync(new URL('CHANGELOG.md', root), 'utf8').includes(`## ${VERSION} `));
  const dir = mkdtempSync(join(tmpdir(), 'input-kit-'));
  const run = (to) => execFileSync(process.execPath, [new URL('scripts/vendor.mjs', root).pathname, to], { stdio: 'pipe' });
  run(join(dir, 'kit')); run(join(dir, 'kit'));
  assert.equal((await import(join(dir, 'kit/index.js'))).VERSION, VERSION);
  writeFileSync(join(dir, 'mine.txt'), 'keep');
  assert.throws(() => run(dir));
  assert.equal(readFileSync(join(dir, 'mine.txt'), 'utf8'), 'keep');
});
