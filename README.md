# input-kit

Shared controls for web games. The game asks what a player does, such as "jump", and input-kit answers from controllers, the keyboard and buttons on the screen. Plain JavaScript without dependencies or a build step.

## Use it in a game

Copy a fixed version into the game, from a checkout of input-kit:

```sh
node scripts/vendor.mjs ../my-game/vendor/input-kit
```

Never edit the copy. Change input-kit, raise the version and copy again.

```js
import { createInput } from './vendor/input-kit/index.js';

const input = createInput({
  actions: ['up', 'down', 'left', 'right', 'jump'],
  players: 2,
  keys: [
    { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['Space', 'KeyZ'] },
    { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], jump: ['KeyF'] },
  ],
  pad: { up: ['UP', 'LS_UP'], down: ['DOWN', 'LS_DOWN'], left: ['LEFT', 'LS_LEFT'], right: ['RIGHT', 'LS_RIGHT'], jump: ['A'] },
});

function frame() {
  requestAnimationFrame(frame);
  input.update();                       // once per frame, first
  if (input.pressed('jump', 2)) { /* player 2 jumps */ }
}
frame();
```

- Players are numbered from 1, and 1 is used when the number is left out.
- `keys` has one map per player, with at most two keys per action, named as in `KeyboardEvent.code`.
- `pad` is the same for every player. Buttons have their Xbox names, whatever the controller: `A B X Y LB RB LT RT BACK START L3 R3 UP DOWN LEFT RIGHT HOME`. Sticks as buttons: `LS_UP LS_DOWN LS_LEFT LS_RIGHT`, and `RS_` for the right one.
- `deadZone` (0.2) is how far a stick moves before `stick()` answers.

| Call | Answer |
|---|---|
| `held(action, player)` | The action is on |
| `pressed(action, player)` | It began in this frame. A tap shorter than a frame counts |
| `released(action, player)` | It ended in this frame |
| `bits(player)` | Everything held as one number, bit 0 for the first action. For sending over a network |
| `stick('left', player)` | `{ x, y }` from -1 to 1, y down |
| `trigger('right', player)` | 0 to 1 |
| `label(action, player)` | What to call it now: `{ device, text, symbol }`, such as `Cross` and `✕`. `null` if there is nothing to name |
| `device(player)` | What the player used last: `pad`, `keyboard`, `screen` or `null` |
| `pads()` | The controllers: `{ player, id, style, connected, known }` |

| Call | What it does |
|---|---|
| `ignoreHeld()` | What is held now does nothing until it is let go. For the press that closes a menu |
| `setControls({ keys, pad })` | New controls while playing |
| `movePad(from, to)` | Gives a controller to another player |
| `style = 'playstation'` | The player's own choice of button names: `auto`, `xbox` or `playstation`. Kept in the browser |
| `bindButton(element, action, player)` | Makes an element a button |
| `bindPad(element, { up, down, left, right }, player)` | Makes an element a direction pad with eight directions |
| `destroy()` | Stops listening |

The game draws the screen buttons itself. `player` may be a function there, and both calls return a function that undoes them.

## Good to know

- The browser shows a controller only after a button on it has been pressed. Ask for that on the start screen.
- Controllers join in the order they are used. One that is unplugged keeps its place. In a game for one player, the controller that is used is the one that counts.
- A controller whose buttons the browser does not recognise is listed with `known: false` and is not used.
- Some controllers of other brands say that they are Xbox controllers. That is why the player can choose the names. Nintendo names are not included; those controllers get the Xbox names, where A and B are the other way round.
- A page in a frame needs `allow="gamepad"` on the frame.

## Test

`npm test` needs Node.js 22. `npm run test:browser` also needs Playwright. `npm run build` puts the test page in `dist/`.
