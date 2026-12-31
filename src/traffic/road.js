// The road as traffic uses it: the ride itself plus the stretches drawn before the start and after the finish, so that
// vehicles come from and go on to somewhere. `s` is below 0 before the start and above the ride's length past the finish.
export function createRoad(route) {
  const { line, profile, length } = route;
  const { first, end, count, spacing, X, Y, Z, YAW, BEND } = line;
  const from = -first * spacing;
  const to = length + (count - 1 - end) * spacing;
  const row = (s) => Math.max(0, Math.min(count - 1.000001, s < 0 ? first + s / spacing : end + (s - length) / spacing));

  function at(s, out = {}) {
    if (s >= 0 && s <= length) return route.at(s, out);
    const f = row(s);
    const i = Math.floor(f);
    const mix = (all) => all[i] + (all[i + 1] - all[i]) * (f - i);
    out.x = mix(X);
    out.y = mix(Y);
    out.z = mix(Z);
    out.yaw = mix(YAW);
    out.curvature = mix(BEND);
    out.grade = (Y[i + 1] - Y[i]) / spacing;
    return out;
  }

  function place(s, offset, out = {}) {
    if (s >= 0 && s <= length) return route.place(s, offset, out);
    at(s, out);
    const f = row(s);
    out.x -= Math.cos(out.yaw) * offset;
    out.y += profile.heightAt(Math.floor(f), f % 1, offset);
    out.z += Math.sin(out.yaw) * offset;
    return out;
  }

  return { from, to, length, at, place, groundHeight: route.groundHeight };
}
