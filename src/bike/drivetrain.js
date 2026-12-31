// Engine, clutch and gearbox: throttle and road speed in, push at the rear wheel out.
import { DRIVE } from './config.js';
import { clamp, mix } from './math.js';

const { efficiency } = DRIVE;
const RAD = (2 * Math.PI) / 60;

// Newton metres at the crank with the throttle wide open.
export function torqueAt({ curve }, rpm) {
  if (rpm <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    if (rpm > curve[i][0]) continue;
    const [a, b] = [curve[i - 1], curve[i]];
    return mix(a[1], b[1], (rpm - a[0]) / (b[0] - a[0]));
  }
  return 0;
}

export function createDrivetrain() {
  const box = { gear: 1, rpm: 0, cut: 0, wait: 0, load: 0, throttle: 0 };

  function pickGear(engine, throttle, speed, dt) {
    const { reach } = engine;
    box.wait -= dt;
    box.cut -= dt;
    if (box.wait > 0) return;
    const share = speed / reach[box.gear - 1];
    const easing = throttle <= DRIVE.easing * box.load; // a rider going off the gas stays in gear, for the engine to slow him
    const up = share > (easing ? DRIVE.shiftUp[1] : mix(...DRIVE.shiftUp, box.load)) && box.gear < reach.length;
    const down = share < mix(...DRIVE.shiftDown, box.load) && box.gear > 1;
    if (!up && !down) return;
    box.gear += up ? 1 : -1;
    box.cut = engine.shiftTime;
    box.wait = DRIVE.shiftGap;
  }

  return {
    box,
    reset(engine) {
      Object.assign(box, { gear: 1, rpm: engine.idle, cut: 0, wait: 0, load: 0, throttle: 0 });
    },
    // Newtons at the tyre, negative when the engine is braking.
    push(engine, throttle, speed, dt) {
      const opening = throttle > box.throttle; // on its way up it says nothing about how much he wants
      box.throttle = throttle;
      box.load += ((opening ? Math.max(throttle, box.load) : throttle) - box.load) * (1 - Math.exp(-dt / DRIVE.loadTime[throttle > 0 ? 1 : 0]));
      let reach;
      if (engine.automatic) reach = clamp(speed / mix(...DRIVE.beltRpm, throttle), ...engine.reach);
      else {
        pickGear(engine, throttle, speed, dt);
        reach = engine.reach[box.gear - 1];
      }
      const wheelRpm = (engine.redline * speed) / reach;
      const slipping = mix(engine.idle, engine.clutch, throttle); // the clutch lets the engine spin faster than the wheel
      const rpm = Math.max(wheelRpm, slipping);
      box.rpm += (rpm - box.rpm) * (1 - Math.exp(-dt / DRIVE.rpmTime));
      if (wheelRpm < slipping) box.load = throttle; // pulling away: nothing to average yet
      if (box.cut > 0) return 0;
      const drag = wheelRpm > slipping ? (engine.braking * rpm) / engine.redline : 0;
      const torque = throttle * torqueAt(engine, rpm) * (engine.automatic ? efficiency.belt : efficiency.chain) - (1 - throttle) * drag;
      return (torque * engine.redline * RAD) / reach;
    },
  };
}
