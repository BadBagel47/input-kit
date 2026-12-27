// What the buttons and keys are called on the player's own controller or keyboard.

/** Buttons of the standard gamepad layout, in the browser's order. */
export const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'HOME'];
/** The sticks used as direction buttons. */
export const STICK_BUTTONS = ['LS_UP', 'LS_DOWN', 'LS_LEFT', 'LS_RIGHT', 'RS_UP', 'RS_DOWN', 'RS_LEFT', 'RS_RIGHT'];

const SHARED = {
  UP: ['D-pad up', '↑'], DOWN: ['D-pad down', '↓'], LEFT: ['D-pad left', '←'], RIGHT: ['D-pad right', '→'],
  LS_UP: ['Left stick up', 'L↑'], LS_DOWN: ['Left stick down', 'L↓'], LS_LEFT: ['Left stick left', 'L←'], LS_RIGHT: ['Left stick right', 'L→'],
  RS_UP: ['Right stick up', 'R↑'], RS_DOWN: ['Right stick down', 'R↓'], RS_LEFT: ['Right stick left', 'R←'], RS_RIGHT: ['Right stick right', 'R→'],
};
const STYLES = {
  xbox: {
    ...SHARED,
    A: ['A', 'A'], B: ['B', 'B'], X: ['X', 'X'], Y: ['Y', 'Y'], LB: ['LB', 'LB'], RB: ['RB', 'RB'], LT: ['LT', 'LT'], RT: ['RT', 'RT'],
    BACK: ['View', 'View'], START: ['Menu', 'Menu'], L3: ['Left stick press', 'LS'], R3: ['Right stick press', 'RS'], HOME: ['Xbox button', 'Xbox'],
  },
  playstation: {
    ...SHARED,
    A: ['Cross', '✕'], B: ['Circle', '○'], X: ['Square', '□'], Y: ['Triangle', '△'], LB: ['L1', 'L1'], RB: ['R1', 'R1'], LT: ['L2', 'L2'], RT: ['R2', 'R2'],
    BACK: ['Create/Share', 'Create/Share'], START: ['Options', 'Options'], L3: ['L3', 'L3'], R3: ['R3', 'R3'], HOME: ['PS button', 'PS'],
  },
};
export const PAD_STYLES = Object.keys(STYLES);

/** 'xbox' or 'playstation', from the name the browser gives a controller. Anything unknown gets the Xbox names. */
export function styleOf(id) {
  if (/xbox|x-box|xinput|045e/i.test(id)) return 'xbox';
  return /054c|playstation|dualshock|dualsense|^wireless controller/i.test(id) ? 'playstation' : 'xbox';
}

/** { text, symbol } for a pad button: the text for a sentence, the symbol for a small key cap. */
export function padLabel(button, style = 'xbox') {
  const [text, symbol] = (STYLES[style] || STYLES.xbox)[button] || [button, button];
  return { text, symbol };
}

const KEYS = {
  ArrowUp: ['Up arrow', '↑'], ArrowDown: ['Down arrow', '↓'], ArrowLeft: ['Left arrow', '←'], ArrowRight: ['Right arrow', '→'],
  ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt',
  MetaLeft: 'Meta', MetaRight: 'Right Meta', Escape: 'Esc', NumpadEnter: 'Numpad Enter',
};
/** { text, symbol } for a key, given as KeyboardEvent.code. */
export function keyLabel(code) {
  const known = KEYS[code];
  if (Array.isArray(known)) return { text: known[0], symbol: known[1] };
  const text = known || code.replace(/^(Key|Digit)/, '').replace(/^Numpad(?=.)/, 'Numpad ');
  return { text, symbol: text };
}
