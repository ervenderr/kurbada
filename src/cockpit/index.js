// The rider's view: bike, hands, instruments, mirrors and the helmet camera.
import * as THREE from 'three';
import { RENDER } from '../config.js';
import { SHADOW_ONLY } from '../core/renderer.js';
import { createScreen, readout } from './gauges.js';
import { createHelmet, damp } from './helmet.js';
import { buildBike, buildCockpit } from './model.js';
import { wrist } from './hands.js';
import { screenMaterial } from './materials.js';
import { createMirrors, createSelfShadow } from './passes.js';

export { buildBike };
const LOCKS = [0, 0.35, 1]; // what the horizon key steps through
const LEVER_PULL = 0.19; // radians
const TWIST = 0.75; // of the throttle grip, fully open
const { clamp } = THREE.MathUtils;

export function create(ctx) {
  const { camera, settings, input } = ctx;
  settings.horizonLock ??= 0.35;
  const helmet = createHelmet({ route: ctx.route, settings, baseFov: RENDER.fov });
  const view = ctx.headless ? null : createView(ctx);
  let mode = 'rider';

  function place(dt) {
    const { position, quaternion, fov } = helmet.update(dt, ctx.bike, input, mode);
    camera.position.copy(position);
    camera.quaternion.copy(quaternion);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    view?.update(dt, mode, helmet.rising);
  }
  // There are no updates behind the menu, where bikes are chosen.
  ctx.events.on('bike', () => place(0));

  return {
    fixedUpdate: (dt) => helmet.fixedUpdate(dt, ctx.bike),
    update(dt) {
      if (input.take('camera')) mode = mode === 'rider' ? 'chase' : 'rider';
      if (input.take('horizon')) settings.horizonLock = LOCKS.find((v) => v > settings.horizonLock + 0.01) ?? LOCKS[0];
      place(dt);
    },
    get mode() { return mode; },
  };
}

function createView(ctx) {
  const { scene, renderer, settings } = ctx;
  const models = new Map();
  const shade = createSelfShadow(renderer);
  const mirrors = createMirrors(ctx);
  const values = {};
  const hand = { clutch: 0, brake: 0, throttle: 0, steer: 0, gear: 0, shift: 9, rpm: 0, speed: 0 };
  const at = new THREE.Vector3();
  const aim = new THREE.Matrix4();
  const Y = new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Quaternion();
  let model = null;
  let mode = 'rider';
  let clock = 0;

  function choose(kind) {
    if (!models.has(kind)) {
      const m = buildCockpit(kind);
      const screen = createScreen(kind);
      const { holder, size } = m.screen;
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(...size).translate(0, 0, 0.0062), screenMaterial(screen.texture, screen.glow));
      panel.receiveShadow = true;
      holder.add(panel);
      // One cheap mesh throws the shadow on the road instead of dozens of detailed parts.
      m.group.traverse((o) => { o.castShadow = false; });
      const shadow = buildBike(kind);
      shadow.traverse((o) => {
        o.layers.set(SHADOW_ONLY);
      });
      m.group.add(shadow);
      m.shadow = shadow;
      m.rider.castShadow = m.head.castShadow = true;
      m.group.rotation.order = 'YXZ';
      models.set(kind, { ...m, show: screen.show });
      scene.add(m.group);
    }
    for (const [k, m] of models) m.group.visible = k === kind;
    model = models.get(kind);
    mirrors.restart();
  }

  function moveHands(dt, bike) {
    if (bike.gear !== hand.gear) {
      hand.gear = bike.gear;
      hand.shift = 0;
    }
    hand.shift += dt;
    const clutchless = bike.kind === 'scooter';
    const clutch = clutchless ? bike.brake * 0.8 : hand.shift < 0.16 || (bike.footDown && bike.throttle < 0.05) ? 1 : 0;
    hand.clutch = damp(hand.clutch, clutch, 16, dt);
    hand.brake = damp(hand.brake, bike.brake, 14, dt);
    hand.throttle = damp(hand.throttle, bike.brake > 0.3 ? 0 : bike.throttle, 12, dt);
    hand.steer = damp(hand.steer, clamp(bike.steerAngle, -0.6, 0.6), 18, dt);
    model.steer.quaternion.setFromAxisAngle(model.axis, -hand.steer);
    model.sides.forEach((side, i) => {
      const pull = i ? hand.brake : hand.clutch;
      side.lever.quaternion.copy(side.rest).multiply(turn.setFromAxisAngle(Y, side.sign * pull * LEVER_PULL));
      side.hand.morphTargetInfluences[0] = pull;
      if (side.twist) {
        side.twist.rotation.x = -hand.throttle * TWIST;
        side.hand.rotation.x = -hand.throttle * TWIST * 0.18 + 0.03;
      }
    });
    model.group.updateMatrixWorld(true);
    // Sleeves reach from the moving wrists to elbows that stay with the body.
    for (const side of model.sides) {
      at.copy(wrist);
      side.arm.position.copy(model.group.worldToLocal(side.hand.localToWorld(at)));
      at.copy(side.elbow);
      side.arm.quaternion.setFromRotationMatrix(aim.lookAt(side.arm.position, at, Y));
      side.arm.updateMatrixWorld();
    }
  }

  function moveBike(dt, bike) {
    const { view } = bike;
    clock += dt;
    // The engine shakes the bike, not the rider's head: strongest near idle.
    const revs = clamp(bike.rpm / model.rig.rpm.max, 0, 1);
    const buzz = bike.state === 'fallen' || !bike.rpm ? 0 : 0.00035 + 0.0004 * (1 - revs) ** 3 + 0.0003 * revs;
    model.group.position.copy(view.position);
    model.group.position.y += Math.sin(clock * 83) * buzz;
    model.group.rotation.set(-view.pitch, view.yaw, view.lean + Math.sin(clock * 71) * buzz * 0.8);
    model.wheels.forEach((w) => { w.rotation.x = (w.rotation.x + (bike.speed / model.rig.wheels.radius) * dt) % (Math.PI * 2); });
  }

  function showGauges(dt, bike) {
    hand.rpm = damp(hand.rpm, bike.rpm, 14, dt);
    hand.speed = damp(hand.speed, bike.speed, 12, dt);
    const shown = { rpm: hand.rpm, speed: hand.speed };
    for (const n of model.needles) n.set(shown);
    clockScreen += dt;
    if (clockScreen < 0.07 && dt) return; // figures that change faster cannot be read
    clockScreen = 0;
    model.show(readout(bike, values));
  }
  let clockScreen = 1;

  choose(ctx.bike.kind);
  ctx.events.on('bike', ({ kind }) => choose(kind));
  renderer.prepasses.push((dt) => {
    shade(model.group);
    mirrors.render(dt, model, settings.mirrors !== false && mode === 'rider' && ctx.bike.state !== 'fallen');
  });
  return {
    update(dt, next, rising) {
      const { bike } = ctx;
      mode = next;
      // From the helmet the rider has no head, and after a fall no body in the way either.
      const inside = mode === 'rider';
      const down = bike.state === 'fallen' || rising;
      model.head.layers.set(inside ? SHADOW_ONLY : 0);
      for (const part of [model.rider, ...model.sides.flatMap((s) => [s.hand, s.arm])]) part.layers.set(inside && down ? SHADOW_ONLY : 0);
      moveBike(dt, bike);
      moveHands(dt, bike);
      showGauges(dt, bike);
    },
  };
}
