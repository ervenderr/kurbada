// Where the rider's eyes are and where they look. Pure maths on the bike's pose, so it can be tested without a screen.
// Everything that moves the view is damped, and standing up again glides; a restart or the reset key cuts.
import * as THREE from 'three';
import { CAMERA, CHASE } from './config.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
const FACE_BACK = new THREE.Quaternion(0, 1, 0, 0); // cameras look along -Z, bikes along +Z
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

export function createHelmet({ route, settings, baseFov }) {
  const pose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: baseFov };
  const state = { turnA: 0, turn: 0, lean: 0, pitch: 0, accel: 0, sway: 0, nod: 0, fov: baseFov, fallA: 0, fallB: 0, fall: 0, side: 1, yaw: 0, spin: 0, chaseYaw: 0, chaseLean: 0, chaseY: 0, lookYaw: 0, lookPitch: 0, idle: 9, clock: 0, rough: 0 };
  const last = new THREE.Vector3(NaN, 0, 0);
  const from = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }; // where a glide starts
  let lastYaw = 0;
  let lastRate = 0;
  let glide = 1; // 0..1, how far it is
  let glideTime = 1;
  let rising = false; // the glide is up from the ground
  let turning = false; // only the direction glides, the eyes are already on the bike
  const aim = {};
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const low = new THREE.Vector3();
  let lastSpeed = 0;
  let fallen = false;

  function bendAngle(bike) {
    const reach = clamp(bike.speed * CAMERA.bendTime, CAMERA.bendMin, CAMERA.bendMax);
    route.place(bike.s + reach, bike.offset, aim);
    const angle = wrap(Math.atan2(aim.x - bike.view.position.x, aim.z - bike.view.position.z) - bike.view.yaw);
    return clamp(angle * CAMERA.bendShare, -CAMERA.bendLimit, CAMERA.bendLimit) * Math.min(1, bike.speed / 4);
  }

  function look(dt, input) {
    const { mouse, pad, yaw, up, down, hold, back } = CAMERA.look;
    const [mx, my] = [input.lookX ?? 0, input.lookY ?? 0];
    const [px, py] = [input.padLookX ?? 0, input.padLookY ?? 0];
    if (px || py) {
      state.lookYaw = damp(state.lookYaw, -px * pad, 9, dt);
      state.lookPitch = damp(state.lookPitch, -py * 0.7, 9, dt);
      state.idle = hold;
    } else if (mx || my) {
      state.lookYaw -= mx * mouse;
      state.lookPitch -= my * mouse;
      state.idle = 0;
    } else state.idle += dt;
    if (state.idle >= hold && !px && !py) {
      const ease = back * Math.min(1, (state.idle - hold) / 0.4); // starts gently
      state.lookYaw = damp(state.lookYaw, 0, ease, dt);
      state.lookPitch = damp(state.lookPitch, 0, ease, dt);
    }
    state.lookYaw = clamp(state.lookYaw, -yaw, yaw);
    state.lookPitch = clamp(state.lookPitch, -down, up);
  }

  // Turns with the bike without lagging behind it in a steady turn, but softens the kick when its turn rate jumps:
  // a flick from side to side, or a tyre sliding from asphalt onto gravel.
  function heading(dt, yaw) {
    if (!dt) return;
    const rate = wrap(yaw - lastYaw) / dt;
    const off = wrap(state.yaw - lastYaw);
    const push = state.spin - rate + CAMERA.yawRate * off;
    const fade = Math.exp(-CAMERA.yawRate * dt);
    const left = (off + push * dt) * fade;
    state.yaw = yaw + left;
    state.spin = rate + push * fade - CAMERA.yawRate * left;
  }

  function follow(dt, bike, snap) {
    const { view } = bike;
    const to = (key, value, rate) => { state[key] = snap ? value : damp(state[key], value, rate, dt); };
    const riding = bike.state !== 'fallen';
    if (!riding && !fallen) state.side = Math.sign(view.lean) || 1; // state.yaw stays at the last riding value
    fallen = !riding;
    const moving = riding && !bike.footDown;
    // Twice damped, so the head starts and stops turning smoothly. A fall is three times: it starts from nothing.
    to('turnA', moving ? bendAngle(bike) : 0, CAMERA.turnRate * 1.8);
    to('turn', state.turnA, CAMERA.turnRate * 1.8);
    to('lean', riding ? view.lean : state.lean, CAMERA.rollRate);
    to('pitch', view.pitch, 7);
    to('sway', clamp(-state.accel * CAMERA.sway, -CAMERA.swayLimit, CAMERA.swayLimit), CAMERA.swayRate);
    to('nod', clamp(state.accel, -9, 9) * CAMERA.nod, CAMERA.swayRate);
    state.fov = damp(state.fov, baseFov + CAMERA.widen * Math.min(1.2, (bike.speed / 40) ** 1.5), 2, dt); // even after a restart
    to('fallA', riding ? 0 : 1, CAMERA.fall.rate);
    to('fallB', state.fallA, CAMERA.fall.rate);
    to('fall', state.fallB, CAMERA.fall.rate);
    to('rough', moving ? Math.min(1, bike.speed / 35) : 0, 3);
    if (snap) Object.assign(state, { yaw: view.yaw, spin: 0 });
    else if (riding) heading(dt, view.yaw);
    else { // the turn it fell in runs out
      state.yaw += state.spin * dt;
      state.spin = damp(state.spin, 0, CAMERA.fall.rate, dt);
    }
    state.chaseYaw = snap ? view.yaw : view.yaw + wrap(state.chaseYaw - view.yaw) * Math.exp(-CHASE.rate * dt);
    to('chaseLean', view.lean, 4);
  }

  function rider(bike) {
    const { view, spec } = bike;
    const { fall } = state;
    // The eyes move with the bike; only the tilt of the view is kept partly level.
    e.set(-state.pitch, view.yaw, clamp(view.lean, -1.1, 1.1));
    v.set(0, spec.seat, state.sway - CAMERA.back).applyQuaternion(q.setFromEuler(e));
    const t = state.clock;
    v.y += CAMERA.shake * state.rough * (Math.sin(t * 43) * 0.6 + Math.sin(t * 67 + 1) * 0.4);
    if (fall > 1e-3) {
      const { height, aside, behind } = CAMERA.fall;
      const [sin, cos] = [Math.sin(state.yaw), Math.cos(state.yaw)];
      v.lerp(low.set(-cos * aside * state.side - sin * behind, height, sin * aside * state.side - cos * behind), fall);
    }
    pose.position.copy(view.position).add(v);
    const roll = lerp(state.lean * (1 - settings.horizonLock), CAMERA.fall.roll * state.side, fall);
    e.set(-state.pitch * (1 - fall), state.yaw, roll);
    const down = lerp(CAMERA.pitch + state.nod, CAMERA.fall.pitch, fall) + state.lookPitch;
    pose.quaternion.setFromEuler(e).multiply(q.setFromAxisAngle(Y, state.turn * (1 - fall) + state.lookYaw)).multiply(q.setFromAxisAngle(X, -down)).multiply(FACE_BACK);
    pose.fov = state.fov;
  }

  function chase(dt, bike, snap) {
    const { view } = bike;
    const yaw = state.chaseYaw + state.lookYaw * 1.8;
    const x = view.position.x - Math.sin(yaw) * CHASE.back;
    const z = view.position.z - Math.cos(yaw) * CHASE.back;
    const road = route.at(bike.s - CHASE.back, aim).y;
    const y = Math.max(view.position.y, road) + CHASE.up - state.lookPitch * 1.5;
    state.chaseY = snap ? y : damp(state.chaseY, y, 6, dt);
    pose.position.set(x, state.chaseY, z);
    v.set(view.position.x + Math.sin(yaw) * CHASE.ahead - x, view.position.y + 0.9 + Math.sin(view.pitch) * CHASE.ahead - state.chaseY, view.position.z + Math.cos(yaw) * CHASE.ahead - z);
    e.set(-Math.atan2(v.y, Math.hypot(v.x, v.z)), Math.atan2(v.x, v.z), state.chaseLean * CHASE.lean * (1 - state.fall));
    pose.quaternion.setFromEuler(e).multiply(FACE_BACK);
    pose.fov = 58;
  }

  return {
    pose,
    state,
    get rising() { return rising && glide < CAMERA.bodyBack; }, // still too low for the rider's own body to look right
    // Acceleration comes from equal steps: the time between frames is too uneven to divide by.
    fixedUpdate(dt, bike) {
      const change = (bike.speed - lastSpeed) / dt;
      lastSpeed = bike.speed;
      if (Math.abs(change) < 25) state.accel = damp(state.accel, change, 7, dt);
    },
    update(dt, bike, input, mode = 'rider') {
      const { position, yaw } = bike.view;
      const moved = last.distanceTo(position);
      const cut = !(moved < CAMERA.jump);
      const riding = bike.state !== 'fallen';
      const rate = dt ? wrap(yaw - lastYaw) / dt : lastRate;
      const jumped = moved > bike.speed * dt * 2 + CAMERA.step; // further than it can ride
      const placed = cut || jumped || (riding && (fallen || Math.abs(rate - lastRate) > CAMERA.twist));
      last.copy(position);
      lastRate = placed ? NaN : rate; // a jump's own rate says nothing about the next frame
      if (placed) {
        state.accel = 0;
        lastSpeed = bike.speed;
        glide = cut ? 1 : 0;
        glideTime = CAMERA.glide[0] + CAMERA.glide[1] * (moved || 0);
        rising = fallen;
        turning = !fallen && jumped; // put elsewhere by the reset key
        from.position.copy(pose.position).sub(position); // relative, so riding off during a glide does not stretch it
        from.quaternion.copy(pose.quaternion);
        if (turning && Math.abs(wrap(yaw - lastYaw)) > CAMERA.turned) glide = 1;
      }
      state.clock += dt;
      look(dt, input);
      follow(dt, bike, placed);
      lastYaw = yaw;
      if (mode === 'chase') chase(dt, bike, placed);
      else {
        rider(bike);
        state.chaseY = position.y + CHASE.up;
      }
      if (glide < 1) {
        glide = Math.min(1, glide + dt / glideTime);
        const share = smoothstep(glide, 0, 1);
        if (!turning) {
          v.copy(from.position).add(position);
          pose.position.lerpVectors(v, pose.position, share);
          const ground = route.groundHeight(pose.position.x, pose.position.z);
          pose.position.y = Math.max(pose.position.y, ground + CAMERA.clear * Math.min(1, 4 - 4 * share));
        }
        pose.quaternion.slerp(from.quaternion, 1 - share);
      }
      return pose;
    },
  };
}
