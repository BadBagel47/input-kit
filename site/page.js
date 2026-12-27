import { createInput, padLabel, keyLabel, PAD_BUTTONS, STICK_BUTTONS, VERSION } from './kit/index.js';

const $ = (id) => document.getElementById(id);
const PLAYERS = 4;
// Here every button is its own action, so that the page can show them all.
const ACTIONS = [...PAD_BUTTONS, ...STICK_BUTTONS];
const KEYS = [
  { UP: ['ArrowUp'], DOWN: ['ArrowDown'], LEFT: ['ArrowLeft'], RIGHT: ['ArrowRight'], A: ['KeyZ'], B: ['KeyX'], X: ['KeyC'], Y: ['KeyV'], LB: ['KeyQ'], RB: ['KeyE'], START: ['Enter'] },
  { UP: ['Numpad8'], DOWN: ['Numpad5'], LEFT: ['Numpad4'], RIGHT: ['Numpad6'], A: ['Numpad1'], B: ['Numpad2'], START: ['Numpad0'] },
];
const input = createInput({ actions: ACTIONS, players: PLAYERS, keys: KEYS, pad: Object.fromEntries(ACTIONS.map((a) => [a, [a]])) });
const padOf = (player) => input.pads().find((p) => p.player === player);
const styleFor = (player) => (input.style === 'auto' ? padOf(player)?.style || 'xbox' : input.style);

// ---------- the drawn controllers ----------
const round = (b, x, y, r = 13) => `<g data-b="${b}"><circle class="cap" cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y}"></text></g>`;
const box = (b, x, y, w, h, r = 7) => `<g data-b="${b}"><rect class="cap" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/><text x="${x + w / 2}" y="${y + h / 2}"></text></g>`;
const stick = (side, press, x, y) => `<circle class="well" cx="${x}" cy="${y}" r="27"/><g data-b="${press}" data-stick="${side}"><circle class="cap" cx="${x}" cy="${y}" r="16"/><text x="${x}" y="${y}"></text></g>`;
const DRAWING = `<svg viewBox="0 0 360 240" aria-hidden="true">
<path class="shell" d="M92 62H268C312 62 330 100 340 158C347 200 338 226 316 226C290 226 278 184 248 184H112C82 184 70 226 44 226C22 226 13 200 20 158C30 100 48 62 92 62Z"/>
${box('LT', 58, 6, 58, 22)}${box('LB', 58, 34, 58, 22)}${box('RT', 244, 6, 58, 22)}${box('RB', 244, 34, 58, 22)}
${stick('left', 'L3', 82, 106)}${stick('right', 'R3', 220, 152)}
${box('UP', 128, 124, 20, 20, 4)}${box('DOWN', 128, 164, 20, 20, 4)}${box('LEFT', 108, 144, 20, 20, 4)}${box('RIGHT', 148, 144, 20, 20, 4)}
${round('Y', 278, 80)}${round('X', 252, 106)}${round('B', 304, 106)}${round('A', 278, 132)}
${box('BACK', 118, 76, 46, 20)}${box('START', 196, 76, 46, 20)}${round('HOME', 180, 112, 12)}</svg>`;
const SMALL = { 'Create/Share': 'Create', Options: 'Opt.', Xbox: '', PS: 'PS' };
const cards = Array.from({ length: PLAYERS }, (_, i) => {
  const el = document.createElement('article');
  el.className = 'card';
  el.innerHTML = `<div class="top"><h2>Player ${i + 1}</h2><select aria-label="Move this controller to" hidden>${Array.from({ length: PLAYERS }, (_, n) => `<option value="${n + 1}">Player ${n + 1}</option>`).join('')}</select></div><p class="name"></p>${DRAWING}<p class="last"></p>`;
  $('players').append(el);
  const select = el.querySelector('select');
  select.onchange = () => {
    const to = +select.value;
    input.movePad(i + 1, to);
    [cards[i].tried, cards[to - 1].tried] = [cards[to - 1].tried, cards[i].tried];
    for (const card of cards) card.seen = '';
  };
  return { el, select, buttons: [...el.querySelectorAll('[data-b]')], sticks: [...el.querySelectorAll('[data-stick]')], tried: new Set(), seen: '', last: '' };
});
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };

// ---------- buttons on the screen ----------
const who = () => +$('who').value;
input.bindPad($('dpad'), { up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT' }, who);
const face = [['Y', 38, 0], ['X', 0, 38], ['B', 76, 38], ['A', 38, 76]].map(([name, x, y]) => {
  const el = document.createElement('b');
  el.style.cssText = `left:${x}px;top:${y}px`;
  $('face').append(el);
  input.bindButton(el, name, who);
  return { el, name };
});

for (const [name, codes] of Object.entries(KEYS[0])) {
  const row = $('keys').tBodies[0].insertRow();
  for (const cell of [padLabel(name).text, keyLabel(codes[0]).text, KEYS[1][name] ? keyLabel(KEYS[1][name][0]).text : '']) row.insertCell().textContent = cell;
}

$('style').value = input.style;
$('style').onchange = () => { input.style = $('style').value; };

// ---------- the report ----------
function report() {
  const lines = [`input-kit ${VERSION}`, navigator.userAgent, ''];
  for (const p of input.pads()) {
    lines.push(p.id, p.known ? `Player ${p.player}, ${p.style} names${p.connected ? '' : ', unplugged'}` : 'Not recognised by the browser');
    if (p.known) {
      const tried = cards[p.player - 1].tried;
      const missing = ACTIONS.filter((a) => !tried.has(a));
      lines.push(`Tried ${tried.size} of ${ACTIONS.length}${missing.length ? `. Not seen: ${missing.join(', ')}` : ''}`);
    }
    lines.push('');
  }
  if (!input.pads().length) lines.push('No controller seen');
  return lines.join('\n').trim();
}
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(report()); $('copied').textContent = 'Copied'; } catch { $('copied').textContent = 'Could not copy'; }
  setTimeout(() => { $('copied').textContent = ''; }, 2500);
};

// ---------- every frame ----------
function frame() {
  requestAnimationFrame(frame);
  input.update();
  const pads = input.pads();
  const known = pads.filter((p) => p.known && p.connected).length;
  const odd = pads.filter((p) => !p.known);
  text($('status'), known ? `${known} controller${known > 1 ? 's' : ''} connected.` : 'Press a button on a controller.');
  $('odd').hidden = !odd.length;
  text($('odd'), odd.length ? `The browser does not recognise the buttons of ${odd.map((p) => p.id).join(', ')}, so it is not used here.` : '');
  cards.forEach((card, i) => {
    const player = i + 1;
    const pad = padOf(player);
    const style = styleFor(player);
    const key = `${pad?.id}|${pad?.connected}|${style}`;
    if (key !== card.seen) {
      card.seen = key;
      card.select.hidden = !pad;
      card.select.value = player;
      text(card.el.querySelector('.name'), pad ? (pad.connected ? pad.id : `${pad.id} is unplugged. Its place is kept.`) : 'No controller');
      for (const b of card.buttons) { const { symbol } = padLabel(b.dataset.b, style); text(b.querySelector('text'), SMALL[symbol] ?? symbol); }
    }
    // An empty place is one line until somebody uses it.
    if (pad || input.bits(player) || !i) card.el.classList.add('used');
    for (const action of ACTIONS) {
      if (!input.pressed(action, player)) continue;
      const label = input.label(action, player);
      card.last = padLabel(action, style).text + (label?.device === 'keyboard' ? ` (${label.text} on the keyboard)` : '');
      if (input.device(player) === 'pad') card.tried.add(action);
    }
    for (const b of card.buttons) { b.classList.toggle('on', input.held(b.dataset.b, player)); b.classList.toggle('tried', card.tried.has(b.dataset.b)); }
    for (const s of card.sticks) { const at = input.stick(s.dataset.stick, player); s.setAttribute('transform', `translate(${(at.x * 13).toFixed(1)} ${(at.y * 13).toFixed(1)})`); }
    text(card.el.querySelector('.last'), [card.last && `Last: ${card.last}`, card.tried.size && `Tried ${card.tried.size} of ${ACTIONS.length}`].filter(Boolean).join('. ') || '\u00a0');
  });
  const mine = who();
  for (const { el, name } of face) { text(el, padLabel(name, styleFor(mine)).symbol); el.classList.toggle('on', input.held(name, mine)); }
  $('dpad').classList.toggle('on', ['UP', 'DOWN', 'LEFT', 'RIGHT'].some((d) => input.held(d, mine)));
}
frame();
