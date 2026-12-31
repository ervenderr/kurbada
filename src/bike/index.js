// The riding model on ctx.bike. No physics engine: forces along the road give speed, lean gives turn rate.
import { GRAVITY } from '../config.js';
import { BIKES, DRIVE, FALL, HANDS, HOLD, RIDE, RIDER_MASS, START, SURFACES, SUSPENSION, TOUCH } from './config.js';
import { clearPlace, meeting, touchedBarrier, touchedPost, touchedVehicle } from './contact.js';
import { createDrivetrain } from './drivetrain.js';
import { clamp, mix, settle, smooth, toward, wrap } from './math.js';

const VIEW_ANGLES = ['yaw', 'lean', 'pitch'];
const AXES = ['x', 'y', 'z'];
const ROAD_DRAWN = 8; // metres either side of the centre line that route.place covers

export function create(ctx) {
  const { route, input, events } = ctx;
  const p = {}; // the road under the bike
  const coming = {}; // and a little further on
  const under = {}; // the surface at the wheels
  const drivetrain = createDrivetrain();
  const lean = { x: 0, v: 0 }; // without the shaking that bike.lean shows
  const heave = { x: 0, v: 0 };
  const pitch = { x: 0, v: 0 };
  const before = { position: { x: 0, y: 0, z: 0 }, yaw: 0, lean: 0, pitch: 0 };
  const edge = route.halfWidth + route.shoulder;
  let hand = 0; // steering after smoothing, -1..1
  let loss = 0; // 0..1, how far a slide has gone towards a fall
  let clock = 0;
  let down = 0; // seconds since the fall
  let side = 1; // the side it fell on
  let slideYaw = 0;
  let floor = 0; // the height under the wheels, without the jump at the edge of a drain

  const bike = {
    kind: ctx.settings.bike, spec: BIKES[ctx.settings.bike],
    s: 0, offset: 0, position: { x: 0, y: 0, z: 0 }, yaw: 0, lean: 0, pitch: 0, speed: 0, steerAngle: 0,
    throttle: 0, brake: 0, rpm: 0, gear: 1, state: 'riding', footDown: true, surface: 'asphalt', slip: 0,
    view: { position: { x: 0, y: 0, z: 0 }, yaw: 0, lean: 0, pitch: 0 },
    choose(kind) {
      if (!BIKES[kind]) throw new Error(`Unknown bike: ${kind}`);
      bike.kind = kind;
      bike.spec = BIKES[kind];
      drivetrain.reset(bike.spec.engine);
      events.emit('bike', { kind });
    },
    reset(s = bike.s, offset = START.offset) {
      route.place(s, offset, p);
      Object.assign(bike, {
        s, offset, yaw: p.yaw, lean: 0, pitch: Math.atan(p.grade), speed: 0, steerAngle: 0, state: 'riding',
        throttle: 0, brake: 0, footDown: true, surface: surfaceAt(offset), slip: 0,
      });
      bike.position.x = p.x;
      bike.position.y = p.y;
      bike.position.z = p.z;
      lean.x = lean.v = heave.x = heave.v = pitch.v = hand = loss = down = 0;
      pitch.x = bike.pitch;
      floor = p.y;
      drivetrain.reset(bike.spec.engine);
      showEngine();
      remember();
    },
  };

  function remember() {
    for (const k of AXES) before.position[k] = bike.position[k];
    for (const k of VIEW_ANGLES) before[k] = bike[k];
  }

  function surfaceAt(offset) {
    const out = Math.abs(offset);
    if (out <= route.halfWidth) return 'asphalt';
    return out <= edge ? 'shoulder' : 'ground';
  }

  function showEngine() {
    bike.gear = drivetrain.box.gear;
    bike.rpm = drivetrain.box.rpm;
  }

  // With no steering the rider keeps the lean the bend ahead needs, so keys correct the line instead of making it.
  function restingHand() {
    const { spec, speed: v } = bike;
    const along = Math.cos(bike.yaw - p.yaw); // negative when riding back
    const bend = -route.at(bike.s + v * along * HOLD.ahead, coming).curvature * along;
    return clamp((HOLD.share * Math.atan((bend * v * v) / GRAVITY)) / spec.maxLean, -HOLD.most, HOLD.most) * smooth(...RIDE.walk, v);
  }

  function moveHands(dt) {
    const rest = restingHand();
    const goal = input.steer || rest;
    const away = hand - rest;
    const tipping = input.steer !== 0 && (goal - hand) * away >= 0;
    const speed = mix(...(tipping ? HANDS.tip : HANDS.lift), Math.min(1, Math.abs(away)));
    hand = toward(hand, goal, speed * (bike.spec.agility / bike.spec.maxLean) * dt);
    bike.throttle = toward(bike.throttle, input.throttle, (input.throttle > bike.throttle ? HANDS.throttleOn : HANDS.throttleOff) * dt);
    bike.brake = toward(bike.brake, input.brake, (input.brake > bike.brake ? HANDS.brakeOn : HANDS.brakeOff) * dt);
  }

  // Lean and turn rate (positive to the right) before grip has its say. `load` is the turn the tyres must carry: the
  // rider's body soaks up the flick of tipping in and standing up, so only the steady part counts.
  function steer(dt) {
    const { spec, speed: v } = bike;
    const leaning = smooth(...RIDE.walk, v);
    const bend = hand * mix(Math.tan(RIDE.barMax) / spec.wheelbase, 1 / RIDE.tightest, leaning);
    // He leans no further than the ground under him allows, with a little left for the brakes.
    const most = Math.min(spec.maxLean, Math.atan(RIDE.trust * spec.grip * SURFACES[bike.surface].grip));
    const goal = clamp(Math.atan((bend * v * v) / GRAVITY), -most, most);
    const limited = mix(goal, clamp(goal, -Math.abs(hand) * most, Math.abs(hand) * most), leaning);
    const rate = (RIDE.leanSpeed * spec.agility) / (1 + v / RIDE.leanSlowdown);
    const push = settle(lean, limited, rate, RIDE.leanDamping, dt);
    // To tip the bike right its wheels must first run left: the same balance gives the steady turn and the countersteer.
    const fast = Math.max(v, RIDE.walk[0]);
    const steady = (GRAVITY * Math.tan(lean.x)) / fast;
    const counter = (spec.cgHeight * push) / fast;
    const turn = mix(bend * v, steady - counter, leaning);
    const barBend = mix(bend, (steady - counter * RIDE.counter) / fast, leaning);
    bike.steerAngle = clamp(Math.atan(spec.wheelbase * barBend), -RIDE.barMax, RIDE.barMax);
    return { turn, load: mix(bend * v, steady, leaning) };
  }

  // Slope the bike climbs in the direction it points.
  const climb = () => p.grade * Math.cos(bike.yaw - p.yaw);

  // Sets the speed and returns the turn rate the tyres can hold.
  function drive({ turn, load }, dt) {
    const { spec, speed: v } = bike;
    const ground = SURFACES[bike.surface];
    const mass = spec.mass + RIDER_MASS;
    const grip = spec.grip * ground.grip * GRAVITY;
    const lever = spec.cgHeight / spec.wheelbase; // how strongly speeding up or braking moves weight between the wheels
    const traction = Math.min((grip * 0.5) / (1 - spec.grip * ground.grip * lever), (GRAVITY * 0.5) / lever);
    const spare = Math.sqrt(Math.max(0, grip * grip - (load * v) ** 2)); // the gas alone never breaks the rear loose
    const engine = Math.min(drivetrain.push(spec.engine, bike.throttle, v, dt) / mass, traction, spare);
    const braking = Math.min(bike.brake * spec.brake, (GRAVITY * 0.5) / lever);
    const use = Math.hypot(load * v, engine - braking) / grip;
    const held = use > 1 ? 1 / use : 1;
    const air = (0.5 * DRIVE.airDensity * spec.dragArea * v * v) / mass;
    const resist = v > 0 ? DRIVE.rolling * GRAVITY + ground.drag + air : 0;
    const standing = v < RIDE.footDown && bike.throttle < 0.02; // a foot holds it on a slope
    const accel = standing ? -v / dt : (engine - braking) * held - resist - GRAVITY * climb();
    const next = Math.max(0, v + accel * dt);
    bike.speed = next;
    bike.slip = clamp((use - RIDE.slipFrom) / (1.2 - RIDE.slipFrom), 0, 1);
    loss = Math.max(0, loss + (use > 1 ? (use - 1) * RIDE.loseGrip : -RIDE.regain) * dt);
    return { turn: turn * held, accel: (next - v) / dt };
  }

  function move(yaw, distance) {
    bike.position.x += Math.sin(yaw) * distance;
    bike.position.z += Math.cos(yaw) * distance;
    const at = route.project(bike.position.x, bike.position.z, bike.s);
    const was = bike.offset;
    bike.s = at.s;
    bike.offset = at.offset;
    route.at(bike.s, p);
    return was;
  }

  // Keeps the bike on its side of a barrier. Returns the speed it hit with, or null.
  function meetBarrier(yaw, was) {
    const stop = touchedBarrier(ctx.roadside?.barriers, bike.s, bike.offset, was);
    if (stop === null) return null;
    const back = bike.offset - stop;
    bike.position.x += Math.cos(p.yaw) * back;
    bike.position.z -= Math.sin(p.yaw) * back;
    bike.offset = stop;
    const outward = -Math.sin(yaw - p.yaw) * bike.speed; // to the right of the road
    return Math.max(0, outward * Math.sign(back));
  }

  function scrape(into, dt) {
    const off = wrap(bike.yaw - p.yaw);
    const along = Math.cos(off) < 0 ? Math.PI : 0;
    bike.yaw -= wrap(off - along) * (1 + TOUCH.bounce);
    bike.speed = Math.max(0, bike.speed - into * 0.5 - TOUCH.scrape * dt);
    bike.slip = Math.max(bike.slip, 0.6);
    lean.x *= 0.8;
    lean.v = 0;
  }

  // Walking pace against a vehicle or a post only holds the bike back. Returns whether it was more than that.
  function knock(other, dt, room = 0) {
    const { speed, yaw, depth, closing } = meeting(bike, other);
    if (speed > TOUCH.nudge || depth > TOUCH.half.x) return depth > 0; // the depth: squeezed against a rail
    move(yaw, depth + room);
    if (closing > 0) {
      bike.speed = Math.max(0, bike.speed + closing * Math.cos(yaw - bike.yaw));
      bike.yaw -= input.steer * TOUCH.walkRound * dt; // there is no reverse gear, so he can always get round it
    }
    return false;
  }

  // The road's own bumps, plus rough ground off the asphalt.
  function bumpAt(s) {
    const { rough } = SURFACES[bike.surface];
    return (route.bump?.(s, bike.offset) ?? 0) + rough * (Math.sin(s * 2.3) * 0.6 + Math.sin(s * 5.1 + 1) * 0.4);
  }

  function suspend(accel, dt) {
    const { spec, surface } = bike;
    const reach = spec.wheelbase / 2;
    const front = bumpAt(bike.s + reach);
    const rear = bumpAt(bike.s - reach);
    settle(heave, (front + rear) / 2, SUSPENSION.heave.rate, SUSPENSION.heave.damping, dt);
    const slope = Math.atan(climb());
    settle(pitch, slope + (front - rear) / spec.wheelbase + accel * spec.dive, SUSPENSION.pitch.rate, SUSPENSION.pitch.damping, dt);
    floor = toward(floor, groundY(), (bike.speed * SUSPENSION.steepest + SUSPENSION.settle) * dt);
    bike.position.y = floor + heave.x;
    bike.pitch = pitch.x;
    const walking = bike.footDown ? 0 : 1 - smooth(1, RIDE.walk[1], bike.speed);
    const sway = RIDE.sway * walking * (Math.sin(clock * 2.3) + 0.5 * Math.sin(clock * 3.9));
    const shake = SURFACES[surface].rough * SUSPENSION.shake * Math.min(1, bike.speed / 5) * Math.sin(bike.s * 3.7);
    bike.lean = lean.x + sway + shake;
  }

  // The surface as drawn: crowned and banked, so not the centre line's height.
  function groundY() {
    if (Math.abs(bike.offset) > ROAD_DRAWN) return route.groundHeight(bike.position.x, bike.position.z);
    return route.place(bike.s, bike.offset, under).y;
  }

  function leftTheRoad() {
    if (bike.surface !== 'ground') return false;
    return Math.abs(bike.offset) > edge + FALL.pastShoulder || Math.abs(groundY() - p.y) > FALL.drop;
  }

  function fall(reason, speed = bike.speed) {
    side = Math.sign(lean.x) || 1;
    slideYaw = bike.yaw;
    down = 0;
    Object.assign(bike, { state: 'fallen', throttle: 0, brake: 0, footDown: false, slip: 0 });
    events.emit('fall', { reason, speed });
  }

  // Waits for a gap in the traffic if there is none.
  function standUp() {
    const s = clearPlace(ctx.traffic?.list, bike.s, route.length);
    if (s !== null) bike.reset(s);
  }

  function slide(dt) {
    down += dt;
    bike.speed = Math.max(0, bike.speed - FALL.slide * dt);
    const was = move(slideYaw, bike.speed * dt);
    bike.surface = surfaceAt(bike.offset);
    if (meetBarrier(slideYaw, was) !== null) {
      slideYaw = p.yaw + (Math.cos(slideYaw - p.yaw) < 0 ? Math.PI : 0);
      bike.speed *= 0.6;
    }
    if (touchedVehicle(bike, ctx.traffic?.list) || touchedPost(bike, ctx.roadside?.posts)) bike.speed = 0;
    lean.x += (side * FALL.lean - lean.x) * (1 - Math.exp(-FALL.leanRate * dt));
    drivetrain.push(bike.spec.engine, 0, 0, dt);
    showEngine();
    suspend(0, dt);
    if (down >= FALL.seconds) standUp();
  }

  function ride(dt) {
    moveHands(dt);
    const { turn, accel } = drive(steer(dt), dt);
    showEngine();
    bike.yaw -= turn * dt;
    const was = move(bike.yaw + (turn * dt) / 2, bike.speed * dt);
    bike.surface = surfaceAt(bike.offset);
    bike.footDown = bike.speed < RIDE.footDown;
    const hit = bike.speed;
    const into = meetBarrier(bike.yaw, was);
    if (into !== null) scrape(into, dt);
    const vehicles = ctx.traffic?.list;
    const vehicle = touchedVehicle(bike, vehicles) ?? touchedVehicle(bike, vehicles, TOUCH.room);
    const struck = vehicle && knock(vehicle, dt, TOUCH.room);
    const post = !struck && touchedPost(bike, ctx.roadside?.posts);
    const crashed = post && knock(post, dt);
    suspend(accel, dt);
    if (into > TOUCH.barrierFall || crashed) fall('barrier', hit);
    else if (struck) fall('vehicle');
    else if (leftTheRoad()) fall('offroad');
    else if (loss > 1) fall('grip');
  }

  bike.reset(START.s);
  ctx.bike = bike;

  return {
    fixedUpdate(dt) {
      remember();
      clock += dt;
      if (input.take('reset')) standUp();
      else if (bike.state === 'fallen') slide(dt);
      else ride(dt);
    },
    update(dt, alpha) {
      const { view } = bike;
      for (const k of AXES) view.position[k] = mix(before.position[k], bike.position[k], alpha);
      for (const k of VIEW_ANGLES) view[k] = mix(before[k], bike[k], alpha);
    },
  };
}
