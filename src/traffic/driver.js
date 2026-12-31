// One driver's decisions. Following is the intelligent driver model; sideways position is free, so motorcycles ride
// between other vehicles. `others` holds every vehicle and the player: { s, offset, vel (along +s), dir, wide, half }.
// Seen from v: ahead is positive in dx, right is positive in lat.
import { KINDS, PLAYER, TRAFFIC } from './config.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const LANE_LEFT = 0.05; // closer to the centre line than this counts as using the other lane
const TOO_FAR_LEFT = -2.3;
const SLOW = 7; // m/s, the fastest that heavy vehicles overtake
const THINK = 0.12; // seconds between decisions
const passSpeed = (k) => (k.passes === 'any' ? 7 : 9); // m/s quicker than whoever is being passed

export function createDriver({ guide, roadEdge, random, say }) {
  const edgeOf = (v) => roadEdge - TRAFFIC.edge - v.wide;

  // Where in its lane it rides: long vehicles stay further in on bends.
  const ownLat = (v) => Math.min(Math.max(v.cruise, v.wide + LANE_LEFT + 0.05), edgeOf(v));

  // Speed wanted here on an empty road.
  const freeSpeed = (v) => Math.min(guide.bendSpeed(v.kind, v.s, v.dir), v.want * (v.pass ? 1.15 : 1) * guide.slopeFactor(v.kind, v.s, v.dir));

  // Acceleration that keeps a sensible distance to something `gap` ahead moving at `vel`.
  function follow(v, k, gap, vel) {
    const closing = v.speed - vel;
    const wish = k.gap + Math.max(0, v.speed * k.headway + (v.speed * closing) / (2 * Math.sqrt(k.accel * k.brake)));
    const a = k.accel * (1 - (wish / Math.max(gap, 0.1)) ** 2);
    return closing < 0 && gap > k.gap * 0.5 ? Math.max(a, -k.brake * 0.6) : a; // it is already pulling away
  }

  // Someone coming at us goes round a standing vehicle and there is no room for both: how far to where we stop so that he
  // can finish. Null when that does not apply or it is too late to stop there.
  function roomFor(o, v, k) {
    if (!o.pass || o.pass.wait || Math.abs(o.pass.over.vel) > 0.5 || v.pass) return null;
    if (o.pass.lat * o.dir * v.dir + o.slim + v.slim + 0.4 < edgeOf(v)) return null;
    const { over } = o.pass;
    const gap = (over.s - v.s) * v.dir - over.half.z - 2 * o.half.z - 6 - v.half.z;
    return gap > v.speed ** 2 / (3 * k.brake) ? gap : null;
  }

  // Looks ahead: sets v.lead to what holds this driver up, v.meet to someone coming head on, and returns the acceleration.
  function look(v, k, others) {
    let limit = Math.max(0.01, freeSpeed(v));
    if (v.hold) limit = 0.01;
    if (v.pass) limit = Math.min(limit, Math.max(0, v.pass.over.vel * v.dir) + passSpeed(k));
    if (v.pass?.wait) limit = 0.01;
    if (v.pass?.abort) limit = Math.min(limit, Math.max(0.01, v.pass.over.vel * v.dir - 3));
    let acc = k.accel * (1 - Math.min(9, (v.speed / limit) ** 4));
    acc = Math.max(acc, -k.brake * 1.3);
    if (v.hold) acc = v.speed > 0.05 ? -k.brake : 0;
    v.lead = null;
    v.meet = null;
    v.yields = null;
    let held = Infinity;
    const lo = Math.min(v.lat, v.goal) - v.wide - 0.15;
    const hi = Math.max(v.lat, v.goal) + v.wide + 0.15;
    // Whoever stands in our lane is still to be met while we give way to him, or we would steer back at him at once.
    const meetLo = v.pass ? lo : Math.min(lo, ownLat(v) - v.wide - 0.4);
    for (const o of others) {
      if (o === v) continue;
      const dx = (o.s - v.s) * v.dir;
      if (dx <= 0 || dx > 170) continue;
      const lat = o.offset * v.dir;
      const vel = o.vel * v.dir;
      const coming = vel < -0.5 || (o.dir !== v.dir && o !== others.player);
      if (lat - o.wide > hi || lat + o.wide < (coming ? meetLo : lo)) continue;
      if (coming && (!v.meet || dx < v.meet.dx)) v.meet = { o, dx, lat };
      const room = coming ? roomFor(o, v, k) : null;
      if (room !== null) {
        v.yields = o;
        held = Math.min(held, follow(v, k, room + k.gap, 0));
      }
      if (lat + o.wide < lo) continue;
      const gap = dx - v.half.z - o.half.z;
      if (gap < 0 && Math.abs(lat - v.lat) > v.wide + o.wide) continue; // beside, not in front
      const a = follow(v, k, gap, vel);
      if (a < held) {
        held = a;
        if (!coming) v.lead = o;
      }
    }
    if (v.stop && !v.stop.left) {
      const togo = (v.stop.s - v.s) * v.dir;
      if (togo > -3) held = Math.min(held, follow(v, k, Math.max(0.1, togo + k.gap), 0));
      else held = -k.brake;
    }
    return clamp(Math.min(acc, held), -TRAFFIC.maxBrake, k.accel);
  }

  // Nobody coming the other way before `distance` metres and `time` seconds are over, given a lane position.
  function clearOfOncoming(v, others, lat, time, distance, margin, trust = 1) {
    for (const o of others) {
      if (o.dir === v.dir && !(o === others.player && o.vel * v.dir < -0.5)) continue;
      const dx = (o.s - v.s) * v.dir;
      if (dx < -o.half.z - v.half.z) continue;
      if (o.yields === v && dx - v.half.z - o.half.z > distance) continue;
      const seen = Math.max(o.offset * v.dir, (o.goal ?? o.lat) * o.dir * v.dir) + o.wide;
      if (!o.pass && lat - v.wide - (o === others.player ? 0.5 : 0.25) > seen) continue;
      if (dx - v.half.z - o.half.z < distance + Math.max(6, Math.abs(o.vel) + 2) * time * 1.1 * trust + margin * trust) return false;
    }
    return true;
  }

  // Somebody beside or just ahead is in the way of moving sideways to lane position `to`.
  function blocked(v, others, to) {
    const side = Math.sign(to - v.lat);
    return others.some((o) => {
      if (o === v) return false;
      const dx = (o.s - v.s) * v.dir;
      const vel = o.vel * v.dir;
      const near = v.half.z + o.half.z + (dx > 0 ? 0.8 + Math.max(0, v.speed - vel) * 0.6 : 1 + Math.max(0, vel - v.speed) * 1.3);
      if (Math.abs(dx) > near) return false;
      const lat = o.offset * v.dir;
      const touch = v.wide + o.wide + (o === others.player ? 0.5 : 0.2);
      if (side * (lat - v.lat) <= 0 || side * (lat - to) >= touch) return false;
      return side * (lat - v.lat) < touch + Math.abs(v.latSpeed) * 0.35;
    });
  }

  // Can v go past `lead` at lane position `lat`? Returns the manoeuvre or null.
  function attempt(v, k, others, lead, lat) {
    if (lat < TOO_FAR_LEFT || lat > edgeOf(v)) return null;
    if (v.speed < 0.5 && blocked(v, others, lat)) return null; // too close behind to get out on that side
    const filters = k.passes === 'any';
    const vel = lead.vel * v.dir;
    const top = Math.min(guide.bendSpeed(v.kind, v.s, v.dir), guide.bendSpeed(v.kind, v.s + v.dir * 25, v.dir), v.want * 1.15 * guide.slopeFactor(v.kind, v.s, v.dir), vel + passSpeed(k));
    const gain = top - vel;
    if (gain < 1.3) return null;
    const landing = filters ? 3 + 0.3 * top : 6 + 0.5 * top;
    let end = (lead.s - v.s) * v.dir + lead.half.z;
    for (let i = 0; i < 6; i++) {
      const next = others.find((o) => {
        if (o === v || o === lead || o.dir !== v.dir) return false;
        const dx = (o.s - v.s) * v.dir;
        return dx + o.half.z > end + 0.1 && dx - o.half.z < end + landing + 2 * v.half.z && Math.abs(o.offset * v.dir - v.cruise) < v.wide + o.wide + 0.2;
      });
      if (!next) break;
      if (!filters) return null; // nowhere to pull back in
      end = (next.s - v.s) * v.dir + next.half.z;
    }
    const need = end + v.half.z + landing * 0.6;
    const time = need / gain + Math.max(0, top - v.speed) / (2 * k.accel);
    const distance = vel * time + need;
    for (const o of others) {
      if (o === v || o === lead || o.dir !== v.dir) continue;
      const dx = (o.s - v.s) * v.dir;
      const at = o.offset * v.dir;
      if (Math.abs(dx) < v.half.z + o.half.z + 0.3 && (at - v.lat) * (at - lat) < 0) return null; // somebody is in between
      const bound = Math.abs(o.latSpeed ?? 0) > 0.05 ? o.goal : at; // one that wants to go there but cannot must not hold us up as well
      const there = Math.min(Math.abs(at - lat), Math.abs(bound - lat)) < v.wide + o.wide + 0.2;
      if (!there) continue;
      if (dx > 0 && dx < need + 15 && (!filters || o.vel * v.dir < vel + 1)) return null;
      const faster = o.vel * v.dir - v.speed;
      if (dx <= 0 && -dx - v.half.z - o.half.z < (faster > 0.5 ? 3 + faster * 2.5 : 0.3)) return null; // being overtaken
    }
    const over = LANE_LEFT - (lat - v.wide); // metres into the other lane
    // Drivers lose patience and edge out with less of a view, sooner behind something that stands still.
    const trust = vel < 0.5 ? Math.max(0.25, 1 - Math.max(0, v.held - 10) / 15) : Math.max(0.5, 1 - Math.max(0, v.held - 15) / 60);
    if (!clearOfOncoming(v, others, lat, time, distance, 10 + v.speed * 0.6, trust)) return null;
    if (over > (filters ? 0.65 : 0) && guide.sight(v.s, v.dir) < distance + 13 * time * trust * (filters ? 0.6 : 0.9)) return null;
    return { over: lead, lat, side: Math.sign(lead.offset * v.dir - lat), trust, abort: false, wait: false, since: 0, encroaches: over > 0 };
  }

  function planPass(v, k, others, lead) {
    const vel = lead.vel * v.dir;
    if (k.passes === 'slow' && vel > SLOW) return null;
    if (lead.yields) return null; // he waits for someone who needs the road
    const room = (k.passes === 'any' ? 0.4 : 0.55) + (lead === others.player ? PLAYER.room : 0);
    const reach = lead.wide + v.slim + room;
    const at = lead.offset * v.dir;
    const left = attempt(v, k, others, lead, Math.min(at - reach, Math.max(v.cruise, v.lat)));
    if (left) return left;
    const right = k.passes === 'any' && !lead.stop && vel < (lead === others.player ? 0.5 : 3); // he may be about to pull over
    return right ? attempt(v, k, others, lead, at + reach) : null;
  }

  // The nearest vehicle ahead in the lane this driver belongs in.
  function inLane(v, others) {
    let best = null;
    for (const o of others) {
      if (o === v || o.dir !== v.dir || Math.abs(o.offset * v.dir - v.cruise) > v.wide + o.wide + 0.15) continue;
      if ((o.s - v.s) * v.dir > 0 && (!best || (o.s - best.s) * v.dir < 0)) best = o;
    }
    return best;
  }

  function endPass(v, wait) {
    v.pass = null;
    v.held = -wait;
  }

  function continuePass(v, k, others) {
    const { pass } = v;
    const { over } = pass;
    pass.since += THINK;
    if (over.gone) return endPass(v, 0);
    const dx = (over.s - v.s) * v.dir;
    const clearBy = Math.abs(dx) - v.half.z - over.half.z;
    if (dx < 0 && clearBy > 1.5 + 0.25 * v.speed) {
      const next = inLane(v, others);
      const closing = next ? v.speed - next.vel * v.dir : 0;
      const gap = next ? (next.s - v.s) * v.dir - v.half.z - next.half.z : Infinity;
      if (closing < 1 || gap > k.gap + v.speed * 0.6 + closing ** 2 / (2 * k.brake)) return endPass(v, 0);
      // Straight on past the next one, or slow down out here and drop in behind it.
      v.pass = planPass(v, k, others, next) ?? { ...pass, over: next, abort: true, wait: false };
      return undefined;
    }
    const behind = dx > 0 && clearBy > -0.5 * over.half.z;
    const vel = over.vel * v.dir;
    if (vel < 0.5) pass.abort = false;
    if (pass.abort) {
      if (dx > 0 && clearBy > 1.2 + 0.8 * Math.max(0, v.speed - over.vel * v.dir)) endPass(v, 3);
      return undefined;
    }
    const room = (k.passes === 'any' ? 0.4 : 0.55) + (over === others.player ? PLAYER.room : 0);
    if (dx > -over.half.z) pass.lat = Math.min(edgeOf(v), over.offset * v.dir - pass.side * (over.wide + v.slim + room));
    const gain = Math.max(1, Math.max(v.speed, freeSpeed(v)) - vel);
    const need = dx + over.half.z + v.half.z + 4;
    const time = need / gain;
    const clear = pass.lat >= TOO_FAR_LEFT && clearOfOncoming(v, others, pass.lat, time, vel * time + need, 6, pass.trust);
    if (vel < 0.5) { // nothing to drop back behind: hold still until it is clear, then finish
      pass.wait = !clear && clearBy > 0 && dx > 0;
      const stuck = pass.since > 8 && v.speed < 0.1;
      if (stuck && (pass.wait ? clearBy > 1.5 : Math.abs(pass.lat - v.lat) > 0.2)) endPass(v, 2);
    } else {
      pass.wait = false;
      pass.abort = (behind && !clear) || (dx > -over.half.z && pass.since > 5 && v.speed < vel + 0.5);
    }
    return undefined;
  }

  // Out of the lane with somebody beside us in it, for example after passing the vehicle behind them: that is a pass too.
  function besides(v, others) {
    if (v.lat > v.cruise - 0.5) return null;
    const over = others.find((o) => o !== v && o.dir === v.dir && o.offset * v.dir > v.lat && Math.abs(o.s - v.s) < v.half.z + o.half.z + 1
      && o.offset * v.dir - v.cruise < v.wide + o.wide);
    return over ? { over, lat: v.lat, side: 1, trust: 1, abort: false, wait: false, since: 0, encroaches: true } : null;
  }

  // Picking up passengers: choose a place, pull over, wait, and pull out when the lane behind is free.
  function serve(v, k, others) {
    if (!v.stop) {
      if (v.pass || (v.nextStop - v.s) * v.dir > 0) return;
      const s = v.s + v.dir * (12 + v.speed ** 2 / 1.6);
      if (guide.bend(s) > 1 / 70 || Math.abs(guide.slope(s)) > 0.09 || s < 60 || s > guide.length - 60) v.nextStop = v.s + v.dir * 40;
      else v.stop = { s, wait: v.span(k.stops[1]), late: 0, left: false };
      return;
    }
    if (v.speed < 0.15) v.stop.wait -= THINK;
    if (v.stop.wait > 0) return;
    v.stop.late += THINK;
    const free = others.every((o) => {
      if (o === v || o.dir !== v.dir) return true;
      const dx = (o.s - v.s) * v.dir;
      return dx > 0 || o.offset * v.dir > 3 || -dx - v.half.z - o.half.z > 3 + o.vel * v.dir * 2.5;
    });
    if (!v.stop.left && (free || v.stop.late > 12)) {
      v.stop.left = true;
      v.nextStop = v.s + v.dir * v.span(k.stops[0]);
    }
    if (v.stop.left && (v.speed > 4 || v.stop.late > 20)) v.stop = null;
  }

  // Close behind a slower one and going no faster than it.
  const heldUp = (v, lead) => {
    const vel = lead.vel * v.dir;
    return v.speed < vel + 0.5 && vel < freeSpeed(v) - 1.2 && (lead.s - v.s) * v.dir - v.half.z - lead.half.z < 12 + 2.5 * v.speed;
  };

  function decide(v, k, others) {
    if (k.stops) serve(v, k, others);
    v.pass ??= besides(v, others);
    if (v.pass) {
      continuePass(v, k, others);
      // Held up beside one vehicle by the next: go round that one too.
      const { lead } = v;
      if (v.pass && lead && lead !== v.pass.over && heldUp(v, lead)) {
        v.held += THINK;
        v.pass = planPass(v, k, others, lead) ?? v.pass;
      }
    }
    if (!v.pass && v.lead && !v.stop && !v.hold) {
      const gap = (v.lead.s - v.s) * v.dir - v.half.z - v.lead.half.z;
      const slower = v.lead.vel * v.dir < freeSpeed(v) - 1.2;
      if (slower && gap < 12 + 2.5 * v.speed) {
        v.held += THINK;
        const plan = v.held > 0 ? planPass(v, k, others, v.lead) : null;
        if (plan && (!plan.encroaches || v.held > k.patience)) {
          v.pass = plan;
          const loud = v.lead === others.player ? 0.4 : 0.12;
          if (random() < loud) say(v);
        }
      } else v.held = Math.min(0, v.held + THINK);
    }
    v.goal = v.pass ? v.pass.lat : v.stop && !v.stop.left ? edgeOf(v) : ownLat(v);
    // Someone is coming at us on our side: give way towards the shoulder.
    v.evading = !v.pass && v.meet && v.meet.dx < 25 + (v.speed + Math.abs(v.meet.o.vel)) * 4;
    if (v.evading) v.goal = Math.max(v.goal, Math.min(edgeOf(v), v.meet.lat + v.meet.o.wide + v.wide + 0.4));
  }

  // Sideways speed towards the goal, held back while someone is in the way.
  function shift(v, k, others, dt) {
    const light = k.passes === 'any';
    let cap = Math.min(light ? 2.1 : 1.35, v.speed * (light ? 0.5 : 0.35));
    if (v.speed < 1 && (v.pass || v.evading || v.lat < v.cruise - 0.4)) cap = Math.max(cap, 0.45); // edging round
    // The corners swing out when a vehicle turns, so close to the edge it turns gently.
    const room = roadEdge - v.lat - v.half.x - (v.half.z ** 2 * Math.abs(v.curve)) / 2;
    if (room < v.half.z * 0.5) cap = Math.min(cap, Math.max(0.1, (Math.max(v.speed, 1.5) * room) / v.half.z));
    let wish = clamp((v.goal - v.lat) * 1.2, -cap, cap);
    if (Math.abs(v.goal - v.lat) > 0.02 && blocked(v, others, v.goal)) wish = 0;
    const change = (wish ? (light ? 3.2 : 1.8) : 7) * dt;
    v.latSpeed += clamp(wish - v.latSpeed, -change, change);
  }

  return function drive(v, others, dt) {
    const k = KINDS[v.kind];
    const acc = look(v, k, others);
    v.think -= dt;
    if (v.think <= 0) {
      v.think += THINK;
      decide(v, k, others);
    }
    shift(v, k, others, dt);
    v.quiet -= dt;
    const player = others.player;
    if (player && v.quiet <= 0 && v.speed > 2 && acc < -PLAYER.hornBraking && (v.lead === player || v.meet?.o === player)) say(v);
    v.accel = acc;
  };
}
