// The road's heights as one SVG shape, 1 unit per 10 m along and 1 per metre up.
export function profilePath(route, step = 50) {
  const heights = [];
  for (let s = 0; s < route.length; s += step) heights.push(route.at(s).y);
  heights.push(route.at(route.length).y);
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  const base = (high - low) * 0.18; // ground under the lowest point
  const height = high - low + base;
  const points = heights.map((y, i) => `${Math.min(i * step, route.length) / 10} ${(high - y).toFixed(1)}`);
  return { d: `M0 ${height}L${points.join('L')}V${height}z`, viewBox: `0 0 ${route.length / 10} ${height}`, low, high };
}
