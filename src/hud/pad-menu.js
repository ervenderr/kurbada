// Moves the keyboard focus with a gamepad, so the menu needs no second set of controls.
const PAD = { A: 0, B: 1, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const STICK = 0.6;
const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), a[href]';

export function createPadMenu({ scope, riding, pause, back }) {
  let before = new Set();

  function held(pad) {
    const down = new Set(pad.buttons.flatMap((b, i) => (b.pressed ? [i] : [])));
    const [x = 0, y = 0] = pad.axes;
    if (y < -STICK) down.add(PAD.UP);
    if (y > STICK) down.add(PAD.DOWN);
    if (x < -STICK) down.add(PAD.LEFT);
    if (x > STICK) down.add(PAD.RIGHT);
    return down;
  }

  function move(by) {
    const items = [...scope().querySelectorAll(FOCUSABLE)];
    const at = items.indexOf(document.activeElement);
    items[(at + by + items.length) % items.length]?.focus();
  }

  function nudge(by) {
    const item = document.activeElement;
    if (item?.type !== 'range') return move(by);
    if (by > 0) item.stepUp();
    else item.stepDown();
    item.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function press(button) {
    if (riding()) {
      if (button === PAD.START) pause();
    } else if (button === PAD.DOWN) move(1);
    else if (button === PAD.UP) move(-1);
    else if (button === PAD.RIGHT) nudge(1);
    else if (button === PAD.LEFT) nudge(-1);
    else if (button === PAD.B) back();
    else if (button === PAD.A) document.activeElement?.click();
    else if (button === PAD.START) scope().querySelector('.primary')?.click();
  }

  function poll() {
    requestAnimationFrame(poll);
    const pad = navigator.getGamepads?.().find(Boolean);
    if (!pad) return;
    const now = held(pad);
    for (const button of now) if (!before.has(button)) press(button);
    before = now;
  }
  poll();
}
