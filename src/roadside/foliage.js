// Draws the plants. Near ones are models, copied from the chunks around the rider into one instanced mesh per kind.
// Past their reach a flat picture of the same model, taken at load, stands in. The two dissolve into each other.
import * as THREE from 'three';
import { ATLAS } from './atlas.js';
import { FADE, LEAF_LIGHT, REFILL, SHADE, TREE } from './config.js';
import { PLANTS } from './plants.js';
import { FLAT } from './scatter.js';

const NAMES = Object.keys(PLANTS);
// Several trees in one picture, for hills far away: [kind, across, depth, size].
const GROVE = [['narra', -9, -3, 1], ['mango', -4.5, 1, 1.05], ['lauan', 0.5, -4, 0.72], ['ipil', 4, 2, 0.95], ['narra', 8.5, -1, 0.85], ['mango', 11.5, 1, 0.8], ['mango', -12, 1, 0.75]];
const SHEET = { width: 2048, height: 1536, cell: 512, columns: 4 }; // pictures of the plants
const RIM = 0.06; // empty share of a picture around the plant
const SMALL = 256; // grass and bushes share a cell four ways

const clock = { uTime: { value: 0 }, uEye: { value: new THREE.Vector3() } };
const lowEye = { value: new THREE.Vector3() }; // for grass and bushes, which stay models in the mirrors

function patch(source, chunk, code, { replace = false } = {}) {
  const include = `#include <${chunk}>`;
  if (!source.includes(include)) throw new Error(`Shader chunk not found: ${chunk}`);
  return source.replace(include, replace ? code : `${include}\n${code}`);
}

const LEAN = 'vec2 lean() { return vec2(floor(iShape.w / 256.0), mod(iShape.w, 256.0)) / 63.5 - 2.0; }';
const NEAR_HEAD = `
attribute vec4 iPlace; // x, y, z, yaw
attribute vec4 iShape; // width, height, tint, slope of the ground (see packSlope)
attribute vec2 aux;
uniform float uTime; uniform vec3 uEye; uniform float uReach;
varying vec3 vPlant; // tint, shade, how solid
${LEAN}
vec3 turn(vec3 p) {
  float c = cos(iPlace.w), s = sin(iPlace.w);
  return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
}`;
const NEAR_PLACE = `
transformed = turn(position * iShape.xyx);
transformed.y += dot(lean(), transformed.xz);
float phase = iPlace.x * 0.13 + iPlace.z * 0.17;
float gust = 0.45 + 0.4 * sin(uTime * 1.1 + phase) + 0.2 * sin(uTime * 3.1 + phase * 2.7 + position.y * 1.7);
transformed += vec3(0.8, -0.12, 0.6) * gust * aux.x + iPlace.xyz;
vPlant = vec3(iShape.z, aux.y, 1.0 - smoothstep(uReach - ${FADE.toFixed(1)}, uReach, distance(iPlace.xz, uEye.xz)));
if (vPlant.z <= 0.0) transformed = vec3(0.0, -1.0e5, 0.0);`;
// Leaves thin out in small mip levels, so alpha is raised with the level.
const LEAF = `
vec2 texels = vMapUv * vec2(textureSize(map, 0));
vec2 across = dFdx(texels), down = dFdy(texels);
diffuseColor.a *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(across, across), dot(down, down))));
diffuseColor.rgb *= vPlant.y * mix(vec3(0.8, 0.86, 0.8), vec3(1.16, 1.05, 0.84), vPlant.x);
if (vPlant.z < 1.0 && FADE_TEST) discard;`;
// A flat spray of leaves seen along its edge is a smeared streak, so it is dropped. Bark, which is not green, stays.
const EDGE = `
#ifdef CROWN
float turned = abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition)));
if (diffuseColor.g > diffuseColor.r * 1.05) diffuseColor.a *= smoothstep(0.08, 0.36, turned);
#endif`;
const NOISE = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
// Light under leaves is leaf-coloured, not sky-coloured, and a crown has no sheen of its own.
const DULL = 'material.specularColor = material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;';
const UNDER = 'reflectedLight.indirectDiffuse *= vec3(1.05, 1.0, 0.78);';
// Sun shining through leaves lights the side turned away from it. Part of it ignores the shadow map: a crown shades
// itself completely there, while real leaves pass light on to each other. Bark and straw, which are not green, let none through.
const THROUGH = `
float leafy = smoothstep(0.02, 0.2, 1.0 - diffuseColor.r / max(diffuseColor.g, 0.001));
float behind = 0.5 - 0.5 * dot(normal, directLight.direction);
vec3 passed = directLight.color * ${LEAF_LIGHT.sun.toFixed(2)} * behind + directionalLights[0].color * ${LEAF_LIGHT.scattered.toFixed(2)} * (0.4 + 0.6 * behind);
reflectedLight.directDiffuse += leafy * passed * BRDF_Lambert(diffuseColor.rgb * vec3(1.0, 1.03, 0.68));`;
const leafLight = (source) => patch(patch(source, 'lights_physical_fragment', DULL), 'lights_fragment_end', UNDER + THROUGH);
// Leaves are lit the same from both sides.
const NORMAL = 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;';

function nearMaterials(textures, reach, crown) {
  const uniforms = { ...clock, uReach: { value: reach } };
  if (reach < TREE.reach) uniforms.uEye = lowEye;
  const vertex = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = patch(patch(shader.vertexShader, 'common', NEAR_HEAD), 'begin_vertex', NEAR_PLACE);
  };
  const material = new THREE.MeshStandardMaterial({ ...textures, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72, envMapIntensity: 0.9 });
  if (crown) material.defines.CROWN = '';
  material.onBeforeCompile = (shader) => {
    vertex(shader);
    shader.vertexShader = patch(shader.vertexShader, 'beginnormal_vertex', 'vec3 objectNormal = turn(normal / iShape.xyx); objectNormal.xz -= lean() * objectNormal.y;', { replace: true });
    let f = patch(shader.fragmentShader, 'common', 'varying vec3 vPlant;');
    f = patch(f, 'alphamap_fragment', LEAF.replace('FADE_TEST', `vPlant.z <= ${NOISE}`) + EDGE);
    shader.fragmentShader = leafLight(patch(f, 'normal_fragment_begin', NORMAL, { replace: true }));
  };
  const depth = new THREE.MeshDepthMaterial({ ...textures, alphaTest: 0.42, side: THREE.DoubleSide });
  depth.onBeforeCompile = vertex;
  return { material, depth };
}

const FAR_HEAD = `
attribute vec4 iPlace; // x, y, z, width
attribute vec4 iRect; // corner and size in the picture sheet; a negative width mirrors it
attribute vec4 iShape; // height, tint, reach of the model it stands in for, slope of the ground
uniform vec3 uEye;
varying vec3 vPlant;
varying vec2 vCard;
${LEAN}`;
const FAR_PLACE = `
vec2 toward = normalize(uEye.xz - iPlace.xz + 0.001);
vec3 right = vec3(toward.y, 0.0, -toward.x);
vec3 wide = right * position.x * iPlace.w;
transformed = iPlace.xyz + wide + vec3(0.0, position.y * iShape.x + 0.6 * dot(lean(), wide.xz), 0.0);
vMapUv = iRect.xy + vec2(position.x + 0.5, position.y) * iRect.zw;
vAlphaMapUv = vMapUv;
vCard = vec2(position.x * 2.0, position.y);
float gone = iShape.z > 0.0 ? smoothstep(iShape.z - ${FADE.toFixed(1)}, iShape.z, distance(iPlace.xz, uEye.xz)) : 1.0;
vPlant = vec3(iShape.y, 1.0, gone);
if (gone <= 0.0) transformed = vec3(0.0, -1.0e5, 0.0);`;
const FAR_NORMAL = `
vec2 toward = normalize(uEye.xz - iPlace.xz + 0.001);
vec3 objectNormal = normalize(vec3(toward.y, 0.0, -toward.x) * position.x * 1.7 + vec3(toward.x, 0.0, toward.y) * 0.55 + vec3(0.0, position.y * 1.5 - 0.2 + (iShape.x < 2.5 ? 0.9 : 0.0), 0.0)); // low plants face the sky`;

function farMaterial(map) {
  const material = new THREE.MeshStandardMaterial({ map, alphaMap: map, alphaTest: 0.45, roughness: 0.85, envMapIntensity: 0.9 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, clock);
    let g = patch(shader.vertexShader, 'common', FAR_HEAD);
    g = patch(g, 'beginnormal_vertex', FAR_NORMAL, { replace: true });
    shader.vertexShader = patch(g, 'begin_vertex', FAR_PLACE.replace('vec2 toward = normalize(uEye.xz - iPlace.xz + 0.001);', ''));
    let f = patch(shader.fragmentShader, 'common', 'varying vec3 vPlant;\nvarying vec2 vCard;');
    // small mip levels mix in the picture next door, so the empty rim is cut off. The gaps
    // between leaves are black there, so colour is divided by how much of it is leaf, or every tree gets a dark outline.
    f = patch(f, 'alphamap_fragment', `if (max(abs(vCard.x), vCard.y) > ${(1 - RIM / 2).toFixed(3)}) discard; diffuseColor.a = texture2D(map, vMapUv).a; diffuseColor.rgb /= max(diffuseColor.a, 0.2);${LEAF.replace('FADE_TEST', `1.0 - vPlant.z > ${NOISE}`)}`, { replace: true });
    shader.fragmentShader = leafLight(patch(f, 'normal_fragment_begin', NORMAL, { replace: true }));
  };
  return material;
}

// Photographs every plant from the side, lit softly from above, into one sheet and returns where each picture is and how big the plant was.
function takePictures(renderer, geometries, textures) {
  const target = new THREE.WebGLRenderTarget(SHEET.width, SHEET.height, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { map: { value: textures.map }, alphaMap: { value: textures.alphaMap } },
    vertexShader: 'attribute vec2 aux; varying vec2 vUv; varying float vShade; void main() { vUv = uv; vShade = aux.y * (0.82 + 0.26 * normal.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map, alphaMap; varying vec2 vUv; varying float vShade; void main() { if (texture2D(alphaMap, vUv).g < 0.4) discard; gl_FragColor = vec4(texture2D(map, vUv).rgb * vShade, 1.0); }',
  });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const pictures = {};
  let large = 0;
  let small = 0;
  const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear };
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(target);
  renderer.clear();
  const jobs = NAMES.filter((name) => PLANTS[name].far !== 0).map((name) => ({ name, big: PLANTS[name].reach === TREE.reach, parts: [[name, 0, 0, 1]] }));
  jobs.push({ name: 'grove', big: true, parts: GROVE });
  const smallFrom = jobs.filter(({ big }) => big).length; // cells after the large ones
  for (const { name, big, parts } of jobs) {
    const size = big ? SHEET.cell : SMALL;
    const slot = big ? large++ : smallFrom + Math.floor(small / 4);
    const x = (slot % SHEET.columns) * SHEET.cell + (big ? 0 : (small % 2) * SMALL);
    const y = Math.floor(slot / SHEET.columns) * SHEET.cell + (big ? 0 : (Math.floor(small / 2) % 2) * SMALL);
    if (!big) small++;
    if (y + size > SHEET.height) throw new Error('The plant picture sheet is full');
    const box = new THREE.Box3();
    const meshes = parts.map(([kind, across, back, scale]) => {
      const mesh = new THREE.Mesh(geometries[kind], material);
      mesh.position.set(across, 0, back);
      mesh.scale.setScalar(scale);
      scene.add(mesh);
      box.expandByObject(mesh);
      return mesh;
    });
    const half = Math.max(-box.min.x, box.max.x);
    const height = box.max.y;
    const pad = 1 / (1 - RIM);
    Object.assign(camera, { left: -half * pad, right: half * pad, bottom: 0, top: height * pad, near: 0.1, far: 100 });
    camera.position.z = 50;
    camera.updateProjectionMatrix();
    target.viewport.set(x, y, size, size);
    target.scissor.set(x, y, size, size);
    target.scissorTest = true;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    scene.remove(...meshes);
    pictures[name] = { rect: [x / SHEET.width, y / SHEET.height, size / SHEET.width, size / SHEET.height], width: half * pad * 2, height: height * pad };
  }
  target.viewport.set(0, 0, SHEET.width, SHEET.height);
  target.scissorTest = false;
  renderer.setRenderTarget(before.target);
  renderer.setClearColor(before.color, before.alpha);
  renderer.autoClear = before.auto;
  material.dispose();
  return { texture: target.texture, pictures };
}

const instanced = (geometry, attributes, count) => {
  const g = new THREE.InstancedBufferGeometry();
  g.index = geometry.index;
  for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
  for (const [name, array] of Object.entries(attributes)) g.setAttribute(name, new THREE.InstancedBufferAttribute(array, 4));
  g.instanceCount = count;
  return g;
};

export function createFoliage({ scene, renderer, textures }) {
  const geometries = Object.fromEntries(NAMES.map((name) => [name, PLANTS[name].make()]));
  const { texture, pictures } = takePictures(renderer, geometries, textures);
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const cards = farMaterial(texture);
  const materials = new Map(); // by reach, crowns apart
  const pools = NAMES.map((name) => {
    const { most, reach, shadow, crown } = PLANTS[name];
    const key = `${reach}${crown ? ' crown' : ''}`;
    if (!materials.has(key)) materials.set(key, nearMaterials(textures, reach, crown));
    const { material, depth } = materials.get(key);
    const place = new Float32Array(most * 4);
    const shape = new Float32Array(most * 4);
    const geometry = instanced(geometries[name], { iPlace: place, iShape: shape }, 0);
    for (const a of ['iPlace', 'iShape']) geometry.attributes[a].setUsage(THREE.DynamicDrawUsage);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.customDepthMaterial = depth;
    Object.assign(mesh, { name, frustumCulled: false, castShadow: !!shadow, receiveShadow: true });
    const pool = { name, most, reach, place, shape, geometry, mesh, count: 0, shaded: 0 };
    // The nearest are stored first, and only those are drawn into the shadow map.
    mesh.onBeforeShadow = () => { geometry.instanceCount = pool.shaded; };
    mesh.onAfterShadow = () => { geometry.instanceCount = pool.count; };
    scene.add(mesh);
    return pool;
  });
  const gardens = new Set(); // the planted chunks: { slots: [{ x, z, from: {name: [start, count]} }], plants: {name: {place, shape}} }
  const filled = new THREE.Vector3(Infinity, 0, 0);
  let stale = true;

  function refill(eye) {
    for (const pool of pools) {
      let n = 0;
      const gather = (from, to) => {
        for (const garden of gardens) {
          const plants = garden.plants[pool.name];
          if (!plants) continue;
          for (const slot of garden.slots) {
            const span = slot.spans[pool.name];
            if (!span || Math.hypot(slot.x - eye.x, slot.z - eye.z) > to + slot.radius) continue;
            for (let i = span[0]; i < span[1] && n < pool.most; i++) {
              const at = i * 4;
              const d = Math.hypot(plants.place[at] - eye.x, plants.place[at + 2] - eye.z);
              if (d < from || d >= to) continue;
              for (let k = 0; k < 4; k++) {
                pool.place[n * 4 + k] = plants.place[at + k];
                pool.shape[n * 4 + k] = plants.shape[at + k];
              }
              n++;
            }
          }
        }
      };
      if (pool.mesh.castShadow) gather(0, SHADE);
      pool.shaded = n;
      gather(pool.mesh.castShadow ? SHADE : 0, pool.reach + REFILL);
      pool.count = n;
      pool.geometry.instanceCount = n;
      pool.mesh.visible = n > 0;
      for (const name of ['iPlace', 'iShape']) {
        const a = pool.geometry.attributes[name];
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * 4);
        a.needsUpdate = true;
      }
    }
  }

  // A mesh of flat cards for a list of { name, x, y, z, width, height, tint, slope, near }. `near` keeps it away while its model shows.
  function* flat(list) {
    const place = new Float32Array(list.length * 4);
    const rect = new Float32Array(list.length * 4);
    const shape = new Float32Array(list.length * 4);
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (const [i, { name, x, y, z, width, height, tint, slope = FLAT, near }] of list.entries()) {
      if (i % 400 === 399) yield;
      const picture = pictures[name];
      const [u, w, du, dw] = picture.rect;
      const mirror = i % 2 === 1;
      place.set([x, y, z, picture.width * width], i * 4);
      rect.set([mirror ? u + du : u, w, mirror ? -du : du, dw], i * 4);
      shape.set([picture.height * height, tint, near ? PLANTS[name].reach : 0, slope], i * 4);
      box.expandByPoint(p.set(x, y, z));
      box.expandByPoint(p.set(x, y + picture.height * height, z));
    }
    const geometry = instanced(card, { iPlace: place, iRect: rect, iShape: shape }, list.length);
    geometry.boundingSphere = list.length ? box.getBoundingSphere(new THREE.Sphere()) : new THREE.Sphere();
    geometry.boundingSphere.radius += 8;
    return new THREE.Mesh(geometry, cards);
  }

  // Near trees are heavy models. A mirror is so small that pictures do for every tree, so while it is drawn the point
  // the pictures keep clear of moves out of reach ahead of the bike. Grass and bushes are cheap and stay models.
  function flattenTrees(eye, draw) {
    const trees = pools.filter(({ reach, mesh }) => reach >= TREE.reach && mesh.visible);
    const { value } = clock.uEye;
    eye.getWorldDirection(value).multiplyScalar(-TREE.reach - 30).add(eye.position);
    for (const { mesh } of trees) mesh.visible = false;
    draw();
    for (const { mesh } of trees) mesh.visible = true;
    value.copy(lowEye.value);
  }

  return {
    flat,
    flattenTrees,
    plant(garden) { gardens.add(garden); stale = true; },
    remove(garden) { gardens.delete(garden); stale = true; },
    update(dt, eye) {
      clock.uTime.value += dt;
      clock.uEye.value.copy(eye);
      lowEye.value.copy(eye);
      if (!stale && Math.hypot(eye.x - filled.x, eye.z - filled.z) < REFILL) return;
      stale = false;
      filled.copy(clock.uEye.value);
      refill(eye);
    },
    pools,
  };
}

// Leaf textures, or none in tests.
export async function loadLeaves(loading) {
  const loader = new THREE.TextureLoader(loading);
  const [map, alphaMap] = await Promise.all(['leaves.webp', 'leaves-alpha.webp'].map((name) => loader.loadAsync(`assets/roadside/${name}`)));
  map.colorSpace = THREE.SRGBColorSpace;
  if (map.image.width !== ATLAS) throw new Error('The leaf atlas has the wrong size');
  map.anisotropy = alphaMap.anisotropy = 4;
  return { map, alphaMap };
}
