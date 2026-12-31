// Do two turned boxes on the ground overlap? Each has position, yaw and half { x, z }. `room` widens the first.
export function overlaps(a, b, room = 0) {
  const dx = b.position.x - a.position.x;
  const dz = b.position.z - a.position.z;
  const [ax, az, bx, bz] = [a.half.x + room, a.half.z + room, b.half.x, b.half.z];
  const reach = Math.hypot(ax, az) + Math.hypot(bx, bz);
  if (dx * dx + dz * dz > reach * reach) return false;
  const [as, ac, bs, bc] = [Math.sin(a.yaw), Math.cos(a.yaw), Math.sin(b.yaw), Math.cos(b.yaw)];
  const c = Math.abs(as * bs + ac * bc);
  const s = Math.abs(as * bc - ac * bs);
  // Each box's own forward and sideways directions.
  return Math.abs(dx * as + dz * ac) < az + bz * c + bx * s
    && Math.abs(dx * ac - dz * as) < ax + bx * c + bz * s
    && Math.abs(dx * bs + dz * bc) < bz + az * c + ax * s
    && Math.abs(dx * bc - dz * bs) < bx + ax * c + az * s;
}
