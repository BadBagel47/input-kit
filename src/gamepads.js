// Reads the controllers and remembers which player holds which one.
import { PAD_BUTTONS, STICK_BUTTONS, styleOf } from './names.js';

const TRIGGER_ON = 0.5;
// A stick used as buttons goes on further out than it goes off, so that it does not flicker at the edge.
const STICK_ON = 0.5;
const STICK_OFF = 0.35;

/** A stick as { x, y } from -1 to 1: nothing inside the dead zone, then evenly up to full. */
export function stickValue(x, y, deadZone) {
  const size = Math.hypot(x, y);
  if (!(size > deadZone)) return { x: 0, y: 0 };
  const out = Math.min(1, (size - deadZone) / (1 - deadZone)) / size;
  return { x: x * out, y: y * out };
}

const centre = () => ({ x: 0, y: 0 });
const emptyPad = () => ({ buttons: new Set(), left: centre(), right: centre(), lt: 0, rt: 0 });

export function createGamepads({ players, deadZone, read }) {
  // One seat per player: { index, id, connected, state }, or null while nobody has used it.
  const seats = Array(players).fill(null);
  // Controllers whose layout the browser does not recognise. They are reported, not used.
  let unknown = [];

  function stateOf(pad, before) {
    const state = emptyPad();
    pad.buttons.forEach((button, i) => {
      if (PAD_BUTTONS[i] && (button.pressed || button.value > TRIGGER_ON)) state.buttons.add(PAD_BUTTONS[i]);
    });
    const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;
    [-ly, ly, -lx, lx, -ry, ry, -rx, rx].forEach((push, i) => {
      const name = STICK_BUTTONS[i];
      if (push > (before && before.buttons.has(name) ? STICK_OFF : STICK_ON)) state.buttons.add(name);
    });
    state.left = stickValue(lx, ly, deadZone);
    state.right = stickValue(rx, ry, deadZone);
    state.lt = pad.buttons[6]?.value || 0;
    state.rt = pad.buttons[7]?.value || 0;
    return state;
  }

  const sit = (player, pad, state = emptyPad()) => { seats[player] = { index: pad.index, id: pad.id, connected: true, state }; };

  function findSeat(pad, state) {
    // A controller that was unplugged gets its place back, without having to press anything.
    const away = seats.filter((s) => s && !s.connected && s.id === pad.id);
    const own = away.find((s) => s.index === pad.index) || away[0];
    if (own) return seats.indexOf(own);
    // Others join in the order they press something.
    if (!state.buttons.size) return -1;
    const free = seats.indexOf(null);
    if (free >= 0) return free;
    const left = seats.findIndex((s) => !s.connected);
    if (left >= 0) return left;
    // In a game for one, the controller that is used is the one that counts.
    return players === 1 ? 0 : -1;
  }

  return {
    seats,
    update() {
      const pads = read();
      unknown = pads.filter((p) => p.mapping !== 'standard').map((p) => ({ index: p.index, id: p.id }));
      const known = pads.filter((p) => p.mapping === 'standard');
      for (const seat of seats) {
        if (!seat) continue;
        const pad = known.find((p) => p.index === seat.index && p.id === seat.id);
        seat.connected = !!pad;
        seat.state = pad ? stateOf(pad, seat.state) : emptyPad();
      }
      for (const pad of known) {
        if (seats.some((s) => s && s.connected && s.index === pad.index)) continue;
        const state = stateOf(pad, null);
        const player = findSeat(pad, state);
        if (player >= 0) sit(player, pad, state);
      }
    },
    /** Moves the controller of one player to another; if that player has one, they swap. */
    move(from, to) { [seats[from], seats[to]] = [seats[to], seats[from]]; },
    list: () => [
      ...seats.map((s, i) => s && { player: i + 1, id: s.id, style: styleOf(s.id), connected: s.connected, known: true }).filter(Boolean),
      ...unknown.map((p) => ({ player: null, id: p.id, style: styleOf(p.id), connected: true, known: false })),
    ],
  };
}
