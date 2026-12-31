// Turns the OpenStreetMap highway and the height grid into public/route/. Usage: npm run route
// Axes: metres from ROUTE.origin, +X east, -Z north, +Y up.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ROUTE } from '../src/config.js';

const LINE_SMOOTH = 7; // metres; rounds the map's corners into bends without leaving the 3 m limit
const HEIGHT_SMOOTH = 70; // metres; the height data includes treetops
const LEAD = 500; // metres of real road drawn before the start and after the finish, so neither end is a cliff
const LAT = (ROUTE.origin.lat * Math.PI) / 180;
const PER_LAT = 111132.92 - 559.82 * Math.cos(2 * LAT) + 1.175 * Math.cos(4 * LAT);
const PER_LON = 111412.84 * Math.cos(LAT) - 93.5 * Math.cos(3 * LAT);
export const project = ({ lat, lon }) => [(lon - ROUTE.origin.lon) * PER_LON, -(lat - ROUTE.origin.lat) * PER_LAT];

// Joins the named highway's pieces end to end, starting from the western one.
export function joinHighway(osm, name = 'Marilaque Highway') {
  if (!Array.isArray(osm?.elements)) throw new Error('Not an Overpass file: "elements" is missing');
  const left = osm.elements.filter((e) => e.type === 'way' && e.tags?.name === name && e.tags.oneway !== 'yes' && !e.tags.ref);
  if (!left.length) throw new Error(`No ways named ${name}`);
  const same = (a, b) => a.lat === b.lat && a.lon === b.lon;
  left.sort((a, b) => Math.min(a.geometry[0].lon, a.geometry.at(-1).lon) - Math.min(b.geometry[0].lon, b.geometry.at(-1).lon));
  const line = [...left.shift().geometry];
  if (line[0].lon > line.at(-1).lon) line.reverse();
  while (left.length) {
    const i = left.findIndex((e) => same(e.geometry[0], line.at(-1)) || same(e.geometry.at(-1), line.at(-1)));
    if (i < 0) break;
    const [{ geometry }] = left.splice(i, 1);
    line.push(...(same(geometry[0], line.at(-1)) ? geometry : [...geometry].reverse()).slice(1));
  }
  return line;
}

export function lengths(points) {
  const s = [0];
  for (let i = 1; i < points.length; i++) s.push(s[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return s;
}

// Evenly spaced points on a line, from `from` to `to` metres along it.
export function resample(points, spacing, from = 0, to = Infinity) {
  const s = lengths(points);
  const end = Math.min(to, s.at(-1));
  const count = Math.round((end - from) / spacing);
  const out = [];
  let i = 0;
  for (let n = 0; n <= count; n++) {
    const at = from + ((end - from) * n) / count;
    while (i < s.length - 2 && s[i + 1] < at) i++;
    const t = (at - s[i]) / (s[i + 1] - s[i]);
    out.push(points[i].map((v, k) => v + (points[i + 1][k] - v) * t));
  }
  return out;
}

export function smooth(values, sigma) {
  const reach = Math.ceil(sigma * 3);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-0.5 * ((i - reach) / sigma) ** 2));
  return values.map((_, i) => {
    let sum = 0;
    let total = 0;
    for (let k = -reach; k <= reach; k++) {
      if (i + k < 0 || i + k >= values.length) continue;
      sum += values[i + k] * weights[k + reach];
      total += weights[k + reach];
    }
    return sum / total;
  });
}

// The closest profile that never climbs or drops faster than `grade`: halfway between the limits above and below.
export function limitGrade(heights, spacing, grade) {
  const step = spacing * grade;
  const high = [...heights];
  const low = [...heights];
  for (let i = 1; i < high.length; i++) {
    high[i] = Math.max(high[i], high[i - 1] - step);
    low[i] = Math.min(low[i], low[i - 1] + step);
  }
  for (let i = high.length - 2; i >= 0; i--) {
    high[i] = Math.max(high[i], high[i + 1] - step);
    low[i] = Math.min(low[i], low[i + 1] + step);
  }
  return high.map((h, i) => (h + low[i]) / 2);
}

export function build(osm, grid, cells) {
  const { spacing, from, to, maxGrade } = ROUTE;
  const MARGIN = LEAD + 100; // smoothed with the ends still attached, then cut off
  const raw = joinHighway(osm).map(project);
  const total = lengths(raw).at(-1);
  if (total < to + MARGIN) throw new Error(`The joined highway is only ${Math.round(total)} m long`);
  const source = resample(raw, 1, from - MARGIN, to + MARGIN);
  const xs = smooth(source.map((p) => p[0]), LINE_SMOOTH);
  const zs = smooth(source.map((p) => p[1]), LINE_SMOOTH);
  const all = xs.map((x, i) => [x, zs[i]]);
  const before = resample(all.slice(MARGIN - LEAD, MARGIN + 1), spacing);
  const after = resample(all.slice(-MARGIN - 1, LEAD - MARGIN), spacing);
  const line = [...before.slice(0, -1), ...resample(all.slice(MARGIN, -MARGIN), spacing), ...after.slice(1)];

  const [west, north] = project(grid);
  const cell = { x: grid.step * PER_LON, z: grid.step * PER_LAT };
  const height = (x, z) => {
    const c = (x - west) / cell.x;
    const r = (z - north) / cell.z;
    const i = Math.floor(r);
    const j = Math.floor(c);
    if (i < 0 || j < 0 || i >= grid.rows - 1 || j >= grid.cols - 1) throw new Error('The route leaves the height grid');
    const at = (a, b) => cells[(i + a) * grid.cols + j + b] / 10;
    const v = r - i;
    const u = c - j;
    return at(0, 0) * (1 - v) * (1 - u) + at(1, 0) * v * (1 - u) + at(0, 1) * (1 - v) * u + at(1, 1) * v * u;
  };
  const smoothed = smooth(line.map(([x, z]) => height(x, z)), HEIGHT_SMOOTH / spacing);
  const heights = smooth(limitGrade(smoothed, spacing, maxGrade), 20 / spacing); // rounds the crests; cannot steepen
  return {
    sourceLength: to - from,
    lead: { before: before.length - 1, after: after.length - 1 }, // points outside the ride
    source: source.slice(MARGIN, -MARGIN).filter((_, i) => i % 5 === 0).flat().map((v) => +v.toFixed(2)),
    points: line.flatMap(([x, z], i) => [+x.toFixed(3), +heights[i].toFixed(3), +z.toFixed(3)]),
    grid: { rows: grid.rows, cols: grid.cols, x: west, z: north, dx: cell.x, dz: cell.z },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (name) => readFileSync(new URL(`data/${name}`, import.meta.url));
  const dem = read('dem.bin');
  const cells = new Int16Array(dem.buffer.slice(dem.byteOffset, dem.byteOffset + dem.length));
  const { source, ...route } = build(JSON.parse(read('osm-roads.json')), JSON.parse(read('dem.json')), cells);
  mkdirSync(new URL('../public/route/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../public/route/route.json', import.meta.url), JSON.stringify(route));
  writeFileSync(new URL('../public/route/heights.bin', import.meta.url), dem);
  writeFileSync(new URL('data/source-line.json', import.meta.url), JSON.stringify(source)); // the untouched map line, for the accuracy test
  console.log(`${route.points.length / 3} points written`);
}
