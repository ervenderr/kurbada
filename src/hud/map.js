// Heading-up map on a canvas. Everything fixed is prepared once in world metres and only turned and moved when drawing.
import { GPS } from './config.js';

const COLOR = { land: '#1c2a26', side: '#5d6d68', edge: '#0c1412', ahead: '#ffc62b', done: '#7d8a86', me: '#ffffff' };

// Light from the north-west over the survey heights, one pixel per survey cell.
function shade({ grid, surveyHeight }) {
  const canvas = document.createElement('canvas');
  canvas.width = grid.cols;
  canvas.height = grid.rows;
  const pen = canvas.getContext('2d');
  const image = pen.createImageData(grid.cols, grid.rows);
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const x = grid.x + c * grid.dx;
      const z = grid.z + r * grid.dz;
      const slope = surveyHeight(x + grid.dx, z + grid.dz) - surveyHeight(x - grid.dx, z - grid.dz);
      const light = Math.max(-1, Math.min(1, slope / 45));
      const i = (r * grid.cols + c) * 4;
      image.data.set([34 + light * 18, 52 + light * 24, 46 + light * 20, 255], i);
    }
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}

// Pieces of a line with the circle around each, so only those in view are drawn.
function piece(points) {
  const path = new Path2D();
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  points.forEach(([x, z], i) => {
    if (i) path.lineTo(x, z);
    else path.moveTo(x, z);
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, z), Math.max(bottom, z)];
  });
  return { path, x: (left + right) / 2, z: (top + bottom) / 2, reach: Math.hypot(right - left, bottom - top) / 2 };
}

function splitRoute(route) {
  const pieces = [];
  for (let from = 0; from < route.length; from += GPS.chunk) {
    const to = Math.min(route.length, from + GPS.chunk);
    const points = [];
    for (let s = from; s < to; s += GPS.lineStep) points.push(route.at(s));
    points.push(route.at(to));
    pieces.push({ from, to, ...piece(points.map(({ x, z }) => [x, z])) });
  }
  return pieces;
}

async function loadSideRoads() {
  const response = await fetch('assets/info/side-roads.json');
  if (!response.ok) throw new Error(`side-roads.json: ${response.status}`);
  return (await response.json()).map((flat) => piece(Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]])));
}

export function createMap(canvas, route) {
  const pen = canvas.getContext('2d', { alpha: false });
  const land = shade(route);
  const pieces = splitRoute(route);
  const end = route.at(route.length);
  const { grid } = route;
  const p = {};
  let side = [];
  let width = 0;
  let height = 0;
  let unit = 1; // canvas pixels per CSS pixel
  let span = GPS.span[0];
  loadSideRoads().then((list) => { side = list; }, (err) => console.warn('The map has no side roads:', err.message));

  function stroke(list, color, px, scale, view, riddenTo = Infinity) {
    pen.strokeStyle = color;
    pen.lineWidth = (px * unit) / scale;
    for (const it of list) {
      if (it.to > riddenTo) break;
      if (Math.hypot(it.x - view.x, it.z - view.z) < it.reach + view.reach) pen.stroke(it.path);
    }
  }

  // The part of the current piece already ridden.
  function strokeRidden(s) {
    const from = Math.floor(s / GPS.chunk) * GPS.chunk;
    pen.beginPath();
    for (let q = from; q < s; q += GPS.lineStep) {
      route.at(q, p);
      if (q === from) pen.moveTo(p.x, p.z);
      else pen.lineTo(p.x, p.z);
    }
    route.at(s, p);
    pen.lineTo(p.x, p.z);
    pen.stroke();
  }

  function drawRider(x, y) {
    const r = 9 * unit;
    pen.setTransform(1, 0, 0, 1, x, y);
    pen.beginPath();
    pen.moveTo(0, -r * 1.25);
    pen.lineTo(r * 0.9, r);
    pen.lineTo(0, r * 0.5);
    pen.lineTo(-r * 0.9, r);
    pen.closePath();
    pen.lineWidth = 3 * unit;
    pen.strokeStyle = COLOR.edge;
    pen.stroke();
    pen.fillStyle = COLOR.me;
    pen.fill();
  }

  function drawFinish(scale) {
    const r = (6 * unit) / scale;
    pen.fillStyle = COLOR.me;
    pen.beginPath();
    pen.arc(end.x, end.z, r * 1.5, 0, 7);
    pen.fill();
    pen.fillStyle = COLOR.edge;
    pen.beginPath();
    pen.arc(end.x, end.z, r * 0.8, 0, 7);
    pen.fill();
  }

  return {
    resize() {
      unit = Math.min(2, devicePixelRatio);
      width = canvas.width = Math.round(canvas.clientWidth * unit);
      height = canvas.height = Math.round(canvas.clientHeight * unit);
      pen.lineCap = pen.lineJoin = 'round';
    },
    draw({ view, speed, s }) {
      if (!width || !height) return;
      const wanted = GPS.span[0] + (GPS.span[1] - GPS.span[0]) * Math.min(1, speed / GPS.spanSpeed);
      span += (wanted - span) * 0.03;
      const above = height * (1 - GPS.behind);
      const scale = above / span;
      const { x, z } = view.position;
      // Turned so that forward, (sin yaw, cos yaw) in x and z, points up.
      const c = -Math.cos(view.yaw) * scale;
      const n = Math.sin(view.yaw) * scale;
      pen.setTransform(c, -n, n, c, width / 2 - (c * x + n * z), above - (c * z - n * x));
      pen.fillStyle = COLOR.land;
      pen.fillRect(x - 2000, z - 2000, 4000, 4000);
      pen.drawImage(land, grid.x - grid.dx / 2, grid.z - grid.dz / 2, grid.cols * grid.dx, grid.rows * grid.dz);
      const seen = { x, z, reach: Math.hypot(width / 2, above) / scale };
      stroke(side, COLOR.side, 3, scale, seen);
      stroke(pieces, COLOR.edge, 10, scale, seen);
      stroke(pieces, COLOR.ahead, 6, scale, seen);
      stroke(pieces, COLOR.done, 6, scale, seen, s);
      strokeRidden(s);
      drawFinish(scale);
      drawRider(width / 2, above);
    },
  };
}
