// SKELETON riding model, to be replaced by the Bike builder. The public shape of ctx.bike stays.
import { GRAVITY } from '../config.js';
import { BIKES, START } from './config.js';

export function create(ctx) {
  const { route, input, events } = ctx;
  const p = {};
  const bike = {
    kind: ctx.settings.bike, spec: BIKES[ctx.settings.bike],
    s: 0, offset: 0, position: { x: 0, y: 0, z: 0 }, yaw: 0, lean: 0, pitch: 0, speed: 0, steerAngle: 0,
    throttle: 0, brake: 0, rpm: 0, gear: 1, state: 'riding',
    view: { position: { x: 0, y: 0, z: 0 }, yaw: 0, lean: 0, pitch: 0 },
    choose(kind) {
      if (!BIKES[kind]) throw new Error(`Unknown bike: ${kind}`);
      bike.kind = kind;
      bike.spec = BIKES[kind];
      events.emit('bike', { kind });
    },
    reset(s = bike.s, offset = START.offset) {
      route.place(s, offset, p);
      Object.assign(bike, { s, offset, yaw: p.yaw, lean: 0, pitch: Math.atan(p.grade), speed: 0, steerAngle: 0, state: 'riding' });
      Object.assign(bike.position, { x: p.x, y: p.y, z: p.z });
      before = snapshot();
    },
  };
  const snapshot = () => ({ x: bike.position.x, y: bike.position.y, z: bike.position.z, yaw: bike.yaw, lean: bike.lean, pitch: bike.pitch });
  let before = snapshot();
  bike.reset(START.s);
  ctx.bike = bike;

  return {
    fixedUpdate(dt) {
      before = snapshot();
      const { spec } = bike;
      if (input.take('reset')) bike.reset();
      bike.throttle = input.throttle;
      bike.brake = input.brake;
      const pull = ((60 / 3.6) / spec.to60) * bike.throttle * (1 - (bike.speed / spec.topSpeed) ** 2);
      bike.speed = Math.max(0, bike.speed + (pull - bike.brake * spec.brake - 0.25) * dt);
      bike.lean += (input.steer * spec.maxLean - bike.lean) * (1 - Math.exp(-5 * dt));
      bike.yaw -= ((GRAVITY * Math.tan(bike.lean)) / Math.max(bike.speed, 4)) * Math.min(1, bike.speed / 4) * dt;
      bike.position.x += Math.sin(bike.yaw) * bike.speed * dt;
      bike.position.z += Math.cos(bike.yaw) * bike.speed * dt;
      const at = route.project(bike.position.x, bike.position.z, bike.s);
      bike.s = at.s;
      bike.offset = at.offset;
      route.at(bike.s, p);
      bike.position.y = p.y;
      bike.pitch = Math.atan(p.grade);
    },
    update(dt, alpha) {
      const { view } = bike;
      const mix = (a, b) => a + (b - a) * alpha;
      for (const k of ['x', 'y', 'z']) view.position[k] = mix(before[k], bike.position[k]);
      for (const k of ['yaw', 'lean', 'pitch']) view[k] = mix(before[k], bike[k]);
    },
  };
}
