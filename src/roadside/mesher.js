// Collects simple shapes into one mesh. Every surface (concrete, iron, bamboo...) is a layer of one texture array, so
// a whole village is one draw call. Lengths are metres and textures repeat at their real size.
import * as THREE from 'three';
import { LAYER, SURFACES, SURFACE_SIZE } from './atlas.js';

const colors = new Map();
const linear = (hex) => {
  if (!colors.has(hex)) colors.set(hex, new THREE.Color(hex));
  return colors.get(hex);
};
const FACES = [ // normal, then the corner signs, counter-clockwise from outside
  [[0, 0, 1], [[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], 0],
  [[0, 0, -1], [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], 0],
  [[1, 0, 0], [[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], 2],
  [[-1, 0, 0], [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], 2],
  [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], 1],
  [[0, -1, 0], [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]], 1],
];

// A list of numbers in typed memory: plain arrays pause for milliseconds when a village outgrows them.
function numbers(Type) {
  let data = new Type(4096);
  const list = {
    length: 0,
    push(...values) {
      if (list.length + values.length > data.length) {
        const old = data;
        data = new Type(old.length * 2);
        data.set(old);
      }
      for (const value of values) data[list.length++] = value;
    },
    done: () => data.slice(0, list.length),
  };
  return list;
}

export function createMesher() {
  const position = numbers(Float32Array);
  const normal = numbers(Float32Array);
  const uv = numbers(Float32Array);
  const color = numbers(Float32Array);
  const look = numbers(Float32Array); // layer, roughness, metalness
  const index = numbers(Uint32Array);
  const bright = numbers(Uint32Array); // faces that throw no shadow, stored last
  const base = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);

  function style({ layer = 'plain', tint = 0xffffff, rough, metal = 0, shade = 1 }) {
    const at = LAYER[layer];
    const surface = SURFACES[at];
    const c = linear(tint);
    return { c: [c.r * shade, c.g * shade, c.b * shade], l: [at, rough ?? surface.rough, metal], metres: surface.metres };
  }
  function vertex(x, y, z, nx, ny, nz, u, w, s, matrix) {
    v.set(x, y, z).applyMatrix4(matrix);
    n.set(nx, ny, nz).transformDirection(matrix);
    position.push(v.x, v.y, v.z);
    normal.push(n.x, n.y, n.z);
    uv.push(u, w);
    color.push(...s.c);
    look.push(...s.l);
    return position.length / 3 - 1;
  }

  const m = {
    // Everything after this is placed relative to (x, y, z) turned by `yaw`; local +Z then faces `yaw`.
    origin(x, y, z, yaw = 0) {
      base.makeRotationY(yaw).setPosition(x, y, z);
    },
    // A box standing on (x, y, z), or centred there when `middle` is set.
    box(w, h, d, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, middle = false, skip = '', foot = 1, ...rest }) {
      const s = style(rest);
      local.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one).premultiply(base);
      FACES.forEach(([[nx, ny, nz], corners, axis], f) => {
        if (skip.includes('zZxXyY'[f])) return;
        const start = position.length / 3;
        for (const [sx, sy, sz] of corners) {
          const taper = sy ? 1 : foot;
          const [px, py, pz] = [(sx * w * taper) / 2, (sy - (middle ? 0.5 : 0)) * h, (sz * d * taper) / 2];
          const [u, t] = axis === 0 ? [px + x, py + y] : axis === 2 ? [pz + z, py + y] : [px + x, pz + z];
          vertex(px, py, pz, nx, ny, nz, u / s.metres, t / s.metres, s, local);
        }
        index.push(start, start + 1, start + 2, start, start + 2, start + 3);
      });
      return m;
    },
    // Corners counter-clockwise from the bottom left. `rect` picks a picture from the sign sheet instead of a surface.
    quad(corners, { rect, both = false, ...rest } = {}) {
      const s = style(rest);
      const [a, b, c, d] = corners.map((p) => new THREE.Vector3(...p));
      const face = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
      const [w, h] = [a.distanceTo(b) / s.metres, a.distanceTo(d) / s.metres];
      const uvs = rect ? [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]] : [[0, 0], [w, 0], [w, h], [0, h]];
      for (const turn of both ? [1, -1] : [1]) {
        const start = position.length / 3;
        [a, b, c, d].forEach((p, i) => vertex(p.x, p.y, p.z, face.x * turn, face.y * turn, face.z * turn, ...uvs[i], s, base));
        if (turn > 0) index.push(start, start + 1, start + 2, start, start + 2, start + 3);
        else index.push(start, start + 2, start + 1, start, start + 3, start + 2);
      }
      return m;
    },
    // A round bar through `points` with one radius, or one for each point.
    tube(points, radius, sides, rest = {}) {
      const s = style(rest);
      const list = points.map((p) => new THREE.Vector3(...p));
      const radii = Array.isArray(radius) ? radius : points.map(() => radius);
      let length = 0;
      let before = -1;
      list.forEach((p, i) => {
        const dir = list[Math.min(list.length - 1, i + 1)].clone().sub(list[Math.max(0, i - 1)]).normalize();
        const x = (Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).cross(dir).normalize();
        const y = dir.clone().cross(x);
        if (i) length += p.distanceTo(list[i - 1]);
        const start = position.length / 3;
        for (let k = 0; k <= sides; k++) {
          const a = (k / sides) * Math.PI * 2;
          const [c, t] = [Math.cos(a), Math.sin(a)];
          const [nx, ny, nz] = [x.x * c + y.x * t, x.y * c + y.y * t, x.z * c + y.z * t];
          vertex(p.x + nx * radii[i], p.y + ny * radii[i], p.z + nz * radii[i], nx, ny, nz, (k / sides) * Math.max(1, Math.round((radii[i] * 6.3) / s.metres)), length / s.metres, s, base);
        }
        if (before >= 0) for (let k = 0; k < sides; k++) index.push(before + k, before + k + 1, start + k, before + k + 1, start + k + 1, start + k);
        before = start;
      });
      return m;
    },
    // Joins rows of world points into a skin, for things that follow the road. Each point is [x, y, z, nx, ny, nz, across].
    ribbon(rows, { casts = true, ...rest } = {}) {
      const faces = casts ? index : bright;
      const s = style(rest);
      base.identity();
      let length = 0;
      let before = -1;
      rows.forEach((row, i) => {
        if (i) length += Math.hypot(row[0][0] - rows[i - 1][0][0], row[0][2] - rows[i - 1][0][2]);
        const start = position.length / 3;
        for (const [x, y, z, nx, ny, nz, across] of row) vertex(x, y, z, nx, ny, nz, length / s.metres, across / s.metres, s, base);
        if (before >= 0) for (let k = 0; k < row.length - 1; k++) faces.push(before + k, before + k + 1, start + k, start + k, before + k + 1, start + k + 1);
        before = start;
      });
      return m;
    },
    get empty() { return !index.length && !bright.length; },
    get triangles() { return (index.length + bright.length) / 3; },
    *done() {
      const g = new THREE.BufferGeometry();
      for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3], ['look', look, 3]]) {
        g.setAttribute(name, new THREE.BufferAttribute(data.done(), size));
        yield;
      }
      const faces = new Uint32Array(index.length + bright.length);
      faces.set(index.done());
      faces.set(bright.done(), index.length);
      g.setIndex(new THREE.BufferAttribute(faces, 1));
      g.userData.casting = index.length;
      yield;
      g.computeBoundingSphere();
      return g;
    },
  };
  return m;
}

async function layers(loader, name, colorSpace) {
  const image = await loader.loadAsync(`assets/roadside/${name}`);
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const texture = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, image.width, image.height).data.buffer), SURFACE_SIZE, SURFACE_SIZE, SURFACES.length);
  Object.assign(texture, { colorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return texture;
}

// The one material for everything a mesher makes.
export async function loadSurfaces(loading) {
  const loader = new THREE.ImageLoader(loading);
  const [surface, bumps] = await Promise.all([layers(loader, 'surfaces.webp', THREE.SRGBColorSpace), layers(loader, 'surfaces-normal.webp', THREE.NoColorSpace)]);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSurface: { value: surface }, uBumps: { value: bumps } });
    const add = (source, chunk, code) => {
      const include = `#include <${chunk}>`;
      if (!source.includes(include)) throw new Error(`Shader chunk not found: ${chunk}`);
      return source.replace(include, `${include}\n${code}`);
    };
    shader.vertexShader = add(add(shader.vertexShader, 'common', 'attribute vec3 look; varying vec3 vLook; varying vec2 vWall;'), 'begin_vertex', 'vLook = look; vWall = uv;');
    let f = add(shader.fragmentShader, 'common', 'uniform mediump sampler2DArray uSurface, uBumps; varying vec3 vLook; varying vec2 vWall;');
    // rows are stored top first
    f = add(f, 'map_fragment', 'vec3 spot = vec3(vWall.x, -vWall.y, floor(vLook.x + 0.5)); diffuseColor.rgb *= texture(uSurface, spot).rgb;');
    f = add(f, 'roughnessmap_fragment', 'roughnessFactor = vLook.y;');
    f = add(f, 'metalnessmap_fragment', 'metalnessFactor = vLook.z;');
    f = add(f, 'normal_fragment_maps', `
      vec3 e1 = dFdx(-vViewPosition), e2 = dFdy(-vViewPosition);
      vec2 d1 = dFdx(vWall), d2 = dFdy(vWall);
      vec3 p2 = cross(e2, normal), p1 = cross(normal, e1);
      vec3 t = p2 * d1.x + p1 * d2.x, b = p2 * d1.y + p1 * d2.y;
      float size = max(dot(t, t), dot(b, b));
      if (size > 0.0) {
        vec2 tilt = texture(uBumps, spot).xy * 2.0 - 1.0;
        normal = normalize(mat3(t * inversesqrt(size), b * inversesqrt(size), normal) * vec3(tilt * faceDirection, sqrt(max(0.05, 1.0 - dot(tilt, tilt)))));
      }`);
    shader.fragmentShader = f;
  };
  return material;
}
