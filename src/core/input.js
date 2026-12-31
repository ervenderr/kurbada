// Keyboard + mouse (pointer lock) or gamepad, reduced to what riding needs each frame.
const PAD_DEADZONE = 0.12;
const MAX_MOUSE_JUMP = 120; // Chrome sometimes reports a huge jump on lock
const PAD = { A: 0, B: 1, X: 2, Y: 3, LT: 6, RT: 7, START: 9, LX: 0, RX: 2, RY: 3 };
const KEY_ACTIONS = { KeyR: 'reset', KeyH: 'horn', KeyC: 'camera', KeyL: 'horizon' };
const PAD_ACTIONS = { [PAD.X]: 'reset', [PAD.B]: 'horn', [PAD.Y]: 'camera' };
const RIDING_KEYS = /^(Key[WASD]|Arrow|Space)/;

const deadzone = (v) => (Math.abs(v) < PAD_DEADZONE ? 0 : (v - Math.sign(v) * PAD_DEADZONE) / (1 - PAD_DEADZONE));
const clamp = (v, limit) => Math.max(-limit, Math.min(limit, v));

export function createInput(dom) {
  const keys = new Set();
  const pressed = new Set(); // one-shot actions waiting to be taken
  const mouse = { x: 0, y: 0 };
  let padPrev = [];

  const input = {
    throttle: 0, // 0..1
    brake: 0, // 0..1
    steer: 0, // -1..1, right is positive
    lookX: 0, // mouse pixels this frame
    lookY: 0,
    padLookX: 0, // stick, -1..1
    padLookY: 0,
    // True once per press: reset, horn, camera, horizon.
    take: (action) => pressed.delete(action),
    clear() {
      keys.clear();
      pressed.clear();
      mouse.x = mouse.y = 0;
      input.throttle = input.brake = input.steer = 0;
    },
    poll() {
      const k = (...codes) => (codes.some((c) => keys.has(c)) ? 1 : 0);
      const pad = navigator.getGamepads?.().find(Boolean);
      const axis = (i) => deadzone(pad?.axes[i] ?? 0);
      const button = (i) => pad?.buttons[i]?.value ?? 0;
      input.throttle = Math.min(1, k('KeyW', 'ArrowUp') + button(PAD.RT));
      input.brake = Math.min(1, k('KeyS', 'ArrowDown', 'Space') + button(PAD.LT));
      input.steer = clamp(k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + axis(PAD.LX), 1);
      input.lookX = mouse.x;
      input.lookY = mouse.y;
      input.padLookX = axis(PAD.RX);
      input.padLookY = axis(PAD.RY);
      mouse.x = mouse.y = 0;
      for (const [i, action] of Object.entries(PAD_ACTIONS)) if (button(i) > 0.5 && !(padPrev[i] > 0.5)) pressed.add(action);
      padPrev = pad ? pad.buttons.map((b) => b.value) : [];
    },
  };

  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, select, button, a')) return; // the menu uses these keys too
    if (KEY_ACTIONS[e.code] && !e.repeat) pressed.add(KEY_ACTIONS[e.code]);
    if (RIDING_KEYS.test(e.code)) e.preventDefault(); // no page scrolling
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('blur', () => input.clear());
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== dom) return;
    mouse.x += clamp(e.movementX, MAX_MOUSE_JUMP);
    mouse.y += clamp(e.movementY, MAX_MOUSE_JUMP);
  });
  return input;
}
