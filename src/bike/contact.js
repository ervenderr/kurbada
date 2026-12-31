// What the bike can touch: barriers along the road and the other vehicles.
import { FALL, START, TOUCH } from './config.js';

const { half } = TOUCH;

// Two upright boxes seen from above overlap unless some side of one separates them.
export function overlaps(ax, az, ayaw, a, bx, bz, byaw, b) {
  const dx = bx - ax;
  const dz = bz - az;
  const cos = Math.abs(Math.cos(ayaw - byaw));
  const sin = Math.abs(Math.sin(ayaw - byaw));
  const along = (yaw) => Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw));
  const across = (yaw) => Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
  return along(ayaw) < a.z + b.z * cos + b.x * sin && across(ayaw) < a.x + b.x * cos + b.z * sin
    && along(byaw) < b.z + a.z * cos + a.x * sin && across(byaw) < b.x + a.x * cos + a.z * sin;
}

export function touchedVehicle(bike, vehicles) {
  if (!vehicles) return null;
  const { x, z } = bike.position;
  for (const v of vehicles) {
    const reach = v.half.x + v.half.z + half.x + half.z;
    if (Math.abs(v.position.x - x) > reach || Math.abs(v.position.z - z) > reach) continue;
    if (overlaps(x, z, bike.yaw, half, v.position.x, v.position.z, v.yaw, v.half)) return v;
  }
  return null;
}

// Barriers are { from, to, side, offset }, sorted by `from`: metres along the road, and how far right of the centre line
// the rail's face is.
// Returns the offset that keeps the bike on the side it came from, or null when it touches nothing.
export function touchedBarrier(barriers, s, offset, was) {
  if (!barriers) return null;
  for (const b of barriers) {
    if (b.from > s) break;
    if (b.to < s) continue;
    const side = was < b.offset ? -1 : 1;
    if ((offset - b.offset) * side < half.x) return b.offset + side * half.x;
  }
  return null;
}

function clear(vehicles, s) {
  return vehicles.every((v) => {
    if (Math.abs(v.offset - START.offset) > v.half.x + half.x + 0.3) return true;
    const gap = Math.abs(v.s - s) - v.half.z - half.z;
    const coming = (s - v.s) * (v.dir ?? 1) > 0;
    return gap > Math.max(FALL.standSafe, coming ? v.speed * FALL.standSeconds : 0);
  });
}

// The nearest place in the right lane with room to stand up, or null.
export function clearPlace(vehicles, s, length) {
  const lo = START.s;
  const hi = length - 60; // the finish is 40 m before the end
  const from = Math.max(lo, Math.min(hi, s));
  for (let d = 0; d <= FALL.search; d += 4) {
    for (const at of [from - d, from + d]) if (at >= lo && at <= hi && clear(vehicles ?? [], at)) return at;
  }
  return null;
}
